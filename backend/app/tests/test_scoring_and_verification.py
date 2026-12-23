from datetime import datetime, timedelta, timezone
from uuid import uuid4

from app.models import Signal, Source
from app.services.scoring_service import (
    compute_credibility_score,
    compute_freshness_score,
    score_signal,
)
from app.services.verification_service import verify_outreach_draft


def test_freshness_scoring_tiers_and_unknown_date() -> None:
    now = datetime(2026, 12, 22, tzinfo=timezone.utc)

    recent_score, _ = compute_freshness_score(now - timedelta(days=10), now)
    assert recent_score == 25

    mod_high, _ = compute_freshness_score(now - timedelta(days=60), now)
    assert mod_high == 20

    mod, _ = compute_freshness_score(now - timedelta(days=120), now)
    assert mod == 14

    low, _ = compute_freshness_score(now - timedelta(days=250), now)
    assert low == 8

    very_low, _ = compute_freshness_score(now - timedelta(days=500), now)
    assert very_low == 3

    unknown, _ = compute_freshness_score(None, now)
    assert unknown < recent_score
    assert unknown == 10


def test_credibility_scoring_categories() -> None:
    tier1, _ = compute_credibility_score("reuters.com", "https://acme.com")
    assert tier1 == 20

    official, _ = compute_credibility_score("blog.acme.com", "https://acme.com")
    assert official == 18

    tier2, _ = compute_credibility_score("greenhouse.io", "https://acme.com")
    assert tier2 == 14

    general, _ = compute_credibility_score("randomnews.example.org", "https://acme.com")
    assert general == 10


def test_total_score_equals_sum_of_components() -> None:
    now = datetime(2026, 12, 22, tzinfo=timezone.utc)
    result = score_signal(
        raw_relevance=36,
        raw_specificity=14,
        description="Hiring 15 operations analysts to reduce manual reconciliation",
        evidence="Acme posted 15 operations analyst roles to streamline reconciliation workflows.",
        published_at=now - timedelta(days=15),
        publisher="greenhouse.io",
        company_website="https://acme.com",
        product_name="SignalOps",
        value_proposition="Automate reconciliation",
        target_pain_points="manual reconciliation operations",
        reference_time=now,
    )
    expected_sum = (
        result["relevance_score"]
        + result["freshness_score"]
        + result["credibility_score"]
        + result["specificity_score"]
    )
    assert result["total_score"] == expected_sum
    assert 0 <= result["relevance_score"] <= 40
    assert 0 <= result["freshness_score"] <= 25
    assert 0 <= result["credibility_score"] <= 20
    assert 0 <= result["specificity_score"] <= 15


def test_verification_flags_stale_event_described_as_recent() -> None:
    now = datetime(2026, 12, 22, tzinfo=timezone.utc)
    run_id = uuid4()
    src_id = uuid4()
    sig_id = uuid4()

    src = Source(
        id=src_id,
        research_run_id=run_id,
        title="Acme launched warehouse in 2024",
        url="https://news.example.com/old",
        publisher="news.example.com",
        published_at=now - timedelta(days=400),
        retrieved_at=now,
        snippet="Acme opened a new distribution warehouse in Dallas.",
        content_hash="hash1",
    )
    sig = Signal(
        id=sig_id,
        research_run_id=run_id,
        source_id=src_id,
        signal_type="expansion",
        description="Opened a Dallas warehouse",
        relevance_score=25,
        freshness_score=3,
        credibility_score=10,
        specificity_score=10,
        total_score=48,
        score_explanation={},
        evidence="Acme opened a new distribution warehouse in Dallas.",
    )

    res = verify_outreach_draft(
        research_run_id=run_id,
        subject="Your recent Dallas warehouse",
        opening_line="I saw Acme just announced a new Dallas warehouse this month.",
        body="Since you recently opened the Dallas warehouse, let's connect.",
        selected_signal_ids=[str(sig_id)],
        run_signals=[sig],
        sources_by_id={src_id: src},
        reference_time=now,
    )
    assert res.verification_status == "flagged"
    assert any("older (>180 days)" in issue for issue in res.issues)


def test_verification_detects_conflicting_evidence() -> None:
    now = datetime(2026, 12, 22, tzinfo=timezone.utc)
    run_id = uuid4()
    src1_id, src2_id = uuid4(), uuid4()
    sig1_id, sig2_id = uuid4(), uuid4()

    src1 = Source(
        id=src1_id,
        research_run_id=run_id,
        title="Acme hiring engineers",
        url="https://acme.com/careers",
        publisher="acme.com",
        published_at=now - timedelta(days=10),
        retrieved_at=now,
        snippet="Acme is hiring 30 engineers across platform teams.",
        content_hash="h1",
    )
    src2 = Source(
        id=src2_id,
        research_run_id=run_id,
        title="Acme announces hiring freeze",
        url="https://news.example.com/freeze",
        publisher="news.example.com",
        published_at=now - timedelta(days=5),
        retrieved_at=now,
        snippet="Acme instituted a hiring freeze and workforce reduction.",
        content_hash="h2",
    )
    sig1 = Signal(
        id=sig1_id,
        research_run_id=run_id,
        source_id=src1_id,
        signal_type="hiring",
        description="Hiring 30 engineers",
        relevance_score=30,
        freshness_score=25,
        credibility_score=18,
        specificity_score=12,
        total_score=85,
        score_explanation={},
        evidence="Acme is hiring 30 engineers across platform teams.",
    )
    sig2 = Signal(
        id=sig2_id,
        research_run_id=run_id,
        source_id=src2_id,
        signal_type="operational_challenges",
        description="Instituted a hiring freeze",
        relevance_score=30,
        freshness_score=25,
        credibility_score=10,
        specificity_score=12,
        total_score=77,
        score_explanation={},
        evidence="Acme instituted a hiring freeze and workforce reduction.",
    )

    res = verify_outreach_draft(
        research_run_id=run_id,
        subject="Platform engineering efficiency",
        opening_line="Noticed reports on engineering hiring at Acme.",
        body="Happy to share how teams maintain velocity.",
        selected_signal_ids=[str(sig1_id)],
        run_signals=[sig1, sig2],
        sources_by_id={src1_id: src1, src2_id: src2},
        reference_time=now,
    )
    assert res.verification_status == "conflicting_evidence"
    assert res.review_status == "needs_review"
    assert len(res.conflicts_detected) >= 1
