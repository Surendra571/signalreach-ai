import asyncio
import json
import logging
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from sse_starlette.sse import EventSourceResponse

from app.database import SessionLocal, get_db
from app.integrations.claude_client import ClaudeClient, ClaudeError
from app.integrations.tavily_client import TavilyClient, TavilyError
from app.models.outreach_draft import OutreachDraft
from app.models.prospect import Prospect
from app.models.research_event import ResearchEvent
from app.models.research_run import ResearchRun
from app.models.review_action import ReviewAction
from app.models.signal import Signal
from app.models.source import Source
from app.schemas.research import (
    AnalyticsResponse,
    DashboardStats,
    ResearchRunCreate,
    ResearchRunDetail,
    ResearchRunRead,
    ResearchRunSummary,
)
from app.schemas.signal import SignalRead
from app.services.personalization_service import generate_verified_outreach_draft
from app.services.research_service import execute_web_research, record_event
from app.services.signal_extractor import extract_and_score_signals

logger = logging.getLogger(__name__)
router = APIRouter(tags=["research"])

TERMINAL_RUN_STATUSES = {"completed", "failed", "insufficient_evidence", "needs_review"}


async def run_research_pipeline(
    run_id: UUID,
    session_factory=SessionLocal,
    tavily_client: TavilyClient | None = None,
    claude_client: ClaudeClient | None = None,
) -> None:
    """Execute the full end-to-end research, signal extraction, scoring, drafting, and verification pipeline."""
    db = session_factory()
    try:
        run = db.get(ResearchRun, run_id)
        if not run:
            return
        prospect = db.get(Prospect, run.prospect_id)
        if not prospect:
            run.status = "failed"
            run.error_message = "Associated prospect not found."
            db.commit()
            return

        run.status = "running"
        run.error_message = None
        if not run.started_at:
            run.started_at = datetime.now(timezone.utc)
        db.commit()

        # Stages 1-4: Prospect validation, company ID, Tavily search, deduplicated source collection
        existing_sources = list(db.scalars(select(Source).where(Source.research_run_id == run.id)).all())
        if existing_sources:
            sources = existing_sources
            record_event(
                db,
                run,
                stage="source_collection",
                status="completed",
                message=f"Resumed with {len(sources)} previously collected sources.",
                progress=45,
            )
        else:
            sources, partial_errors = await execute_web_research(
                db, run, prospect, tavily_client=tavily_client
            )
            if partial_errors:
                logger.info("Run %s completed web research with %d partial query errors", run.id, len(partial_errors))

        # Stages 5-6: Signal extraction & deterministic scoring
        existing_signals = list(
            db.scalars(
                select(Signal)
                .where(Signal.research_run_id == run.id)
                .order_by(Signal.total_score.desc())
            ).all()
        )
        if existing_signals:
            signals = existing_signals
            record_event(
                db,
                run,
                stage="signal_scoring",
                status="completed",
                message=f"Resumed with {len(signals)} previously scored signals.",
                progress=70,
            )
        else:
            record_event(
                db,
                run,
                stage="signal_extraction",
                status="in_progress",
                message=f"Extracting structured business signals from {len(sources)} sources via Claude.",
                progress=55,
            )
            signals = await extract_and_score_signals(
                db, run, prospect, sources, claude_client=claude_client
            )
            record_event(
                db,
                run,
                stage="signal_extraction",
                status="completed",
                message=f"Extracted {len(signals)} verifiable business signals.",
                progress=62,
            )
            record_event(
                db,
                run,
                stage="signal_scoring",
                status="completed",
                message=f"Scored {len(signals)} signals deterministically (relevance, freshness, credibility, specificity).",
                progress=70,
            )

        # Stages 7-9: Outreach generation, evidence verification, final review prep
        existing_draft = db.scalar(
            select(OutreachDraft)
            .where(OutreachDraft.research_run_id == run.id)
            .order_by(OutreachDraft.created_at.desc())
            .limit(1)
        )
        if existing_draft:
            draft = existing_draft
            record_event(
                db,
                run,
                stage="outreach_generation",
                status="completed",
                message="Resumed with existing generated outreach draft.",
                progress=88,
            )
        else:
            record_event(
                db,
                run,
                stage="outreach_generation",
                status="in_progress",
                message="Generating evidence-grounded outreach draft via Claude.",
                progress=80,
            )
            draft = await generate_verified_outreach_draft(
                db, run, prospect, claude_client=claude_client
            )
            db.add(
                ReviewAction(
                    draft_id=draft.id,
                    action="generated",
                    updated_content={
                        "subject": draft.subject,
                        "opening_line": draft.opening_line,
                        "body": draft.body,
                    },
                    reviewer="system",
                )
            )
            db.commit()
            record_event(
                db,
                run,
                stage="outreach_generation",
                status="completed",
                message="Draft generated; running deterministic evidence verification.",
                progress=88,
            )

        record_event(
            db,
            run,
            stage="evidence_verification",
            status="completed" if draft.verification_status == "verified" else "warning",
            message=f"Verification status: {draft.verification_status}.",
            progress=94,
        )

        if draft.verification_status == "insufficient_evidence":
            run.status = "insufficient_evidence"
            final_msg = "Completed with insufficient public evidence to personalise outreach safely."
        elif draft.verification_status in ("flagged", "conflicting_evidence"):
            run.status = "needs_review"
            final_msg = f"Draft prepared for mandatory human review ({draft.verification_status})."
        else:
            run.status = "completed"
            final_msg = "Research complete and verified draft ready for human approval."

        run.completed_at = datetime.now(timezone.utc)
        db.commit()

        record_event(
            db,
            run,
            stage="final_review_preparation",
            status=run.status,
            message=final_msg,
            progress=100,
        )

    except (TavilyError, ClaudeError) as exc:
        logger.error("External API failure in research run %s: %s", run_id, str(exc))
        run = db.get(ResearchRun, run_id)
        if run:
            run.status = "failed"
            run.error_message = str(exc)
            run.completed_at = datetime.now(timezone.utc)
            db.commit()
            record_event(
                db,
                run,
                stage=run.current_stage or "web_research",
                status="failed",
                message=str(exc),
                progress=0,
            )
    except Exception as exc:
        logger.exception("Unexpected error in research run %s", run_id)
        run = db.get(ResearchRun, run_id)
        if run:
            run.status = "failed"
            run.error_message = f"Unexpected internal error: {exc}"
            run.completed_at = datetime.now(timezone.utc)
            db.commit()
            record_event(
                db,
                run,
                stage=run.current_stage or "web_research",
                status="failed",
                message=run.error_message,
                progress=0,
            )
    finally:
        db.close()


