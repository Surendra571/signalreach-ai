import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ResearchRun(Base):
    __tablename__ = "research_runs"
    __table_args__ = (
        Index("ix_research_runs_prospect_created", "prospect_id", "created_at"),
        Index("ix_research_runs_status", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    prospect_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("prospects.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(50), nullable=False, default="pending")
    current_stage: Mapped[str] = mapped_column(String(100), nullable=False, default="queued")

    product_name: Mapped[str] = mapped_column(String(255), nullable=False)
    product_description: Mapped[str] = mapped_column(Text, nullable=False)
    value_proposition: Mapped[str] = mapped_column(Text, nullable=False)
    target_pain_points: Mapped[str] = mapped_column(Text, nullable=False)

    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    prospect = relationship("Prospect", back_populates="research_runs")
    sources = relationship("Source", back_populates="research_run", cascade="all, delete-orphan")
    signals = relationship("Signal", back_populates="research_run", cascade="all, delete-orphan")
    outreach_drafts = relationship(
        "OutreachDraft", back_populates="research_run", cascade="all, delete-orphan"
    )
    events = relationship(
        "ResearchEvent",
        back_populates="research_run",
        cascade="all, delete-orphan",
        order_by="ResearchEvent.timestamp",
    )
