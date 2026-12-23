import logging
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.integrations.claude_client import ClaudeClient
from app.models.prospect import Prospect
from app.models.research_run import ResearchRun
from app.models.signal import Signal
from app.models.source import Source
from app.schemas.signal import ExtractedSignalItem, SignalExtractionOutput
from app.services.research_service import normalize_url
from app.services.scoring_service import score_signal

logger = logging.getLogger(__name__)

SIGNAL_EXTRACTION_SYSTEM_PROMPT = """You are a strict B2B business intelligence analyst.
Extract ONLY verifiable business signals directly supported by the provided source snippets.

Rules:
1. Only extract signals explicitly supported by the source text. Do NOT invent facts, metrics, dates, or URLs.
2. If there is no meaningful business signal in the source, return {"signals": []}.
3. Valid signal_type values: funding, hiring, expansion, leadership, technology, operational_challenges, strategic_initiatives.
4. "evidence" MUST be a verbatim or near-verbatim supporting passage from the source snippet.
5. "source_url" MUST exactly match one of the provided source URLs.
6. Return ONLY valid JSON matching:
{
  "signals": [
    {
      "signal_type": "hiring",
      "description": "...",
      "evidence": "...",
      "source_url": "...",
      "published_at": null,
      "business_implication": "...",
      "relevance_score": 0,
      "specificity_score": 0
    }
  ]
}
"""


def _deduplicate_signal_key(signal_type: str, description: str) -> str:
    norm_desc = " ".join(description.lower().split())[:120]
    return f"{signal_type}:{norm_desc}"


async def extract_and_score_signals(
    db: Session,
    run: ResearchRun,
    prospect: Prospect,
    sources: list[Source],
    claude_client: ClaudeClient | None = None,
) -> list[Signal]:
    """Extract structured signals from collected sources using Claude and score them deterministically."""
    if not sources:
        return []

    client = claude_client or ClaudeClient()
    source_by_norm_url = {normalize_url(src.url): src for src in sources}
    source_by_exact_url = {src.url: src for src in sources}

    existing_signals = list(
        db.scalars(select(Signal).where(Signal.research_run_id == run.id)).all()
    )
    seen_keys = {_deduplicate_signal_key(s.signal_type, s.description) for s in existing_signals}

    extracted_items: list[ExtractedSignalItem] = []

    # Process sources in batches of up to 5 to keep context focused and avoid token limits
    batch_size = 5
    for i in range(0, len(sources), batch_size):
        batch = sources[i : i + batch_size]
        sources_payload = [
            {
                "title": s.title,
                "url": s.url,
                "publisher": s.publisher,
                "published_at": s.published_at.isoformat() if s.published_at else None,
                "snippet": s.snippet[:1200],
            }
            for s in batch
        ]
        user_prompt = (
            f"Target Prospect: {prospect.full_name}, {prospect.job_title} at {prospect.company_name} "
            f"({prospect.company_website})\n"
            f"Seller Product: {run.product_name}\n"
            f"Product Description: {run.product_description}\n"
            f"Value Proposition: {run.value_proposition}\n"
            f"Target Pain Points: {run.target_pain_points}\n\n"
            f"Collected Public Sources:\n{sources_payload}\n\n"
            "Extract business signals supported by these sources. Return JSON only."
        )
        output = await client.complete_json(
            system_prompt=SIGNAL_EXTRACTION_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            response_model=SignalExtractionOutput,
        )
        extracted_items.extend(output.signals)

    saved_signals: list[Signal] = []
    for item in extracted_items:
        matched_source = (
            source_by_exact_url.get(item.source_url)
            or source_by_norm_url.get(normalize_url(item.source_url))
        )
        if not matched_source:
            logger.warning(
                "Dropping extracted signal with unmatched source_url=%s for run=%s",
                item.source_url,
                run.id,
            )
            continue

        # Verify evidence has minimal overlap with the source snippet/title to prevent hallucination
        source_text = f"{matched_source.title} {matched_source.snippet}".lower()
        evidence_words = [w.strip(".,;:!?\"'()") for w in item.evidence.lower().split() if len(w) >= 4]
        if evidence_words:
            overlap = sum(1 for w in evidence_words if w in source_text) / len(evidence_words)
            if overlap < 0.25:
                logger.warning(
                    "Dropping signal whose evidence does not match source snippet (overlap=%.2f) for run=%s",
                    overlap,
                    run.id,
                )
                continue

        dedup_key = _deduplicate_signal_key(item.signal_type, item.description)
        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)

        pub_date = matched_source.published_at or item.published_at
        scores = score_signal(
            raw_relevance=item.relevance_score,
            raw_specificity=item.specificity_score,
            description=item.description,
            evidence=item.evidence,
            published_at=pub_date,
            publisher=matched_source.publisher,
            company_website=prospect.company_website,
            product_name=run.product_name,
            value_proposition=run.value_proposition,
            target_pain_points=run.target_pain_points,
        )

        signal = Signal(
            research_run_id=run.id,
            source_id=matched_source.id,
            signal_type=item.signal_type,
            description=item.description,
            business_implication=item.business_implication,
            relevance_score=scores["relevance_score"],
            freshness_score=scores["freshness_score"],
            credibility_score=scores["credibility_score"],
            specificity_score=scores["specificity_score"],
            total_score=scores["total_score"],
            score_explanation=scores["score_explanation"],
            evidence=item.evidence,
        )
        db.add(signal)
        saved_signals.append(signal)

    if saved_signals:
        db.commit()
        for sig in saved_signals:
            db.refresh(sig)

    return list(
        db.scalars(
            select(Signal)
            .where(Signal.research_run_id == run.id)
            .order_by(Signal.total_score.desc())
        ).all()
    )