@router.post("/api/research/run", response_model=ResearchRunRead, status_code=status.HTTP_202_ACCEPTED)
async def start_research_run(
    payload: ResearchRunCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> ResearchRun:
    prospect = db.get(Prospect, payload.prospect_id)
    if not prospect:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prospect not found")

    run = ResearchRun(
        prospect_id=prospect.id,
        status="pending",
        current_stage="prospect_validation",
        product_name=payload.product_name.strip(),
        product_description=payload.product_description.strip(),
        value_proposition=payload.value_proposition.strip(),
        target_pain_points=payload.target_pain_points.strip(),
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    record_event(
        db,
        run,
        stage="prospect_validation",
        status="pending",
        message="Research run queued.",
        progress=2,
    )

    background_tasks.add_task(run_research_pipeline, run.id)
    return run


@router.post("/api/research/{run_id}/retry", response_model=ResearchRunRead, status_code=status.HTTP_202_ACCEPTED)
async def retry_research_run(
    run_id: UUID,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> ResearchRun:
    run = db.get(ResearchRun, run_id)
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research run not found")
    if run.status == "running":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Research run is already running")

    run.status = "pending"
    run.error_message = None
    run.completed_at = None
    db.commit()
    db.refresh(run)

    record_event(
        db,
        run,
        stage=run.current_stage or "prospect_validation",
        status="pending",
        message="Retrying research run (preserving existing collected records).",
        progress=5,
    )

    background_tasks.add_task(run_research_pipeline, run.id)
    return run


@router.get("/api/research", response_model=list[ResearchRunSummary])
def list_research_runs(
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> list[ResearchRunSummary]:
    stmt = (
        select(ResearchRun, Prospect)
        .join(Prospect, ResearchRun.prospect_id == Prospect.id)
        .order_by(ResearchRun.created_at.desc())
    )
    if status_filter and status_filter != "all":
        stmt = stmt.where(ResearchRun.status == status_filter)
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            (Prospect.full_name.ilike(term)) | (Prospect.company_name.ilike(term))
        )
    rows = db.execute(stmt.offset(offset).limit(limit)).all()

    summaries: list[ResearchRunSummary] = []
    for run, prospect in rows:
        sources_count = db.scalar(
            select(func.count(Source.id)).where(Source.research_run_id == run.id)
        ) or 0
        signals_count = db.scalar(
            select(func.count(Signal.id)).where(Signal.research_run_id == run.id)
        ) or 0
        top_signal_score = db.scalar(
            select(func.max(Signal.total_score)).where(Signal.research_run_id == run.id)
        )
        latest_draft = db.scalar(
            select(OutreachDraft)
            .where(OutreachDraft.research_run_id == run.id)
            .order_by(OutreachDraft.created_at.desc())
            .limit(1)
        )
        summaries.append(
            ResearchRunSummary(
                id=run.id,
                prospect_id=run.prospect_id,
                status=run.status,
                current_stage=run.current_stage,
                product_name=run.product_name,
                product_description=run.product_description,
                value_proposition=run.value_proposition,
                target_pain_points=run.target_pain_points,
                is_demo=run.is_demo,
                started_at=run.started_at,
                completed_at=run.completed_at,
                error_message=run.error_message,
                created_at=run.created_at,
                prospect_name=prospect.full_name,
                company_name=prospect.company_name,
                sources_count=sources_count,
                signals_count=signals_count,
                top_signal_score=top_signal_score,
                latest_draft_id=latest_draft.id if latest_draft else None,
                latest_draft_status=latest_draft.review_status if latest_draft else None,
            )
        )
    return summaries


@router.get("/api/research/{run_id}", response_model=ResearchRunDetail)
def get_research_run(run_id: UUID, db: Session = Depends(get_db)) -> ResearchRunDetail:
    run = db.get(ResearchRun, run_id)
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research run not found")
    prospect = db.get(Prospect, run.prospect_id)
    sources = list(db.scalars(select(Source).where(Source.research_run_id == run.id)).all())
    events = list(
        db.scalars(
            select(ResearchEvent)
            .where(ResearchEvent.research_run_id == run.id)
            .order_by(ResearchEvent.timestamp.asc())
        ).all()
    )
    signals_count = db.scalar(
        select(func.count(Signal.id)).where(Signal.research_run_id == run.id)
    ) or 0
    latest_draft = db.scalar(
        select(OutreachDraft)
        .where(OutreachDraft.research_run_id == run.id)
        .order_by(OutreachDraft.created_at.desc())
        .limit(1)
    )

    return ResearchRunDetail(
        id=run.id,
        prospect_id=run.prospect_id,
        status=run.status,
        current_stage=run.current_stage,
        product_name=run.product_name,
        product_description=run.product_description,
        value_proposition=run.value_proposition,
        target_pain_points=run.target_pain_points,
        is_demo=run.is_demo,
        started_at=run.started_at,
        completed_at=run.completed_at,
        error_message=run.error_message,
        created_at=run.created_at,
        prospect_name=prospect.full_name if prospect else "Unknown",
        company_name=prospect.company_name if prospect else "Unknown",
        job_title=prospect.job_title if prospect else "",
        company_website=prospect.company_website if prospect else "",
        sources=sources,
        events=events,
        signals_count=signals_count,
        latest_draft_id=latest_draft.id if latest_draft else None,
        latest_draft_status=latest_draft.review_status if latest_draft else None,
    )


@router.get("/api/research/{run_id}/events")
async def stream_research_events(
    run_id: UUID, request: Request, db: Session = Depends(get_db)
) -> EventSourceResponse:
    run = db.get(ResearchRun, run_id)
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research run not found")

    session_factory = getattr(request.app.state, "session_factory", SessionLocal)

    async def event_generator():
        sent_ids: set[UUID] = set()
        while True:
            if await request.is_disconnected():
                break

            session = session_factory()
            try:
                current_run = session.get(ResearchRun, run_id)
                events = list(
                    session.scalars(
                        select(ResearchEvent)
                        .where(ResearchEvent.research_run_id == run_id)
                        .order_by(ResearchEvent.timestamp.asc())
                    ).all()
                )
                for ev in events:
                    if ev.id not in sent_ids:
                        sent_ids.add(ev.id)
                        payload = {
                            "id": str(ev.id),
                            "stage": ev.stage,
                            "status": ev.status,
                            "message": ev.message,
                            "progress": ev.progress,
                            "timestamp": ev.timestamp.isoformat(),
                            "run_status": current_run.status if current_run else "unknown",
                        }
                        yield {"event": "stage_update", "id": str(ev.id), "data": json.dumps(payload)}

                if current_run and current_run.status in TERMINAL_RUN_STATUSES:
                    yield {
                        "event": "run_complete",
                        "data": json.dumps(
                            {
                                "run_id": str(run_id),
                                "status": current_run.status,
                                "error_message": current_run.error_message,
                            }
                        ),
                    }
                    break
            finally:
                session.close()

            await asyncio.sleep(0.5)

    return EventSourceResponse(event_generator())


@router.get("/api/research/{run_id}/signals", response_model=list[SignalRead])
def get_run_signals(run_id: UUID, db: Session = Depends(get_db)) -> list[SignalRead]:
    run = db.get(ResearchRun, run_id)
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research run not found")
    rows = db.execute(
        select(Signal, Source)
        .join(Source, Signal.source_id == Source.id)
        .where(Signal.research_run_id == run_id)
        .order_by(Signal.total_score.desc())
    ).all()

    return [
        SignalRead(
            id=sig.id,
            research_run_id=sig.research_run_id,
            source_id=sig.source_id,
            signal_type=sig.signal_type,
            description=sig.description,
            business_implication=sig.business_implication,
            relevance_score=sig.relevance_score,
            freshness_score=sig.freshness_score,
            credibility_score=sig.credibility_score,
            specificity_score=sig.specificity_score,
            total_score=sig.total_score,
            score_explanation=sig.score_explanation,
            evidence=sig.evidence,
            created_at=sig.created_at,
            source_title=src.title,
            source_url=src.url,
            source_publisher=src.publisher,
            source_published_at=src.published_at,
        )
        for sig, src in rows
    ]


@router.get("/api/signals/{signal_id}", response_model=SignalRead)
def get_signal(signal_id: UUID, db: Session = Depends(get_db)) -> SignalRead:
    sig = db.get(Signal, signal_id)
    if not sig:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Signal not found")
    src = db.get(Source, sig.source_id)
    return SignalRead(
        id=sig.id,
        research_run_id=sig.research_run_id,
        source_id=sig.source_id,
        signal_type=sig.signal_type,
        description=sig.description,
        business_implication=sig.business_implication,
        relevance_score=sig.relevance_score,
        freshness_score=sig.freshness_score,
        credibility_score=sig.credibility_score,
        specificity_score=sig.specificity_score,
        total_score=sig.total_score,
        score_explanation=sig.score_explanation,
        evidence=sig.evidence,
        created_at=sig.created_at,
        source_title=src.title if src else None,
        source_url=src.url if src else None,
        source_publisher=src.publisher if src else None,
        source_published_at=src.published_at if src else None,
    )


@router.get("/api/dashboard/stats", response_model=DashboardStats)
def get_dashboard_stats(db: Session = Depends(get_db)) -> DashboardStats:
    total_prospects = db.scalar(select(func.count(Prospect.id))) or 0
    total_runs = db.scalar(select(func.count(ResearchRun.id))) or 0
    completed_runs = (
        db.scalar(
            select(func.count(ResearchRun.id)).where(
                ResearchRun.status.in_(["completed", "needs_review", "insufficient_evidence"])
            )
        )
        or 0
    )
    drafts_generated = db.scalar(select(func.count(OutreachDraft.id))) or 0
    pending_reviews = (
        db.scalar(
            select(func.count(OutreachDraft.id)).where(
                OutreachDraft.review_status.in_(["generated", "needs_review"])
            )
        )
        or 0
    )
    approved_drafts = (
        db.scalar(
            select(func.count(OutreachDraft.id)).where(OutreachDraft.review_status == "approved")
        )
        or 0
    )

    qualified_signals = (
        db.scalar(select(func.count(Signal.id)).where(Signal.total_score >= 60)) or 0
    )

    recent_runs = db.execute(
        select(ResearchRun, Prospect)
        .join(Prospect, ResearchRun.prospect_id == Prospect.id)
        .order_by(ResearchRun.created_at.desc())
        .limit(8)
    ).all()

    recent_activity = []
    for run, prospect in recent_runs:
        top_score = db.scalar(
            select(func.max(Signal.total_score)).where(Signal.research_run_id == run.id)
        )
        latest_draft = db.scalar(
            select(OutreachDraft)
            .where(OutreachDraft.research_run_id == run.id)
            .order_by(OutreachDraft.created_at.desc())
            .limit(1)
        )
        recent_activity.append(
            {
                "run_id": str(run.id),
                "prospect_name": prospect.full_name,
                "company_name": prospect.company_name,
                "status": run.status,
                "current_stage": run.current_stage,
                "top_signal_score": top_score,
                "draft_status": latest_draft.review_status if latest_draft else None,
                "draft_id": str(latest_draft.id) if latest_draft else None,
                "is_demo": run.is_demo,
                "created_at": run.created_at.isoformat(),
            }
        )

    top_sig_row = db.execute(
        select(Signal, ResearchRun, Prospect)
        .join(ResearchRun, Signal.research_run_id == ResearchRun.id)
        .join(Prospect, ResearchRun.prospect_id == Prospect.id)
        .order_by(Signal.total_score.desc())
        .limit(1)
    ).first()

    top_insight = None
    if top_sig_row:
        sig, run, prospect = top_sig_row
        top_insight = {
            "run_id": str(run.id),
            "prospect_name": prospect.full_name,
            "company_name": prospect.company_name,
            "signal_type": sig.signal_type,
            "description": sig.description,
            "business_implication": sig.business_implication,
            "total_score": sig.total_score,
        }

    return DashboardStats(
        total_prospects=total_prospects,
        total_runs=total_runs,
        completed_runs=completed_runs,
        qualified_signals=qualified_signals,
        drafts_generated=drafts_generated,
        pending_reviews=pending_reviews,
        approved_drafts=approved_drafts,
        recent_activity=recent_activity,
        top_insight=top_insight,
    )


@router.get("/api/analytics", response_model=AnalyticsResponse)
def get_analytics(
    days: int = Query(default=30, ge=1, le=365),
    db: Session = Depends(get_db),
) -> AnalyticsResponse:
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    runs = list(
        db.scalars(select(ResearchRun).where(ResearchRun.created_at >= cutoff)).all()
    )
    run_ids = [r.id for r in runs]

    total_prospects_researched = len({r.prospect_id for r in runs})
    total_runs = len(runs)
    completed_runs = sum(
        1 for r in runs if r.status in ("completed", "needs_review", "insufficient_evidence")
    )
    failed_runs = sum(1 for r in runs if r.status == "failed")
    running_runs = sum(1 for r in runs if r.status == "running")
    pending_runs = sum(1 for r in runs if r.status == "pending")

    signals = (
        list(db.scalars(select(Signal).where(Signal.research_run_id.in_(run_ids))).all())
        if run_ids
        else []
    )
    avg_score = round(sum(s.total_score for s in signals) / len(signals), 1) if signals else 0.0
    strong_count = sum(1 for s in signals if s.total_score >= 70)
    moderate_count = sum(1 for s in signals if 45 <= s.total_score < 70)
    weak_count = sum(1 for s in signals if s.total_score < 45)
    strong_pct = round((strong_count / len(signals)) * 100, 1) if signals else 0.0

    cat_counts: dict[str, int] = {}
    for s in signals:
        cat_counts[s.signal_type] = cat_counts.get(s.signal_type, 0) + 1
    signal_categories = [
        {"category": k, "count": v}
        for k, v in sorted(cat_counts.items(), key=lambda x: x[1], reverse=True)
    ]

    drafts = (
        list(
            db.scalars(
                select(OutreachDraft).where(OutreachDraft.research_run_id.in_(run_ids))
            ).all()
        )
        if run_ids
        else []
    )
    drafts_generated = len(drafts)
    drafts_approved = sum(1 for d in drafts if d.review_status == "approved")
    drafts_rejected = sum(1 for d in drafts if d.review_status == "rejected")
    drafts_pending = sum(1 for d in drafts if d.review_status in ("generated", "needs_review"))

    daily_map: dict[str, dict[str, int]] = {}
    for r in runs:
        day_key = r.created_at.strftime("%Y-%m-%d")
        if day_key not in daily_map:
            daily_map[day_key] = {"total": 0, "completed": 0, "failed": 0}
        daily_map[day_key]["total"] += 1
        if r.status in ("completed", "needs_review", "insufficient_evidence"):
            daily_map[day_key]["completed"] += 1
        elif r.status == "failed":
            daily_map[day_key]["failed"] += 1

    activity_over_time = [
        {"date": k, **v} for k, v in sorted(daily_map.items(), key=lambda x: x[0])
    ]

    return AnalyticsResponse(
        days=days,
        total_prospects_researched=total_prospects_researched,
        total_runs=total_runs,
        completed_runs=completed_runs,
        failed_runs=failed_runs,
        running_runs=running_runs,
        pending_runs=pending_runs,
        average_signal_score=avg_score,
        strong_signal_percentage=strong_pct,
        signal_distribution={
            "strong": strong_count,
            "moderate": moderate_count,
            "weak": weak_count,
        },
        signal_categories=signal_categories,
        drafts_generated=drafts_generated,
        drafts_approved=drafts_approved,
        drafts_rejected=drafts_rejected,
        drafts_pending=drafts_pending,
        activity_over_time=activity_over_time,
    )
