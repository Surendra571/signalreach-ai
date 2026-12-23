from datetime import datetime, timezone

from fastapi import APIRouter

from app.config import get_settings
from app.database import check_database_connection
from app.schemas.prospect import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
@router.get("/api/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    settings = get_settings()
    db_ok = check_database_connection()
    return HealthResponse(
        status="ok" if db_ok else "degraded",
        database="connected" if db_ok else "disconnected",
        app_name=settings.app_name,
        environment=settings.environment,
        timestamp=datetime.now(timezone.utc),
        tavily_configured=bool(settings.tavily_api_key.strip()),
        claude_configured=bool(settings.claude_api_key.strip()),
    )
