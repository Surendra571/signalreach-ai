import logging
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.integrations.claude_client import ClaudeClient
from app.models.outreach_draft import OutreachDraft
from app.models.prospect import Prospect
from app.models.research_run import ResearchRun
from app.models.signal import Signal
from app.models.source import Source
from app.schemas.draft import GeneratedOutreachOutput
from app.services.verification_service import verify_outreach_draft

logger = logging.getLogger(__name__)

OUTREACH_SYSTEM_PROMPT = """You are a senior B2B outreach strategist writing concise, natural, evidence-grounded emails.

Strict rules:
1. Write in natural, professional English. Avoid generic sales fluff ("hope this finds you well", "circle back", "game-changer", "synergy").
2. Do NOT pretend the sender knows the recipient personally.
3. Do NOT mention any event, funding round, hiring plan, revenue figure, or challenge that is NOT explicitly in the provided verified signals.
4. If a signal's published_at date is older than 180 days (or unknown), do NOT describe it as "recent", "just announced", "this week", or "this month".
5. If conflicting signals exist, acknowledge uncertainty or focus only on confirmed facts—never state uncertain claims as confirmed.
6. Keep the complete email body concise (under 150 words).
7. Return ONLY valid JSON matching:
{
  "subject": "...",
  "opening_line": "...",
  "business_relevance": "...",
  "product_value_proposition": "...",
  "call_to_action": "...",
  "body": "...",
  "selected_signal_ids": ["uuid-1"],
  "personalization_explanation": "..."
}
"""


async def generate_verified_outreach_draft(
    db: Session,
    run: ResearchRun,
    prospect: Prospect,
    signal_ids: list[UUID] | None = None,
    reviewer_notes: str | None = None,
    claude_client: ClaudeClient | None = None,
) -> OutreachDraft:
    """Generate a single evidence-grounded outreach draft and run deterministic verification."""
    all_signals = list(
        db.scalars(
            select(Signal)
            .where(Signal.research_run_id == run.id)
            .order_by(Signal.total_score.desc())
        ).all()
    )
    sources = list(db.scalars(select(Source).where(Source.research_run_id == run.id)).all())
    sources_by_id = {s.id: s for s in sources}

    if signal_ids:
        id_set = set(signal_ids)
        candidate_signals = [s for s in all_signals if s.id in id_set]
    else:
        candidate_signals = all_signals[:3]

    # Insufficient evidence guard: never fabricate a personalised draft
    if not candidate_signals:
        missing_info = (
            "No verifiable business signals were extracted from the collected public sources "
            f"for {prospect.company_name}. Consider adding a more specific company website, "
            "newsroom URL, or running research with broader company identifiers."
        )
        draft = OutreachDraft(
            research_run_id=run.id,
            subject=f"Insufficient evidence for {prospect.company_name}",
            opening_line="Unable to generate a personalised opening line due to insufficient public evidence.",
            body=missing_info,
            personalization_explanation=missing_info,
            selected_signal_ids=[],
            verification_status="insufficient_evidence",
            verification_notes={
                "issues": [missing_info],
                "warnings": [],
                "conflicts_detected": [],
                "missing_information": [
                    "Recent company announcements or news",
                    "Verified hiring, technology, or operational signals",
                ],
            },
            review_status="insufficient_evidence",
        )
        db.add(draft)
        db.commit()
        db.refresh(draft)
        return draft

    client = claude_client or ClaudeClient()
    signals_payload = [
        {
            "signal_id": str(sig.id),
            "signal_type": sig.signal_type,
            "description": sig.description,
            "evidence": sig.evidence,
            "business_implication": sig.business_implication,
            "total_score": sig.total_score,
            "source_url": sources_by_id[sig.source_id].url if sig.source_id in sources_by_id else None,
            "publisher": sources_by_id[sig.source_id].publisher if sig.source_id in sources_by_id else None,
            "published_at": (
                sources_by_id[sig.source_id].published_at.isoformat()
                if sig.source_id in sources_by_id and sources_by_id[sig.source_id].published_at
                else None
            ),
        }
        for sig in candidate_signals
    ]

    base_prompt = (
        f"Prospect: {prospect.full_name}, {prospect.job_title} at {prospect.company_name}\n"
        f"Product Name: {run.product_name}\n"
        f"Product Description: {run.product_description}\n"
        f"Value Proposition: {run.value_proposition}\n"
        f"Target Pain Points: {run.target_pain_points}\n"
        f"Reviewer Guidance: {reviewer_notes or 'None'}\n\n"
        f"Verified Signals:\n{signals_payload}\n\n"
        "Generate one strong personalised outreach draft grounded strictly in these signals."
    )

    output = await client.complete_json(
        system_prompt=OUTREACH_SYSTEM_PROMPT,
        user_prompt=base_prompt,
        response_model=GeneratedOutreachOutput,
    )

    verification = verify_outreach_draft(
        research_run_id=run.id,
        subject=output.subject,
        opening_line=output.opening_line,
        body=output.body,
        selected_signal_ids=output.selected_signal_ids,
        run_signals=all_signals,
        sources_by_id=sources_by_id,
    )

    # If verification flagged unsupported claims, attempt one regeneration with explicit feedback
    if verification.verification_status == "flagged":
        logger.info("Draft flagged by verification (%s); regenerating once", verification.issues)
        retry_prompt = (
            f"{base_prompt}\n\n"
            f"PREVIOUS DRAFT FAILED VERIFICATION FOR THESE REASONS:\n{verification.issues}\n"
            "Regenerate the draft removing every unsupported claim and ensuring every selected_signal_id matches the provided signals."
        )
        output = await client.complete_json(
            system_prompt=OUTREACH_SYSTEM_PROMPT,
            user_prompt=retry_prompt,
            response_model=GeneratedOutreachOutput,
        )
        verification = verify_outreach_draft(
            research_run_id=run.id,
            subject=output.subject,
            opening_line=output.opening_line,
            body=output.body,
            selected_signal_ids=output.selected_signal_ids,
            run_signals=all_signals,
            sources_by_id=sources_by_id,
        )

    draft = OutreachDraft(
        research_run_id=run.id,
        subject=output.subject[:500],
        opening_line=output.opening_line,
        body=output.body,
        personalization_explanation=output.personalization_explanation,
        selected_signal_ids=verification.verified_signal_ids or [str(s.id) for s in candidate_signals],
        verification_status=verification.verification_status,
        verification_notes=verification.to_notes_dict(),
        review_status=verification.review_status,
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)
    return draft
