from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class GeneratedOutreachOutput(BaseModel):
    subject: str = Field(..., min_length=3, max_length=500)
    opening_line: str = Field(..., min_length=10)
    business_relevance: str = Field(..., min_length=10)
    product_value_proposition: str = Field(..., min_length=10)
    call_to_action: str = Field(..., min_length=5)
    body: str = Field(..., min_length=20)
    selected_signal_ids: list[str] = Field(..., min_length=1)
    personalization_explanation: str = Field(..., min_length=10)


class DraftGenerateRequest(BaseModel):
    research_run_id: UUID
    signal_ids: list[UUID] | None = None
    reviewer_notes: str | None = None


class DraftUpdateRequest(BaseModel):
    subject: str | None = Field(default=None, min_length=3, max_length=500)
    opening_line: str | None = Field(default=None, min_length=5)
    body: str | None = Field(default=None, min_length=10)
    reviewer: str = Field(default="human_reviewer", min_length=1, max_length=255)
    notes: str | None = None


class DraftActionRequest(BaseModel):
    reviewer: str = Field(default="human_reviewer", min_length=1, max_length=255)
    notes: str | None = None


class ReviewActionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    draft_id: UUID
    action: str
    previous_content: dict[str, Any] | None
    updated_content: dict[str, Any] | None
    reviewer: str
    notes: str | None
    created_at: datetime


class OutreachDraftRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    research_run_id: UUID
    subject: str
    opening_line: str
    body: str
    personalization_explanation: str | None
    selected_signal_ids: list[str]
    verification_status: str
    verification_notes: dict[str, Any]
    review_status: str
    created_at: datetime
    updated_at: datetime
    review_actions: list[ReviewActionRead] = Field(default_factory=list)
    prospect_name: str | None = None
    company_name: str | None = None
