import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from uuid import UUID

from app.models.signal import Signal
from app.models.source import Source

RECENCY_PHRASES = (
    "recently",
    "just announced",
    "this week",
    "this month",
    "yesterday",
    "days ago",
    "just raised",
    "newly",
)

HIGH_RISK_CLAIM_KEYWORDS = (
    "series a",
    "series b",
    "series c",
    "series d",
    "seed round",
    "ipo",
    "acquired",
    "acquisition",
    "revenue",
    "arr",
    "layoff",
    "layoffs",
    "headcount",
    "million",
    "billion",
)

CONFLICT_PAIRS = [
    ({"hiring", "recruiting", "expanding team", "job openings"}, {"layoff", "layoffs", "hiring freeze", "downsizing", "workforce reduction"}),
    ({"expansion", "opening new", "new office", "growing"}, {"closing", "closure", "shutting down", "contraction"}),
    ({"raised", "funding", "investment", "closed round"}, {"withdrawn", "bankruptcy", "insolvency", "failed to raise"}),
]


@dataclass
class VerificationResult:
    verification_status: str  # verified | flagged | conflicting_evidence | insufficient_evidence
    review_status: str  # needs_review | insufficient_evidence
    issues: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    conflicts_detected: list[str] = field(default_factory=list)
    stale_signal_ids: list[str] = field(default_factory=list)
    verified_signal_ids: list[str] = field(default_factory=list)

    def to_notes_dict(self) -> dict:
        return {
            "issues": self.issues,
            "warnings": self.warnings,
            "conflicts_detected": self.conflicts_detected,
            "stale_signal_ids": self.stale_signal_ids,
            "verified_signal_ids": self.verified_signal_ids,
        }


def detect_conflicting_signals(signals: list[Signal], sources_by_id: dict[UUID, Source]) -> list[str]:
    """Detect contradictory claims across collected signals and sources."""
    combined_texts = []
    for sig in signals:
        src = sources_by_id.get(sig.source_id)
        text = f"{sig.description} {sig.evidence} {src.snippet if src else ''}".lower()
        combined_texts.append(text)

    conflicts: list[str] = []
    for positive_terms, negative_terms in CONFLICT_PAIRS:
        has_pos = any(any(term in txt for term in positive_terms) for txt in combined_texts)
        has_neg = any(any(term in txt for term in negative_terms) for txt in combined_texts)
        if has_pos and has_neg:
            conflicts.append(
                f"Conflicting evidence detected between {sorted(positive_terms)[0]} and {sorted(negative_terms)[0]} claims across sources."
            )
    return conflicts


def verify_outreach_draft(
    *,
    research_run_id: UUID,
    subject: str,
    opening_line: str,
    body: str,
    selected_signal_ids: list[str],
    run_signals: list[Signal],
    sources_by_id: dict[UUID, Source],
    reference_time: datetime | None = None,
) -> VerificationResult:
    """Deterministically verify draft claims against collected signals and sources."""
    now = reference_time or datetime.now(timezone.utc)
    issues: list[str] = []
    warnings: list[str] = []
    stale_signal_ids: list[str] = []

    signals_by_id = {str(s.id): s for s in run_signals}
    selected_signals: list[Signal] = []

    for sid in selected_signal_ids:
        sig = signals_by_id.get(str(sid))
        if not sig or sig.research_run_id != research_run_id:
            issues.append(f"Selected signal {sid} does not belong to research run {research_run_id}.")
        elif sig.source_id not in sources_by_id:
            issues.append(f"Selected signal {sid} lacks a valid collected source.")
        else:
            selected_signals.append(sig)

    if not selected_signals:
        return VerificationResult(
            verification_status="insufficient_evidence",
            review_status="insufficient_evidence",
            issues=["No valid verified signals from the current research run support this draft."],
        )

    # Build combined verified evidence corpus
    evidence_corpus_parts: list[str] = []
    for sig in selected_signals:
        src = sources_by_id[sig.source_id]
        evidence_corpus_parts.append(sig.description)
        evidence_corpus_parts.append(sig.evidence)
        evidence_corpus_parts.append(src.title)
        evidence_corpus_parts.append(src.snippet)

        if src.published_at is not None:
            pub = src.published_at if src.published_at.tzinfo else src.published_at.replace(tzinfo=timezone.utc)
            if (now - pub).days > 180:
                stale_signal_ids.append(str(sig.id))

    evidence_corpus = " ".join(evidence_corpus_parts).lower()
    draft_text = f"{subject} {opening_line} {body}".lower()

    # Check 1: Stale events must not be presented as recent
    if stale_signal_ids:
        used_recency = [phrase for phrase in RECENCY_PHRASES if phrase in draft_text]
        if used_recency:
            issues.append(
                f"Draft presents older (>180 days) signal(s) as recent using phrases: {', '.join(used_recency)}."
            )
        else:
            warnings.append(
                "Draft references older (>180 days) evidence; confirm framing does not imply recency."
            )

    # Check 2: High-risk factual claims (funding, revenue, layoffs, acquisition) must appear in evidence
    for kw in HIGH_RISK_CLAIM_KEYWORDS:
        if re.search(rf"\b{re.escape(kw)}\b", draft_text) and not re.search(
            rf"\b{re.escape(kw)}\b", evidence_corpus
        ):
            issues.append(
                f"Draft mentions '{kw}' which is not supported by the selected source evidence."
            )

    # Check 3: Specific monetary amounts or percentages in draft must appear in evidence
    draft_numbers = set(re.findall(r"\$\d+(?:\.\d+)?[mkb]?|\d+%", draft_text))
    for num in draft_numbers:
        if num not in evidence_corpus:
            issues.append(
                f"Draft cites specific figure '{num}' not found in collected source evidence."
            )

    # Check 4: Conflicting evidence across all run signals
    conflicts = detect_conflicting_signals(run_signals, sources_by_id)
    if conflicts:
        warnings.extend(conflicts)

    if issues:
        return VerificationResult(
            verification_status="flagged",
            review_status="needs_review",
            issues=issues,
            warnings=warnings,
            conflicts_detected=conflicts,
            stale_signal_ids=stale_signal_ids,
            verified_signal_ids=[str(s.id) for s in selected_signals],
        )

    if conflicts:
        return VerificationResult(
            verification_status="conflicting_evidence",
            review_status="needs_review",
            issues=[],
            warnings=warnings,
            conflicts_detected=conflicts,
            stale_signal_ids=stale_signal_ids,
            verified_signal_ids=[str(s.id) for s in selected_signals],
        )

    return VerificationResult(
        verification_status="verified",
        review_status="needs_review",
        issues=[],
        warnings=warnings,
        conflicts_detected=[],
        stale_signal_ids=stale_signal_ids,
        verified_signal_ids=[str(s.id) for s in selected_signals],
    )
