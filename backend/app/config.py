import json
from functools import lru_cache
from typing import List

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "SignalReach AI"
    environment: str = "development"
    log_level: str = "INFO"

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/signalreach"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,https://signalreach-ai.vercel.app"

    tavily_api_key: str = ""
    claude_api_key: str = ""
    claude_model: str = "claude-sonnet-4-20250514"

    # External API resilience settings
    http_timeout_seconds: float = 30.0
    max_retries: int = 3
    retry_base_delay: float = 1.0

    # Configurable source credibility scoring weights (max 20)
    credibility_tier1_domains: List[str] = Field(
        default_factory=lambda: [
            "sec.gov",
            "reuters.com",
            "bloomberg.com",
            "wsj.com",
            "ft.com",
            "techcrunch.com",
            "prnewswire.com",
            "businesswire.com",
            "globenewswire.com",
            "forbes.com",
            "cnbc.com",
            "venturebeat.com",
        ]
    )
    credibility_tier2_domains: List[str] = Field(
        default_factory=lambda: [
            "crunchbase.com",
            "pitchbook.com",
            "builtin.com",
            "greenhouse.io",
            "lever.co",
            "ashbyhq.com",
            "github.com",
            "medium.com",
            "substack.com",
            "yahoo.com",
            "axios.com",
            "theinformation.com",
        ]
    )

    @field_validator("database_url")
    @classmethod
    def normalize_database_url(cls, v: str) -> str:
        # Render / Heroku style postgres:// or postgresql:// -> postgresql+psycopg://
        if v.startswith("postgres://"):
            return v.replace("postgres://", "postgresql+psycopg://", 1)
        if v.startswith("postgresql://") and "+psycopg" not in v:
            return v.replace("postgresql://", "postgresql+psycopg://", 1)
        return v

    def get_cors_origins(self) -> List[str]:
        raw = self.cors_origins.strip()
        if raw.startswith("["):
            try:
                parsed = json.loads(raw)
                if isinstance(parsed, list):
                    return [str(item).strip() for item in parsed if str(item).strip()]
            except json.JSONDecodeError:
                pass
        return [origin.strip() for origin in raw.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
