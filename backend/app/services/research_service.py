import hashlib
import logging
from datetime import datetime, timezone
from urllib.parse import urlparse, urlunparse
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.integrations.tavily_client import TavilyClient, TavilyError, TavilySearchResult
from app.models.prospect import Prospect
from app.models.research_event import ResearchEvent
from app.models.research_run import ResearchRun
from app.models.source import Source

logger = logging.getLogger(__name__)


def normalize_url(url: str) -> str:
    parsed = urlparse(url.strip())
    scheme = parsed.scheme.lower() or "https"
    netloc = parsed.netloc.lower()
    path = parsed.path.rstrip("/") or "/"
    # Drop tracking fragments, keep query if meaningful
    return urlunparse((scheme, netloc, path, "", parsed.query, ""))


def compute_content_hash(title: str, snippet: str) -> str:
    normalized = " ".join(f"{title} {snippet}".lower().split())
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def record_event(
    db: Session,
    run: ResearchRun,
    stage: str,
    status: str,
    message: str,
    progress: int,
) -> ResearchEvent:
    run.current_stage = stage
    event = ResearchEvent(
        research_run_id=run.id,
        stage=stage,
        status=status,
        message=message,
        progress=progress,
        timestamp=datetime.now(timezone.utc),
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


def build_targeted_queries(prospect: Prospect, product_name: str, target_pain_points: str) -> list[str]:
    """Generate targeted public-web search queries across the 7 required research categories."""
    company = prospect.company_name.strip()
    domain = urlparse(prospect.company_website).netloc.replace("www.", "")
    role = prospect.job_title.strip()

    queries = [
        # 1. Company announcements & 2. Recent company news
        f'"{company}" announcements OR news OR press release',
        # 3. Funding announcements
        f'"{company}" funding OR investment OR raised OR series',
        # 4. Hiring activity and job postings
        f'"{company}" hiring OR careers OR "job openings" OR recruiting',
        # 5. Leadership changes
        f'"{company}" leadership OR appointed OR "new VP" OR "new CEO" OR executive',
        # 6. Technology initiatives
        f'"{company}" technology OR platform OR AI OR automation OR engineering blog site:{domain}',
        # 7. Publicly discussed operational challenges + role context
        f'"{company}" "{role}" OR "{company}" operational challenges OR scaling OR growth',
    ]
    return queries


def save_deduplicated_sources(
    db: Session,
    run_id: UUID,
    results: list[TavilySearchResult],
) -> list[Source]:
    """Persist unique sources for a research run, deduplicating by normalized URL and content hash."""
    existing_sources = list(
        db.scalars(select(Source).where(Source.research_run_id == run_id)).all()
    )
    seen_urls = {normalize_url(s.url) for s in existing_sources}
    seen_hashes = {s.content_hash for s in existing_sources}

    saved: list[Source] = []
    now = datetime.now(timezone.utc)

    for item in results:
        norm_url = normalize_url(item.url)
        content_hash = compute_content_hash(item.title, item.snippet)

        if norm_url in seen_urls or content_hash in seen_hashes:
            continue

        seen_urls.add(norm_url)
        seen_hashes.add(content_hash)

        source = Source(
            research_run_id=run_id,
            title=item.title[:500],
            url=norm_url[:2048],
            publisher=item.publisher[:255],
            published_at=item.published_at,
            retrieved_at=now,
            snippet=item.snippet,
            content_hash=content_hash,
        )
        db.add(source)
        saved.append(source)

    if saved:
        db.commit()
        for src in saved:
            db.refresh(src)

    return saved


async def execute_web_research(
    db: Session,
    run: ResearchRun,
    prospect: Prospect,
    tavily_client: TavilyClient | None = None,
) -> tuple[list[Source], list[str]]:
    """Run targeted Tavily searches, handle partial failures gracefully, and save deduplicated sources."""
    client = tavily_client or TavilyClient()

    record_event(
        db,
        run,
        stage="prospect_validation",
        status="completed",
        message=f"Validated prospect {prospect.full_name} ({prospect.job_title} at {prospect.company_name}).",
        progress=10,
    )

    domain = urlparse(prospect.company_website).netloc.replace("www.", "")
    record_event(
        db,
        run,
        stage="company_identification",
        status="completed",
        message=f"Identified target company {prospect.company_name} ({domain}).",
        progress=20,
    )

    queries = build_targeted_queries(prospect, run.product_name, run.target_pain_points)
    record_event(
        db,
        run,
        stage="web_research",
        status="in_progress",
        message=f"Generated {len(queries)} targeted search queries; querying public web sources via Tavily.",
        progress=30,
    )

    all_results: list[TavilySearchResult] = []
    errors: list[str] = []

    for idx, query in enumerate(queries, start=1):
        try:
            batch = await client.search(query=query, max_results=4)
            all_results.extend(batch)
        except TavilyError as exc:
            logger.warning("Tavily query %d failed for run %s: %s", idx, run.id, str(exc))
            errors.append(str(exc))

    # If every single query failed, fail the run cleanly so caller can record & retry
    if not all_results and errors:
        raise TavilyError(f"All search queries failed. First error: {errors[0]}")

    record_event(
        db,
        run,
        stage="web_research",
        status="completed",
        message=f"Retrieved {len(all_results)} raw search results across {len(queries)} queries.",
        progress=38,
    )

    saved_sources = save_deduplicated_sources(db, run.id, all_results)
    total_sources = list(
        db.scalars(select(Source).where(Source.research_run_id == run.id)).all()
    )

    record_event(
        db,
        run,
        stage="source_collection",
        status="completed",
        message=f"Saved {len(saved_sources)} new deduplicated sources ({len(total_sources)} total).",
        progress=45,
    )

    return total_sources, errors
