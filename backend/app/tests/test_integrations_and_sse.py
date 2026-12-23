import json
from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.integrations.claude_client import ClaudeClient, ClaudeError
from app.integrations.tavily_client import TavilyClient, TavilyError
from app.models import Prospect, ResearchEvent, ResearchRun
from app.schemas.signal import SignalExtractionOutput


@pytest.mark.asyncio
async def test_tavily_client_retries_on_429_and_filters_invalid_urls() -> None:
    client = TavilyClient(api_key="test-key", max_retries=2, retry_base_delay=0.01)

    req = httpx.Request("POST", TavilyClient.BASE_URL)
    resp_429 = httpx.Response(429, request=req, text="rate limited")
    resp_ok = httpx.Response(
        200,
        request=req,
        json={
            "results": [
                {
                    "title": "Valid News",
                    "url": "https://reuters.com/article/1",
                    "content": "Company announced a new enterprise platform.",
                    "published_date": "2026-12-01",
                },
                {
                    "title": "Invalid URL",
                    "url": "ftp://invalid.example.com/file",
                    "content": "Should be filtered out.",
                },
            ]
        },
    )

    mock_post = AsyncMock(side_effect=[resp_429, resp_ok])
    with patch("httpx.AsyncClient.post", new=mock_post):
        results = await client.search("Acme Corp news")

    assert mock_post.call_count == 2
    assert len(results) == 1
    assert results[0].publisher == "reuters.com"
    assert results[0].published_at is not None


@pytest.mark.asyncio
async def test_tavily_client_missing_key_raises() -> None:
    client = TavilyClient(api_key="")
    with pytest.raises(TavilyError, match="TAVILY_API_KEY"):
        await client.search("test")


@pytest.mark.asyncio
async def test_claude_client_retries_on_invalid_json_then_succeeds() -> None:
    client = ClaudeClient(api_key="test-key", max_retries=1, retry_base_delay=0.01)
    req = httpx.Request("POST", ClaudeClient.API_URL)

    bad_resp = httpx.Response(
        200,
        request=req,
        json={"content": [{"type": "text", "text": "not valid json {{{"}]},
    )
    good_resp = httpx.Response(
        200,
        request=req,
        json={"content": [{"type": "text", "text": '{"signals": []}'}]},
    )

    mock_post = AsyncMock(side_effect=[bad_resp, good_resp])
    with patch("httpx.AsyncClient.post", new=mock_post):
        out = await client.complete_json("sys", "user", SignalExtractionOutput)

    assert mock_post.call_count == 2
    assert out.signals == []


@pytest.mark.asyncio
async def test_claude_client_persistent_invalid_json_raises() -> None:
    client = ClaudeClient(api_key="test-key", max_retries=1, retry_base_delay=0.01)
    req = httpx.Request("POST", ClaudeClient.API_URL)
    bad_resp = httpx.Response(
        200,
        request=req,
        json={"content": [{"type": "text", "text": "still not json"}]},
    )

    mock_post = AsyncMock(return_value=bad_resp)
    with patch("httpx.AsyncClient.post", new=mock_post):
        with pytest.raises(ClaudeError, match="Invalid AI structured JSON"):
            await client.complete_json("sys", "user", SignalExtractionOutput)


@pytest.mark.asyncio
@pytest.mark.parametrize("status_code", [400, 401])
async def test_claude_client_fails_fast_on_400_and_401(status_code: int) -> None:
    client = ClaudeClient(api_key="test-key", max_retries=2, retry_base_delay=0.01)
    req = httpx.Request("POST", ClaudeClient.API_URL)
    err_resp = httpx.Response(status_code, request=req, text="auth or billing error")

    mock_post = AsyncMock(return_value=err_resp)
    with patch("httpx.AsyncClient.post", new=mock_post):
        with pytest.raises(ClaudeError, match=f"HTTP {status_code}"):
            await client.complete_json("sys", "user", SignalExtractionOutput)

    assert mock_post.call_count == 1


@pytest.mark.asyncio
async def test_claude_client_retries_429_and_500() -> None:
    client = ClaudeClient(api_key="test-key", max_retries=1, retry_base_delay=0.01)
    req = httpx.Request("POST", ClaudeClient.API_URL)

    resp_429 = httpx.Response(429, request=req, text="rate limit")
    resp_ok = httpx.Response(
        200, request=req, json={"content": [{"type": "text", "text": '{"signals": []}'}]}
    )
    mock_post = AsyncMock(side_effect=[resp_429, resp_ok])
    with patch("httpx.AsyncClient.post", new=mock_post):
        out = await client.complete_json("sys", "user", SignalExtractionOutput)
    assert mock_post.call_count == 2
    assert out.signals == []

    resp_500 = httpx.Response(500, request=req, text="server error")
    mock_post_500 = AsyncMock(return_value=resp_500)
    with patch("httpx.AsyncClient.post", new=mock_post_500):
        with pytest.raises(ClaudeError, match="failed after 2 attempts"):
            await client.complete_json("sys", "user", SignalExtractionOutput)
    assert mock_post_500.call_count == 2


def test_prospect_update_validation_rejects_bad_linkedin(client: TestClient) -> None:
    create = client.post(
        "/api/prospects",
        json={
            "full_name": "Jordan Park",
            "company_name": "Beta Inc",
            "job_title": "CTO",
            "company_website": "beta.example.com",
        },
    )
    assert create.status_code == 201
    pid = create.json()["id"]

    bad_update = client.put(
        f"/api/prospects/{pid}",
        json={"linkedin_url": "https://evil-notlinkedin.com/in/jordan"},
    )
    assert bad_update.status_code == 422


def test_sse_stream_replays_persisted_events_on_reconnect(
    client: TestClient, db_session: Session
) -> None:
    prospect = Prospect(
        full_name="Taylor Reed",
        company_name="CloudScale",
        job_title="VP Ops",
        company_website="https://cloudscale.example.com",
    )
    db_session.add(prospect)
    db_session.flush()

    run = ResearchRun(
        prospect_id=prospect.id,
        status="completed",
        current_stage="final_review_preparation",
        product_name="SignalReach",
        product_description="Desc",
        value_proposition="Val",
        target_pain_points="Pain",
    )
    db_session.add(run)
    db_session.flush()

    ev = ResearchEvent(
        research_run_id=run.id,
        stage="final_review_preparation",
        status="completed",
        message="Research complete.",
        progress=100,
        timestamp=datetime.now(timezone.utc),
    )
    db_session.add(ev)
    db_session.commit()

    # Override app.state.session_factory so SSE generator uses the test DB session
    from sqlalchemy.orm import sessionmaker

    engine = db_session.get_bind()
    TestSessionFactory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    client.app.state.session_factory = TestSessionFactory

    try:
        with client.stream("GET", f"/api/research/{run.id}/events") as response:
            assert response.status_code == 200
            body = "".join(response.iter_text())
            assert "stage_update" in body
            assert "run_complete" in body
            assert "Research complete." in body
    finally:
        if hasattr(client.app.state, "session_factory"):
            delattr(client.app.state, "session_factory")
