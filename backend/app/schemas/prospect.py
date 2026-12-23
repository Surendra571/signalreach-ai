from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator


class ProspectBase(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=255)
    company_name: str = Field(..., min_length=1, max_length=255)
    job_title: str = Field(..., min_length=1, max_length=255)
    company_website: str = Field(..., min_length=3, max_length=500)
    linkedin_url: str | None = Field(default=None, max_length=500)

    @field_validator("full_name", "company_name", "job_title", "company_website")
    @classmethod
    def strip_non_empty(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank")
        return cleaned

    @field_validator("company_website")
    @classmethod
    def validate_website_url(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned.startswith(("http://", "https://")):
            cleaned = f"https://{cleaned}"
        # Validate via Pydantic HttpUrl
        HttpUrl(cleaned)
        return cleaned

    @field_validator("linkedin_url")
    @classmethod
    def validate_linkedin_url(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        cleaned = v.strip()
        if not cleaned.startswith(("http://", "https://")):
            cleaned = f"https://{cleaned}"
        parsed = HttpUrl(cleaned)
        host = (parsed.host or "").lower()
        if host != "linkedin.com" and not host.endswith(".linkedin.com"):
            raise ValueError("linkedin_url must be a valid linkedin.com URL")
        return cleaned


class ProspectCreate(ProspectBase):
    pass


class ProspectUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    company_name: str | None = Field(default=None, min_length=1, max_length=255)
    job_title: str | None = Field(default=None, min_length=1, max_length=255)
    company_website: str | None = Field(default=None, min_length=3, max_length=500)
    linkedin_url: str | None = Field(default=None, max_length=500)

    @field_validator("full_name", "company_name", "job_title")
    @classmethod
    def strip_optional_non_empty(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank")
        return cleaned

    @field_validator("company_website")
    @classmethod
    def validate_optional_website_url(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("company_website cannot be blank")
        if not cleaned.startswith(("http://", "https://")):
            cleaned = f"https://{cleaned}"
        HttpUrl(cleaned)
        return cleaned

    @field_validator("linkedin_url")
    @classmethod
    def validate_optional_linkedin_url(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        cleaned = v.strip()
        if not cleaned.startswith(("http://", "https://")):
            cleaned = f"https://{cleaned}"
        parsed = HttpUrl(cleaned)
        host = (parsed.host or "").lower()
        if host != "linkedin.com" and not host.endswith(".linkedin.com"):
            raise ValueError("linkedin_url must be a valid linkedin.com URL")
        return cleaned


class ProspectRead(ProspectBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    is_demo: bool
    created_at: datetime
    updated_at: datetime
    latest_run_id: UUID | None = None
    latest_run_status: str | None = None
    top_signal_score: int | None = None
    last_research_date: datetime | None = None


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    database: Literal["connected", "disconnected"]
    app_name: str
    environment: str
    timestamp: datetime
    tavily_configured: bool
    claude_configured: bool
