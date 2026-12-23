from datetime import datetime, timezone
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.integrations.tavily_client import TavilySearchResult
from app.models import Prospect, ResearchRun
from app.services.research_service import save_deduplicated_sources


def test_prospect_crud_lifecycle(client: TestClient) -> None:
    create_resp = client.post(
        "/api/prospects",
        json={
            "full_name": "Alex Rivera",
            "company_name": "Northstar Logistics",
            "job_title": "VP Operations",
            "company_website": "northstar.example.com",
            "linkedin_url": "https://www.linkedin.com/in/alex-rivera",
        },
    )
    assert create_resp.status_code == 201
    prospect = create_resp.json()
    assert prospect["company_website"] == "https://northstar.example.com"
    pid = prospect["id"]

    list_resp = client.get("/api/prospects?search=Northstar")
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 1

    get_resp = client.get(f"/api/prospects/{pid}")
    assert get_resp.status_code == 200
    assert get_resp.json()["full_name"] == "Alex Rivera"

    upd_resp = client.put(f"/api/prospects/{pid}", json={"job_title": "COO"})
    assert upd_resp.status_code == 200
    assert upd_resp.json()["job_title"] == "COO"

    del_resp = client.delete(f"/api/prospects/{pid}")
    assert del_resp.status_code == 204
    assert client.get(f"/api/prospects/{pid}").status_code == 404


def test_missing_prospect_details_validation(client: TestClient) -> None:
    resp = client.post(
        "/api/prospects",
        json={
            "full_name": "   ",
            "company_name": "Acme",
            "job_title": "CTO",
            "company_website": "acme.com",
        },
    )
    assert resp.status_code == 422

    bad_linkedin = client.post(
        "/api/prospects",
        json={
            "full_name": "Jane",
            "company_name": "Acme",
            "job_title": "CTO",
            "company_website": "acme.com",
            "linkedin_url": "https://notlinkedin.com/in/jane",
        },
    )
    assert bad_linkedin.status_code == 422


def test_source_deduplication_by_url_and_content_hash(db_session: Session) -> None:
    prospect = Prospect(
        full_name="Sam Lee",
        company_name="Acme Corp",
        job_title="Head of IT",
        company_website="https://acme.example.com",
    )
    db_session.add(prospect)
    db_session.flush()

    run = ResearchRun(
        prospect_id=prospect.id,
        status="running",
        current_stage="source_collection",
        product_name="SignalReach",
        product_description="Desc",
        value_proposition="Val",
        target_pain_points="Pain",
    )
    db_session.add(run)
    db_session.commit()

    results = [
        TavilySearchResult(
            title="Acme raises Series B",
            url="https://techcrunch.com/acme-series-b/",
            publisher="techcrunch.com",
            published_at=datetime.now(timezone.utc),
            snippet="Acme Corp raised $25M Series B to automate logistics.",
        ),
        # Duplicate URL (without trailing slash)
        TavilySearchResult(
            title="Acme raises Series B",
            url="https://techcrunch.com/acme-series-b",
            publisher="techcrunch.com",
            published_at=datetime.now(timezone.utc),
            snippet="Acme Corp raised $25M Series B to automate logistics.",
        ),
        # Different URL, identical content
        TavilySearchResult(
            title="Acme raises Series B",
            url="https://mirror.example.com/acme-series-b",
            publisher="mirror.example.com",
            published_at=datetime.now(timezone.utc),
            snippet="Acme Corp raised $25M Series B to automate logistics.",
        ),
    ]

    saved = save_deduplicated_sources(db_session, run.id, results)
    assert len(saved) == 1
