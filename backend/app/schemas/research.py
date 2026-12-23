from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ResearchRunCreate(BaseModel):
    prospect_id: UUID
    product_name: str = Field(..., min_length=1, max_length=255)
    product_description: str = Field(..., min_length=1)
    value_proposition: str = Field(..., min_length=1)
    target_pain_points: str = Field(..., min_length=1)


class SourceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    research_run_id: UUID
    title: str
    url: str
    publisher: str
    published_at: datetime | None
    retrieved_at: datetime
    snippet: str
    content_hash: str


class ResearchEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    research_run_id: UUID
    stage: str
    status: str
    message: str
    progress: int
    timestamp: datetime


class ResearchRunRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    prospect_id: UUID
    status: str
    current_stage: str
    product_name: str
    product_description: str
    value_proposition: str
    target_pain_points: str
    is_demo: bool
    started_at: datetime | None
    completed_at: datetime | None
    error_message: str | None
    created_at: datetime


class ResearchRunSummary(ResearchRunRead):
    prospect_name: str
    company_name: str
    sources_count: int
    signals_count: int
    top_signal_score: int | None = None
    latest_draft_id: UUID | None = None
    latest_draft_status: str | None = None


class ResearchRunDetail(ResearchRunRead):
    prospect_name: str
    company_name: str
    job_title: str
    company_website: str
    sources: list[SourceRead] = Field(default_factory=list)
    events: list[ResearchEventRead] = Field(default_factory=list)
    signals_count: int = 0
    latest_draft_id: UUID | None = None
    latest_draft_status: str | None = None


class DashboardStats(BaseModel):
    total_prospects: int
    total_runs: int
    completed_runs: int
    qualified_signals: int = 0
    drafts_generated: int
    pending_reviews: int
    approved_drafts: int
    recent_activity: list[dict[str, Any]]
    top_insight: dict[str, Any] | None = None


class AnalyticsResponse(BaseModel):
    days: int
    total_prospects_researched: int
    total_runs: int
    completed_runs: int
    failed_runs: int
    running_runs: int
    pending_runs: int
    average_signal_score: float
    strong_signal_percentage: float
    signal_distribution: dict[str, int]
    signal_categories: list[dict[str, Any]]
    drafts_generated: int
    drafts_approved: int
    drafts_rejected: int
    drafts_pending: int
    activity_over_time: list[dict[str, Any]]
