from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

SIGNAL_CATEGORIES = (
    "funding",
    "hiring",
    "expansion",
    "leadership",
    "technology",
    "operational_challenges",
    "strategic_initiatives",
)

SignalTypeLiteral = Literal[
    "funding",
    "hiring",
    "expansion",
    "leadership",
    "technology",
    "operational_challenges",
    "strategic_initiatives",
]


class ExtractedSignalItem(BaseModel):
    signal_type: str = Field(..., min_length=2, max_length=100)
    description: str = Field(..., min_length=5)
    evidence: str = Field(..., min_length=5)
    source_url: str = Field(..., min_length=5)
    published_at: datetime | None = None
    business_implication: str | None = None
    relevance_score: int = Field(default=0, ge=0, le=40)
    specificity_score: int = Field(default=0, ge=0, le=15)

    @field_validator("signal_type")
    @classmethod
    def normalize_signal_type(cls, v: str) -> str:
        normalized = v.strip().lower().replace(" ", "_").replace("-", "_")
        aliases = {
            "operational_challenge": "operational_challenges",
            "operations": "operational_challenges",
            "strategic_initiative": "strategic_initiatives",
            "strategy": "strategic_initiatives",
            "tech": "technology",
        }
        normalized = aliases.get(normalized, normalized)
        if normalized not in SIGNAL_CATEGORIES:
            raise ValueError(f"Unsupported signal_type '{v}'. Must be one of {SIGNAL_CATEGORIES}")
        return normalized


class SignalExtractionOutput(BaseModel):
    signals: list[ExtractedSignalItem] = Field(default_factory=list)


class SignalRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    research_run_id: UUID
    source_id: UUID
    signal_type: str
    description: str
    business_implication: str | None
    relevance_score: int
    freshness_score: int
    credibility_score: int
    specificity_score: int
    total_score: int
    score_explanation: dict[str, Any]
    evidence: str
    created_at: datetime
    source_title: str | None = None
    source_url: str | None = None
    source_publisher: str | None = None
    source_published_at: datetime | None = None
