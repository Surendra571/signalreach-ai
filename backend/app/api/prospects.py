from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.prospect import Prospect
from app.models.research_run import ResearchRun
from app.models.signal import Signal
from app.schemas.prospect import ProspectCreate, ProspectRead, ProspectUpdate

router = APIRouter(prefix="/api/prospects", tags=["prospects"])


def _enrich_prospect(db: Session, prospect: Prospect) -> ProspectRead:
    latest_run = db.scalar(
        select(ResearchRun)
        .where(ResearchRun.prospect_id == prospect.id)
        .order_by(ResearchRun.created_at.desc())
        .limit(1)
    )
    top_score = None
    if latest_run:
        top_score = db.scalar(
            select(func.max(Signal.total_score)).where(Signal.research_run_id == latest_run.id)
        )
    return ProspectRead(
        id=prospect.id,
        full_name=prospect.full_name,
        company_name=prospect.company_name,
        job_title=prospect.job_title,
        company_website=prospect.company_website,
        linkedin_url=prospect.linkedin_url,
        is_demo=prospect.is_demo,
        created_at=prospect.created_at,
        updated_at=prospect.updated_at,
        latest_run_id=latest_run.id if latest_run else None,
        latest_run_status=latest_run.status if latest_run else None,
        top_signal_score=top_score,
        last_research_date=latest_run.created_at if latest_run else None,
    )


@router.post("", response_model=ProspectRead, status_code=status.HTTP_201_CREATED)
def create_prospect(payload: ProspectCreate, db: Session = Depends(get_db)) -> Prospect:
    prospect = Prospect(
        full_name=payload.full_name,
        company_name=payload.company_name,
        job_title=payload.job_title,
        company_website=payload.company_website,
        linkedin_url=payload.linkedin_url,
    )
    db.add(prospect)
    db.commit()
    db.refresh(prospect)
    return prospect


@router.get("", response_model=list[ProspectRead])
def list_prospects(
    search: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> list[ProspectRead]:
    stmt = select(Prospect).order_by(Prospect.created_at.desc())
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            (Prospect.full_name.ilike(term))
            | (Prospect.company_name.ilike(term))
            | (Prospect.job_title.ilike(term))
        )
    stmt = stmt.offset(offset).limit(limit)
    return [_enrich_prospect(db, p) for p in db.scalars(stmt).all()]


@router.get("/{prospect_id}", response_model=ProspectRead)
def get_prospect(prospect_id: UUID, db: Session = Depends(get_db)) -> ProspectRead:
    prospect = db.get(Prospect, prospect_id)
    if not prospect:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prospect not found")
    return _enrich_prospect(db, prospect)


@router.put("/{prospect_id}", response_model=ProspectRead)
def update_prospect(
    prospect_id: UUID, payload: ProspectUpdate, db: Session = Depends(get_db)
) -> Prospect:
    prospect = db.get(Prospect, prospect_id)
    if not prospect:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prospect not found")

    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(prospect, field, value)

    db.commit()
    db.refresh(prospect)
    return prospect


@router.delete("/{prospect_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_prospect(prospect_id: UUID, db: Session = Depends(get_db)) -> None:
    prospect = db.get(Prospect, prospect_id)
    if not prospect:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prospect not found")
    db.delete(prospect)
    db.commit()
