import json
from datetime import datetime, timezone

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.research import run_research_pipeline
from app.database import Base
from app.integrations.claude_client import ClaudeClient, ClaudeError
from app.integrations.tavily_client import TavilyClient, TavilyError, TavilySearchResult
from app.models import OutreachDraft, Prospect, ResearchRun, Signal, Source
from app.schemas.draft import GeneratedOutreachOutput
from app.schemas.signal import ExtractedSignalItem, SignalExtractionOutput


class FakeTavilyClient(TavilyClient):
    def __init__(self, results=None, fail=False):
        self._results = results or []
        self._fail = fail

    async def search(self, query: str, max_results: int = 5, search_depth: str = "basic", topic: str = "general"):
        if self._fail:
            raise TavilyError("Simulated Tavily 503 outage")
        return self._results


class FakeClaudeClient(ClaudeClient):
    def __init__(self, signals=None, draft_output=None, fail_on_draft=False):
        self._signals = signals or []
        self._draft_output = draft_output
        self._fail_on_draft = fail_on_draft

    async def complete_json(self, system_prompt, user_prompt, response_model, max_tokens=2000):
        if response_model is SignalExtractionOutput:
            return SignalExtractionOutput(signals=self._signals)
        if response_model is GeneratedOutreachOutput:
            if self._fail_on_draft:
                raise ClaudeError("Simulated Claude rate limit")
            return self._draft_output
        raise ValueError("Unexpected response model")


def _make_session_factory():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def _fk(dbapi_connection, connection_record):
        cur = dbapi_connection.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    Base.metadata.create_all(bind=engine)
    return sessionmaker(autocommit=False, autoflush=False, bind=engine), engine


@pytest.mark.asyncio
async def test_insufficient_evidence_produces_no_fabricated_signals_or_draft() -> None:
    SessionFactory, engine = _make_session_factory()
    db = SessionFactory()
    try:
        prospect = Prospect(
            full_name="Pat Nobody",
            company_name="Stealth Obscure LLC",
            job_title="Founder",
            company_website="https://stealth.example.com",
        )
        db.add(prospect)
        db.flush()
        run = ResearchRun(
            prospect_id=prospect.id,
            status="pending",
            current_stage="prospect_validation",
            product_name="SignalReach",
            product_description="B2B research",
            value_proposition="Better outreach",
            target_pain_points="Manual research",
        )
        db.add(run)
        db.commit()
        run_id = run.id
    finally:
        db.close()

    tavily = FakeTavilyClient(
        results=[
            TavilySearchResult(
                title="Stealth Obscure LLC domain parking",
                url="https://stealth.example.com",
                publisher="stealth.example.com",
                published_at=None,
                snippet="Domain registered placeholder page with no company news.",
            )
        ]
    )
    claude = FakeClaudeClient(signals=[])

    await run_research_pipeline(run_id, session_factory=SessionFactory, tavily_client=tavily, claude_client=claude)

    verify_db = SessionFactory()
    try:
        updated_run = verify_db.get(ResearchRun, run_id)
        assert updated_run.status == "insufficient_evidence"
        sources = list(verify_db.scalars(select(Source).where(Source.research_run_id == run_id)).all())
        assert len(sources) == 1
        signals = list(verify_db.scalars(select(Signal).where(Signal.research_run_id == run_id)).all())
        assert len(signals) == 0
        draft = verify_db.scalar(select(OutreachDraft).where(OutreachDraft.research_run_id == run_id))
        assert draft is not None
        assert draft.verification_status == "insufficient_evidence"
        assert draft.review_status == "insufficient_evidence"
    finally:
        verify_db.close()
        engine.dispose()


