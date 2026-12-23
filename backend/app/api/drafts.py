from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.integrations.claude_client import ClaudeError
from app.models.outreach_draft import OutreachDraft
from app.models.prospect import Prospect
from app.models.research_run import ResearchRun
from app.models.review_action import ReviewAction
from app.schemas.draft import (
    DraftActionRequest,
    DraftGenerateRequest,
    DraftUpdateRequest,
    OutreachDraftRead,
)
from app.services.personalization_service import generate_verified_outreach_draft

router = APIRouter(prefix="/api/drafts", tags=["drafts"])


def _hydrate_draft(db: Session, draft: OutreachDraft) -> OutreachDraftRead:
    run = db.get(ResearchRun, draft.research_run_id)
    prospect = db.get(Prospect, run.prospect_id) if run else None
    return OutreachDraftRead(
        id=draft.id,
        research_run_id=draft.research_run_id,
        subject=draft.subject,
        opening_line=draft.opening_line,
        body=draft.body,
        personalization_explanation=draft.personalization_explanation,
        selected_signal_ids=draft.selected_signal_ids,
        verification_status=draft.verification_status,
        verification_notes=draft.verification_notes,
        review_status=draft.review_status,
        created_at=draft.created_at,
        updated_at=draft.updated_at,
        review_actions=draft.review_actions,
        prospect_name=prospect.full_name if prospect else None,
        company_name=prospect.company_name if prospect else None,
    )


@router.post("/generate", response_model=OutreachDraftRead, status_code=status.HTTP_201_CREATED)
async def generate_draft(
    payload: DraftGenerateRequest, db: Session = Depends(get_db)
) -> OutreachDraftRead:
    run = db.get(ResearchRun, payload.research_run_id)
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research run not found")
    prospect = db.get(Prospect, run.prospect_id)
    if not prospect:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prospect not found")

    try:
        draft = await generate_verified_outreach_draft(
            db,
            run,
            prospect,
            signal_ids=payload.signal_ids,
            reviewer_notes=payload.reviewer_notes,
        )
    except ClaudeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    action = ReviewAction(
        draft_id=draft.id,
        action="generated",
        updated_content={"subject": draft.subject, "opening_line": draft.opening_line, "body": draft.body},
        reviewer="system",
        notes=payload.reviewer_notes,
    )
    db.add(action)
    db.commit()
    db.refresh(draft)
    return _hydrate_draft(db, draft)


@router.get("", response_model=list[OutreachDraftRead])
def list_drafts(
    review_status: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> list[OutreachDraftRead]:
    stmt = select(OutreachDraft).order_by(OutreachDraft.created_at.desc())
    if review_status and review_status != "all":
        stmt = stmt.where(OutreachDraft.review_status == review_status)
    drafts = list(db.scalars(stmt.offset(offset).limit(limit)).all())
    return [_hydrate_draft(db, d) for d in drafts]


@router.get("/{draft_id}", response_model=OutreachDraftRead)
def get_draft(draft_id: UUID, db: Session = Depends(get_db)) -> OutreachDraftRead:
    draft = db.get(OutreachDraft, draft_id)
    if not draft:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Draft not found")
    return _hydrate_draft(db, draft)


@router.put("/{draft_id}", response_model=OutreachDraftRead)
def update_draft(
    draft_id: UUID, payload: DraftUpdateRequest, db: Session = Depends(get_db)
) -> OutreachDraftRead:
    draft = db.get(OutreachDraft, draft_id)
    if not draft:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Draft not found")

    previous = {
        "subject": draft.subject,
        "opening_line": draft.opening_line,
        "body": draft.body,
    }

    if payload.subject is not None:
        draft.subject = payload.subject.strip()
    if payload.opening_line is not None:
        draft.opening_line = payload.opening_line.strip()
    if payload.body is not None:
        draft.body = payload.body.strip()

    if draft.review_status == "approved":
        # Editing an approved draft requires re-approval
        draft.review_status = "needs_review"

    updated = {
        "subject": draft.subject,
        "opening_line": draft.opening_line,
        "body": draft.body,
    }

    action = ReviewAction(
        draft_id=draft.id,
        action="edited",
        previous_content=previous,
        updated_content=updated,
        reviewer=payload.reviewer,
        notes=payload.notes,
    )
    db.add(action)
    db.commit()
    db.refresh(draft)
    return _hydrate_draft(db, draft)


@router.post("/{draft_id}/approve", response_model=OutreachDraftRead)
def approve_draft(
    draft_id: UUID, payload: DraftActionRequest, db: Session = Depends(get_db)
) -> OutreachDraftRead:
    draft = db.get(OutreachDraft, draft_id)
    if not draft:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Draft not found")

    if draft.verification_status == "insufficient_evidence":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot approve a draft with insufficient_evidence status.",
        )

    # Idempotent handling for repeated approval requests
    if draft.review_status == "approved":
        return _hydrate_draft(db, draft)

    previous_status = draft.review_status
    draft.review_status = "approved"
    action = ReviewAction(
        draft_id=draft.id,
        action="approved",
        previous_content={"review_status": previous_status},
        updated_content={"review_status": "approved"},
        reviewer=payload.reviewer,
        notes=payload.notes,
    )
    db.add(action)
    db.commit()
    db.refresh(draft)
    return _hydrate_draft(db, draft)


@router.post("/{draft_id}/reject", response_model=OutreachDraftRead)
def reject_draft(
    draft_id: UUID, payload: DraftActionRequest, db: Session = Depends(get_db)
) -> OutreachDraftRead:
    draft = db.get(OutreachDraft, draft_id)
    if not draft:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Draft not found")

    if draft.review_status == "rejected":
        return _hydrate_draft(db, draft)

    previous_status = draft.review_status
    draft.review_status = "rejected"
    action = ReviewAction(
        draft_id=draft.id,
        action="rejected",
        previous_content={"review_status": previous_status},
        updated_content={"review_status": "rejected"},
        reviewer=payload.reviewer,
        notes=payload.notes,
    )
    db.add(action)
    db.commit()
    db.refresh(draft)
    return _hydrate_draft(db, draft)
