from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Department, DoctorProfile, HospitalKnowledgeDoc, HospitalSetting, Service, User

router = APIRouter(prefix="/api/public", tags=["public"])


@router.get("/overview")
def get_public_overview(db: Session = Depends(get_db)):
    setting = db.query(HospitalSetting).filter(HospitalSetting.id == "default").first()
    depts = db.query(Department).all()
    services = db.query(Service).all()
    docs = (
        db.query(DoctorProfile, User, Department)
        .join(User, DoctorProfile.user_id == User.id)
        .join(Department, DoctorProfile.dept_id == Department.id)
        .all()
    )
    return {
        "hospital": {
            "name": "SmartCare AI Hospital",
            "emergency_phone": setting.emergency_phone if setting else "+1-800-555-0199",
            "emergency_email": setting.emergency_email if setting else "emergency@smarthospital.com",
            "address": setting.address if setting else "102 Medical Parkway, Suite A, Metro City",
            "registration_fee": setting.registration_fee if setting else "$50.00",
        },
        "departments": [
            {"id": d.id, "name": d.name, "description": d.description, "issue": d.issue, "icon": d.icon}
            for d in depts
        ],
        "services": [
            {"id": s.id, "name": s.name, "description": s.description, "cost": s.cost, "department_name": s.department_name}
            for s in services
        ],
        "doctors": [
            {
                "id": p.id,
                "name": u.name,
                "email": u.email,
                "dept_id": p.dept_id,
                "department_name": dept.name,
                "speciality": p.speciality,
                "room": p.room,
                "rating": p.rating,
                "timing": p.timing,
                "availability_status": p.availability_status,
            }
            for p, u, dept in docs
        ],
        "knowledge_docs": [
            {"id": k.id, "title": k.title, "category": k.category, "content": k.content}
            for k in db.query(HospitalKnowledgeDoc).all()
        ],
    }


@router.get("/suggest")
def suggest_by_issue(issue: str = Query(""), db: Session = Depends(get_db)):
    depts = db.query(Department).all()
    clean = issue.lower().strip()
    matched = next((d for d in depts if clean and (clean in d.issue.lower() or d.issue.lower() in clean or clean in d.name.lower())), None)
    if not matched:
        matched = next((d for d in depts if d.name == "General Medicine"), depts[0] if depts else None)
    if not matched:
        return {"department": None, "doctors": []}
    docs = (
        db.query(DoctorProfile, User)
        .join(User, DoctorProfile.user_id == User.id)
        .filter(DoctorProfile.dept_id == matched.id)
        .all()
    )
    return {
        "department": {"id": matched.id, "name": matched.name, "issue": matched.issue, "description": matched.description},
        "doctors": [
            {
                "id": p.id,
                "name": u.name,
                "speciality": p.speciality,
                "room": p.room,
                "timing": p.timing,
                "rating": p.rating,
                "availability_status": p.availability_status,
            }
            for p, u in docs
        ],
    }
