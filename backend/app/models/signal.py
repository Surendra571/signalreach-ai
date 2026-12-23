import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import JSON, DateTime, ForeignKey, Index, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Signal(Base):
    __tablename__ = "signals"
    __table_args__ = (
        Index("ix_signals_research_run_id", "research_run_id"),
        Index("ix_signals_total_score", "total_score"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    research_run_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("research_runs.id", ondelete="CASCADE"), nullable=False
    )
    source_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("sources.id", ondelete="CASCADE"), nullable=False
    )
    signal_type: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    business_implication: Mapped[str | None] = mapped_column(Text, nullable=True)

    relevance_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    freshness_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    credibility_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    specificity_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    score_explanation: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)

    evidence: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    research_run = relationship("ResearchRun", back_populates="signals")
    source = relationship("Source", back_populates="signals")
