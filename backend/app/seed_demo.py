"""
Idempotent demo prospect seeder for SignalReach AI.
Clearly marks preloaded demonstration prospects with is_demo=True.
Run from backend/:
    python -m app.seed_demo
"""
from sqlalchemy import select

from app.database import SessionLocal
from app.models.prospect import Prospect

DEMO_PROSPECTS = [
    {
        "full_name": "Eric Glyman",
        "company_name": "Ramp",
        "job_title": "CEO & Co-Founder",
        "company_website": "https://ramp.com",
        "linkedin_url": None,
        "is_demo": True,
    },
    {
        "full_name": "Henrique Dubugras",
        "company_name": "Brex",
        "job_title": "Co-Founder",
        "company_website": "https://www.brex.com",
        "linkedin_url": None,
        "is_demo": True,
    },
    {
        "full_name": "Alex Vance",
        "company_name": "Northridge Micro Precision Works",
        "job_title": "Operations Director",
        "company_website": "https://northridgemicro.example.com",
        "linkedin_url": None,
        "is_demo": True,
    },
]


def seed_demo_prospects() -> int:
    db = SessionLocal()
    created = 0
    try:
        for item in DEMO_PROSPECTS:
            existing = db.scalar(
                select(Prospect).where(
                    Prospect.full_name == item["full_name"],
                    Prospect.company_name == item["company_name"],
                )
            )
            if existing:
                continue
            db.add(Prospect(**item))
            created += 1
        db.commit()
    finally:
        db.close()
    return created


if __name__ == "__main__":
    count = seed_demo_prospects()
    print(f"Seeded {count} demo prospect(s).")