@pytest.mark.asyncio
async def test_external_api_failure_preserves_sources_and_allows_idempotent_retry() -> None:
    SessionFactory, engine = _make_session_factory()
    db = SessionFactory()
    try:
        prospect = Prospect(
            full_name="Dana Kim",
            company_name="Acme Robotics",
            job_title="VP Engineering",
            company_website="https://acmerobotics.example.com",
        )
        db.add(prospect)
        db.flush()
        run = ResearchRun(
            prospect_id=prospect.id,
            status="pending",
            current_stage="prospect_validation",
            product_name="SignalReach",
            product_description="B2B research",
            value_proposition="Better outreach",
            target_pain_points="Scaling engineering",
        )
        db.add(run)
        db.commit()
        run_id = run.id
    finally:
        db.close()

    tavily = FakeTavilyClient(
        results=[
            TavilySearchResult(
                title="Acme Robotics expands warehouse automation",
                url="https://techcrunch.com/acme-robotics-automation",
                publisher="techcrunch.com",
                published_at=datetime.now(timezone.utc),
                snippet="Acme Robotics is hiring 20 robotics engineers for its warehouse automation platform.",
            )
        ]
    )
    failing_claude = FakeClaudeClient(
        signals=[
            ExtractedSignalItem(
                signal_type="hiring",
                description="Hiring 20 robotics engineers for warehouse automation.",
                evidence="Acme Robotics is hiring 20 robotics engineers for its warehouse automation platform.",
                source_url="https://techcrunch.com/acme-robotics-automation",
                relevance_score=32,
                specificity_score=13,
            )
        ],
        fail_on_draft=True,
    )

    # First run fails during draft generation
    await run_research_pipeline(
        run_id, session_factory=SessionFactory, tavily_client=tavily, claude_client=failing_claude
    )

    check_db = SessionFactory()
    try:
        failed_run = check_db.get(ResearchRun, run_id)
        assert failed_run.status == "failed"
        assert "Claude rate limit" in (failed_run.error_message or "")
        saved_sources = list(check_db.scalars(select(Source).where(Source.research_run_id == run_id)).all())
        saved_signals = list(check_db.scalars(select(Signal).where(Signal.research_run_id == run_id)).all())
        assert len(saved_sources) == 1
        assert len(saved_signals) == 1
        sig_id = str(saved_signals[0].id)
    finally:
        check_db.close()

    # Retry succeeds without duplicating sources or signals
    working_claude = FakeClaudeClient(
        draft_output=GeneratedOutreachOutput(
            subject="Warehouse automation engineering at Acme Robotics",
            opening_line="I noticed Acme Robotics is hiring 20 robotics engineers for its warehouse automation platform.",
            business_relevance="Scaling a robotics engineering team often increases onboarding and tooling overhead.",
            product_value_proposition="SignalReach helps engineering leaders streamline research workflows.",
            call_to_action="Open to a 15-minute chat next week?",
            body="Hi Dana,\n\nI noticed Acme Robotics is hiring 20 robotics engineers for its warehouse automation platform. Open to a 15-minute chat next week?",
            selected_signal_ids=[sig_id],
            personalization_explanation="Grounded in TechCrunch hiring report.",
        )
    )
    await run_research_pipeline(
        run_id, session_factory=SessionFactory, tavily_client=tavily, claude_client=working_claude
    )

    final_db = SessionFactory()
    try:
        recovered_run = final_db.get(ResearchRun, run_id)
        assert recovered_run.status == "completed"
        assert len(list(final_db.scalars(select(Source).where(Source.research_run_id == run_id)).all())) == 1
        assert len(list(final_db.scalars(select(Signal).where(Signal.research_run_id == run_id)).all())) == 1
        draft = final_db.scalar(select(OutreachDraft).where(OutreachDraft.research_run_id == run_id))
        assert draft is not None
        assert draft.verification_status == "verified"
        assert draft.review_status == "needs_review"
    finally:
        final_db.close()
        engine.dispose()


def test_draft_edit_and_idempotent_approval_flow(client: TestClient, db_session: Session) -> None:
    prospect = Prospect(
        full_name="Morgan Blake",
        company_name="Vanguard Ops",
        job_title="COO",
        company_website="https://vanguardops.example.com",
    )
    db_session.add(prospect)
    db_session.flush()
    run = ResearchRun(
        prospect_id=prospect.id,
        status="completed",
        current_stage="final_review_preparation",
        product_name="SignalReach",
        product_description="B2B research",
        value_proposition="Better outreach",
        target_pain_points="Manual research",
    )
    db_session.add(run)
    db_session.flush()
    draft = OutreachDraft(
        research_run_id=run.id,
        subject="Initial subject",
        opening_line="Initial opening line.",
        body="Initial email body.",
        selected_signal_ids=[],
        verification_status="verified",
        verification_notes={"issues": []},
        review_status="needs_review",
    )
    db_session.add(draft)
    db_session.commit()

    # Edit draft
    edit_resp = client.put(
        f"/api/drafts/{draft.id}",
        json={"subject": "Edited subject", "reviewer": "alice@example.com"},
    )
    assert edit_resp.status_code == 200
    assert edit_resp.json()["subject"] == "Edited subject"

    # First approval
    app1 = client.post(f"/api/drafts/{draft.id}/approve", json={"reviewer": "alice@example.com"})
    assert app1.status_code == 200
    assert app1.json()["review_status"] == "approved"

    # Repeated approval is idempotent and does not duplicate approval audit actions
    app2 = client.post(f"/api/drafts/{draft.id}/approve", json={"reviewer": "alice@example.com"})
    assert app2.status_code == 200
    assert app2.json()["review_status"] == "approved"
    actions = app2.json()["review_actions"]
    assert len([a for a in actions if a["action"] == "approved"]) == 1
