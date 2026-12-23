from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import OutreachDraft, Prospect, ResearchRun, ReviewAction, Signal, Source


def test_health_endpoint(client: TestClient) -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["app_name"] == "SignalReach AI"
    assert "database" in data
    assert "timestamp" in data


def test_database_entities_and_relationships(db_session: Session) -> None:
    prospect = Prospect(
        full_name="Jane Doe",
        company_name="Acme Corp",
        job_title="VP of Operations",
        company_website="https://acme.example.com",
    )
    db_session.add(prospect)
    db_session.flush()

    run = ResearchRun(
        prospect_id=prospect.id,
        status="completed",
        current_stage="completed",
        product_name="SignalReach",
        product_description="B2B intelligence",
        value_proposition="Faster outbound",
        target_pain_points="Manual research",
    )
    db_session.add(run)
    db_session.flush()

    source = Source(
        research_run_id=run.id,
        title="Acme expands operations",
        url="https://news.example.com/acme-expands",
        publisher="news.example.com",
        snippet="Acme Corp announced a new operations hub.",
        content_hash="abc123",
    )
    db_session.add(source)
    db_session.flush()

    signal = Signal(
        research_run_id=run.id,
        source_id=source.id,
        signal_type="expansion",
        description="Opening a new operations hub.",
        relevance_score=30,
        freshness_score=20,
        credibility_score=15,
        specificity_score=12,
        total_score=77,
        score_explanation={"relevance": 30, "freshness": 20, "credibility": 15, "specificity": 12},
        evidence="Acme Corp announced a new operations hub.",
    )
    db_session.add(signal)
    db_session.flush()

    draft = OutreachDraft(
        research_run_id=run.id,
        subject="Scaling operations at Acme Corp",
        opening_line="Noticed Acme Corp's new operations hub announcement.",
        body="Full email body.",
        selected_signal_ids=[str(signal.id)],
        verification_status="verified",
        verification_notes={"issues": []},
        review_status="needs_review",
    )
    db_session.add(draft)
    db_session.flush()

    action = ReviewAction(
        draft_id=draft.id,
        action="approved",
        reviewer="alice@example.com",
    )
    db_session.add(action)
    db_session.commit()

    assert len(prospect.research_runs) == 1
    assert len(run.sources) == 1
    assert len(run.signals) == 1
    assert len(run.outreach_drafts) == 1
    assert len(draft.review_actions) == 1
