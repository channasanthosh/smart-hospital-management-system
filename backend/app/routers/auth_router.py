from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..auth import create_access_token, get_current_user, hash_password, verify_password
from ..database import get_db
from ..models import Department, DoctorProfile, User
from ..schemas import LoginRequest, RegisterPatientRequest
from ..services.audit import log_audit

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _serialize_user(user: User, db: Session) -> dict:
    data = {
        "id": user.id,
        "role": user.role,
        "name": user.name,
        "email": user.email,
        "phone": user.phone,
        "age": user.age,
        "gender": user.gender,
        "medical_history": json.loads(user.medical_history_json or "[]"),
        "consent_ai_processing": user.consent_ai_processing,
        "consent_share_with_clinician": user.consent_share_with_clinician,
        "consent_location_emergency": user.consent_location_emergency,
    }
    if user.role == "doctor":
        prof = db.query(DoctorProfile).filter(DoctorProfile.user_id == user.id).first()
        if prof:
            dept = db.query(Department).filter(Department.id == prof.dept_id).first()
            data["doctor_profile"] = {
                "id": prof.id,
                "dept_id": prof.dept_id,
                "department_name": dept.name if dept else "General Medicine",
                "speciality": prof.speciality,
                "room": prof.room,
                "rating": prof.rating,
                "timing": prof.timing,
                "availability_status": prof.availability_status,
            }
    return data


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.strip().lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if payload.role and user.role != payload.role:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"Account is not a {payload.role} account")
    token = create_access_token(user)
    log_audit(db, user.id, user.role, "login", "user", user.id, f"{user.role} signed in")
    db.commit()
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user, db)}


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_patient(payload: RegisterPatientRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists")
    new_user = User(
        id=f"pat-{uuid.uuid4().hex[:8]}",
        role="patient",
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        phone=payload.phone.strip(),
        age=payload.age,
        gender=payload.gender,
        medical_history_json=json.dumps(["No history declared yet."]),
        consent_ai_processing=True,
        consent_share_with_clinician=True,
        consent_location_emergency=False,
    )
    db.add(new_user)
    log_audit(db, new_user.id, "patient", "register", "user", new_user.id, f"Registered patient {email}")
    db.commit()
    token = create_access_token(new_user)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(new_user, db)}


@router.get("/me")
def get_me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"user": _serialize_user(user, db)}
