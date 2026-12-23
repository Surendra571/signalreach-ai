from datetime import datetime, timezone
from urllib.parse import urlparse

from app.config import get_settings


def compute_freshness_score(published_at: datetime | None, reference_time: datetime | None = None) -> tuple[int, str]:
    """
    Deterministic freshness scoring (max 25):
    - Within 30 days: 25
    - 31-90 days: 20
    - 91-180 days: 14
    - 181-365 days: 8
    - Older than 365 days: 3
    - Unknown publication date: 10 (never receives highest freshness score)
    """
    if published_at is None:
        return 10, "Publication date unknown; assigned conservative baseline (10/25)."

    now = reference_time or datetime.now(timezone.utc)
    pub = published_at if published_at.tzinfo is not None else published_at.replace(tzinfo=timezone.utc)
    age_days = max(0, (now - pub).days)

    if age_days <= 30:
        return 25, f"Published {age_days} days ago (within 30 days: 25/25)."
    if age_days <= 90:
        return 20, f"Published {age_days} days ago (31-90 days: 20/25)."
    if age_days <= 180:
        return 14, f"Published {age_days} days ago (91-180 days: 14/25)."
    if age_days <= 365:
        return 8, f"Published {age_days} days ago (181-365 days: 8/25)."
    return 3, f"Published {age_days} days ago (older than 365 days: 3/25)."


def compute_credibility_score(
    publisher: str,
    company_website: str,
) -> tuple[int, str]:
    """
    Deterministic source credibility scoring (max 20) using transparent source categories.
    """
    settings = get_settings()
    pub_host = publisher.lower().strip()
    if pub_host.startswith("www."):
        pub_host = pub_host[4:]

    company_host = urlparse(company_website).netloc.lower()
    if company_host.startswith("www."):
        company_host = company_host[4:]

    if any(pub_host == d or pub_host.endswith(f".{d}") for d in settings.credibility_tier1_domains):
        return 20, f"Tier 1 authoritative press/filing domain ({pub_host}: 20/20)."

    if company_host and (pub_host == company_host or pub_host.endswith(f".{company_host}")):
        return 18, f"Official company domain ({pub_host}: 18/20)."

    if any(pub_host == d or pub_host.endswith(f".{d}") for d in settings.credibility_tier2_domains):
        return 14, f"Tier 2 industry/recruitment/platform source ({pub_host}: 14/20)."

    return 10, f"General public web source ({pub_host}: 10/20)."


def compute_relevance_score(
    raw_ai_relevance: int,
    description: str,
    evidence: str,
    product_name: str,
    value_proposition: str,
    target_pain_points: str,
) -> tuple[int, str]:
    """
    Deterministic bounded relevance score (max 40).
    Combines bounded AI relevance assessment with keyword overlap against product pain points.
    """
    bounded_ai = max(0, min(30, int(raw_ai_relevance * 0.75)))
    context_tokens = {
        tok.strip(".,;:!?()[]{}\"'").lower()
        for tok in f"{product_name} {value_proposition} {target_pain_points}".split()
        if len(tok.strip(".,;:!?()[]{}\"'")) >= 4
    }
    signal_text = f"{description} {evidence}".lower()
    matches = [tok for tok in context_tokens if tok in signal_text]
    overlap_bonus = min(10, len(matches) * 2)
    score = min(40, bounded_ai + overlap_bonus)
    return (
        score,
        f"Product relevance {score}/40 (base={bounded_ai}, pain-point keyword matches={len(matches)}).",
    )


def compute_specificity_score(raw_ai_specificity: int, evidence: str) -> tuple[int, str]:
    """
    Deterministic specificity score (max 15) checking concrete facts (numbers, dates, roles, products).
    """
    bounded_ai = max(0, min(10, int(raw_ai_specificity * 0.67)))
    has_digits = any(ch.isdigit() for ch in evidence)
    length_bonus = 3 if len(evidence.split()) >= 12 else 1
    digit_bonus = 2 if has_digits else 0
    score = min(15, bounded_ai + length_bonus + digit_bonus)
    return (
        score,
        f"Specificity {score}/15 (concrete metrics/numbers={'yes' if has_digits else 'no'}, evidence_words={len(evidence.split())}).",
    )


def score_signal(
    *,
    raw_relevance: int,
    raw_specificity: int,
    description: str,
    evidence: str,
    published_at: datetime | None,
    publisher: str,
    company_website: str,
    product_name: str,
    value_proposition: str,
    target_pain_points: str,
    reference_time: datetime | None = None,
) -> dict:
    relevance, rel_reason = compute_relevance_score(
        raw_relevance, description, evidence, product_name, value_proposition, target_pain_points
    )
    freshness, fresh_reason = compute_freshness_score(published_at, reference_time)
    credibility, cred_reason = compute_credibility_score(publisher, company_website)
    specificity, spec_reason = compute_specificity_score(raw_specificity, evidence)

    total = relevance + freshness + credibility + specificity

    return {
        "relevance_score": relevance,
        "freshness_score": freshness,
        "credibility_score": credibility,
        "specificity_score": specificity,
        "total_score": total,
        "score_explanation": {
            "relevance": {"score": relevance, "max": 40, "reason": rel_reason},
            "freshness": {"score": freshness, "max": 25, "reason": fresh_reason},
            "credibility": {"score": credibility, "max": 20, "reason": cred_reason},
            "specificity": {"score": specificity, "max": 15, "reason": spec_reason},
            "total": {"score": total, "max": 100},
        },
    }
