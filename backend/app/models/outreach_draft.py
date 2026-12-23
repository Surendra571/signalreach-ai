import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import JSON, DateTime, ForeignKey, Index, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class OutreachDraft(Base):
    __tablename__ = "outreach_drafts"
    __table_args__ = (
        Index("ix_outreach_drafts_research_run_id", "research_run_id"),
        Index("ix_outreach_drafts_review_status", "review_status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    research_run_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("research_runs.id", ondelete="CASCADE"), nullable=False
    )
    subject: Mapped[str] = mapped_column(String(500), nullable=False)
    opening_line: Mapped[str] = mapped_column(Text, nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    personalization_explanation: Mapped[str | None] = mapped_column(Text, nullable=True)

    selected_signal_ids: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    verification_status: Mapped[str] = mapped_column(String(50), nullable=False, default="pending")
    verification_notes: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    review_status: Mapped[str] = mapped_column(String(50), nullable=False, default="generated")

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    research_run = relationship("ResearchRun", back_populates="outreach_drafts")
    review_actions = relationship(
        "ReviewAction",
        back_populates="draft",
        cascade="all, delete-orphan",
        order_by="desc(ReviewAction.created_at)",
    )
