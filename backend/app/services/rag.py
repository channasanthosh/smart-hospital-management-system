from __future__ import annotations

import re
from typing import Any
from sqlalchemy.orm import Session

from ..models import Department, DoctorProfile, HospitalKnowledgeDoc, HospitalSetting, Service, User


def _tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", text.lower()))


def retrieve_hospital_knowledge(db: Session, query: str, top_k: int = 4) -> list[dict[str, Any]]:
    """Retrieve verified hospital documents, departments, services, and contacts matching a query."""
    q_tokens = _tokenize(query)
    candidates: list[dict[str, Any]] = []

    for doc in db.query(HospitalKnowledgeDoc).all():
        candidates.append(
            {
                "id": doc.id,
                "title": doc.title,
                "category": doc.category,
                "content": doc.content,
            }
        )

    setting = db.query(HospitalSetting).filter(HospitalSetting.id == "default").first()
    if setting:
        candidates.append(
            {
                "id": "setting-contact",
                "title": "Verified Hospital Emergency & Contact Info",
                "category": "contact",
                "content": (
                    f"Emergency Phone: {setting.emergency_phone}. "
                    f"Emergency Email: {setting.emergency_email}. "
                    f"Address: {setting.address}. Registration Fee: {setting.registration_fee}."
                ),
            }
        )

    for dept in db.query(Department).all():
        candidates.append(
            {
                "id": dept.id,
                "title": f"Department: {dept.name}",
                "category": "department",
                "content": f"{dept.name} handles {dept.issue}. {dept.description}",
            }
        )

    for srv in db.query(Service).all():
        candidates.append(
            {
                "id": srv.id,
                "title": f"Service: {srv.name}",
                "category": "service",
                "content": f"{srv.name} ({srv.department_name}): {srv.description} Estimated cost: {srv.cost}.",
            }
        )

    doc_rows = (
        db.query(DoctorProfile, User, Department)
        .join(User, DoctorProfile.user_id == User.id)
        .join(Department, DoctorProfile.dept_id == Department.id)
        .all()
    )
    for prof, user, dept in doc_rows:
        candidates.append(
            {
                "id": prof.id,
                "title": f"{user.name} — {dept.name}",
                "category": "doctor",
                "content": (
                    f"{user.name} ({prof.speciality}) in {dept.name}, Room {prof.room}, "
                    f"Timings: {prof.timing}, Status: {prof.availability_status}, Rating: {prof.rating}/5."
                ),
            }
        )

    scored: list[tuple[float, dict[str, Any]]] = []
    for item in candidates:
        doc_tokens = _tokenize(f"{item['title']} {item['category']} {item['content']}")
        if not q_tokens:
            score = 0.0
        else:
            overlap = len(q_tokens & doc_tokens)
            # boost exact substring hits
            lower_q = query.lower()
            boost = 2.0 if lower_q in item["title"].lower() or lower_q in item["content"].lower() else 0.0
            score = overlap / max(len(q_tokens), 1) + boost
        if score > 0:
            scored.append((score, item))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [item for _, item in scored[:top_k]]
