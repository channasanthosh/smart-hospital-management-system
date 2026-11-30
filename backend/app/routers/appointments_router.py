from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..auth import get_current_user, get_optional_user
from ..database import get_db
from ..models import Appointment, Department, DoctorProfile, User
from ..schemas import AppointmentCreateRequest, AppointmentStatusUpdate
from ..services.analytics import compute_queue_estimates
from ..services.audit import create_notification, log_audit
from ..services.realtime import ws_manager

router = APIRouter(prefix="/api/appointments", tags=["appointments"])


def _serialize_apt(a: Appointment) -> dict:
    return {
        "id": a.id,
        "patient_id": a.patient_id,
        "patient_name": a.patient_name,
        "age": a.age,
        "gender": a.gender,
        "phone": a.phone,
        "health_issue": a.health_issue,
        "department_id": a.department_id,
        "department_name": a.department_name,
        "doctor_id": a.doctor_id,
        "doctor_name": a.doctor_name,
        "date": a.date,
        "time": a.time,
        "status": a.status,
        "token_number": a.token_number,
        "queue_status": a.queue_status,
        "estimated_wait_mins": a.estimated_wait_mins,
        "diagnosis": a.diagnosis,
        "prescription": a.prescription,
        "doctor_approved_note": a.doctor_approved_note,
        "booked_via": a.booked_via,
        "created_at": a.created_at.isoformat() if a.created_at else None,
    }


@router.get("")
def list_appointments(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "admin":
        apts = db.query(Appointment).order_by(Appointment.created_at.desc()).all()
    elif user.role == "doctor":
        prof = db.query(DoctorProfile).filter(DoctorProfile.user_id == user.id).first()
        if not prof:
            return {"appointments": []}
        apts = db.query(Appointment).filter(Appointment.doctor_id == prof.id).order_by(Appointment.created_at.desc()).all()
    else:
        apts = db.query(Appointment).filter(Appointment.patient_id == user.id).order_by(Appointment.created_at.desc()).all()
    return {"appointments": [_serialize_apt(a) for a in apts]}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_appointment(
    payload: AppointmentCreateRequest,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    dept = db.query(Department).filter(Department.id == payload.department_id).first()
    doc_row = (
        db.query(DoctorProfile, User)
        .join(User, DoctorProfile.user_id == User.id)
        .filter(DoctorProfile.id == payload.doctor_id)
        .first()
    )
    if not dept or not doc_row:
        raise HTTPException(status_code=404, detail="Department or Doctor not found")
    prof, doc_user = doc_row

    patient_id = user.id if user and user.role == "patient" else f"guest-{uuid.uuid4().hex[:6]}"
    token_num = 100 + db.query(Appointment).count() + 1

    apt = Appointment(
        id=f"apt-{uuid.uuid4().hex[:6]}",
        patient_id=patient_id,
        patient_name=payload.patient_name.strip(),
        age=payload.age,
        gender=payload.gender,
        phone=payload.phone.strip(),
        health_issue=payload.health_issue.strip(),
        department_id=dept.id,
        department_name=dept.name,
        doctor_id=prof.id,
        doctor_name=doc_user.name,
        date=payload.date,
        time=payload.time,
        status="Pending" if not user else "Approved",
        token_number=token_num,
        queue_status="Waiting",
        estimated_wait_mins=15,
        booked_via=payload.booked_via,
    )
    db.add(apt)
    create_notification(
        db,
        title=f"New Appointment ({apt.id})",
        message=f"{apt.patient_name} booked {apt.department_name} with {apt.doctor_name} on {apt.date} @ {apt.time}.",
        role_target="admin",
        category="appointment",
    )
    if user and user.role == "patient":
        create_notification(
            db,
            title=f"Booking Registered ({apt.id})",
            message=f"Token #{token_num} reserved with {apt.doctor_name} on {apt.date} @ {apt.time}.",
            role_target="patient",
            user_id=user.id,
            category="appointment",
        )
    log_audit(db, patient_id, user.role if user else "guest", "create_appointment", "appointment", apt.id)
    db.commit()

    queue_info = compute_queue_estimates(db)
    await ws_manager.broadcast("queue_updated", queue_info)
    return {"appointment": _serialize_apt(apt)}


@router.patch("/{apt_id}")
async def update_appointment(
    apt_id: str,
    payload: AppointmentStatusUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    apt = db.query(Appointment).filter(Appointment.id == apt_id).first()
    if not apt:
        raise HTTPException(status_code=404, detail="Appointment not found")

    if user.role == "patient":
        if apt.patient_id != user.id:
            raise HTTPException(status_code=403, detail="Cannot modify another patient's appointment")
        if payload.status and payload.status != "Cancelled":
            raise HTTPException(status_code=403, detail="Patients can only cancel or reschedule their appointments")
        if payload.status == "Cancelled":
            apt.status = "Cancelled"
            apt.queue_status = "Cancelled"
        if payload.date:
            apt.date = payload.date
        if payload.time:
            apt.time = payload.time
    elif user.role == "doctor":
        prof = db.query(DoctorProfile).filter(DoctorProfile.user_id == user.id).first()
        if not prof or apt.doctor_id != prof.id:
            raise HTTPException(status_code=403, detail="Not assigned to this appointment")
        if payload.diagnosis is not None:
            apt.diagnosis = payload.diagnosis
        if payload.prescription is not None:
            apt.prescription = payload.prescription
        if payload.status:
            apt.status = payload.status
            if payload.status == "Completed":
                apt.queue_status = "Done"
        if payload.queue_status:
            apt.queue_status = payload.queue_status
            if payload.queue_status == "Done":
                apt.status = "Completed"
    elif user.role == "admin":
        if payload.status:
            apt.status = payload.status
            if payload.status in {"Cancelled", "Rejected"}:
                apt.queue_status = "Cancelled"
        if payload.queue_status:
            apt.queue_status = payload.queue_status
        if payload.date:
            apt.date = payload.date
        if payload.time:
            apt.time = payload.time

    create_notification(
        db,
        title=f"Appointment Updated ({apt.id})",
        message=f"Status: {apt.status} | Queue: {apt.queue_status} ({apt.date} @ {apt.time})",
        role_target="patient",
        user_id=apt.patient_id,
        category="queue",
    )
    log_audit(db, user.id, user.role, "update_appointment", "appointment", apt.id, f"status={apt.status}, queue={apt.queue_status}")
    db.commit()

    queue_info = compute_queue_estimates(db)
    await ws_manager.broadcast("queue_updated", queue_info)
    await ws_manager.broadcast("notification_created", {"user_id": apt.patient_id, "title": f"Appointment {apt.id} updated"})
    return {"appointment": _serialize_apt(apt)}
