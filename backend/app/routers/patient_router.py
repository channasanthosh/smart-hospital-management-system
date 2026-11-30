from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from ..auth import get_current_user, require_roles
from ..config import settings
from ..database import get_db
from ..models import HealthMeasurement, MedicalReport, MedicationReminder, Notification, User
from ..schemas import (
    ConsentUpdateRequest,
    MeasurementCreateRequest,
    MedicalHistoryItemRequest,
    ReminderCreateRequest,
    ReminderStatusUpdate,
    ReportShareUpdate,
    ReportTextUploadRequest,
)
from ..services.audit import log_audit
from ..services.report_analyzer import analyze_report_text, extract_text_from_upload

router = APIRouter(prefix="/api/patient", tags=["patient"])


@router.get("/dashboard")
def get_patient_dashboard(user: User = Depends(require_roles("patient")), db: Session = Depends(get_db)):
    measurements = (
        db.query(HealthMeasurement)
        .filter(HealthMeasurement.patient_id == user.id)
        .order_by(HealthMeasurement.recorded_at.asc())
        .all()
    )
    reminders = (
        db.query(MedicationReminder)
        .filter(MedicationReminder.patient_id == user.id)
        .order_by(MedicationReminder.created_at.desc())
        .all()
    )
    reports = (
        db.query(MedicalReport)
        .filter(MedicalReport.patient_id == user.id)
        .order_by(MedicalReport.created_at.desc())
        .all()
    )
    return {
        "medical_history": json.loads(user.medical_history_json or "[]"),
        "consent": {
            "consent_ai_processing": user.consent_ai_processing,
            "consent_share_with_clinician": user.consent_share_with_clinician,
            "consent_location_emergency": user.consent_location_emergency,
        },
        "measurements": [
            {
                "id": m.id,
                "metric_type": m.metric_type,
                "value": m.value,
                "unit": m.unit,
                "notes": m.notes,
                "is_simulated": m.is_simulated,
                "recorded_at": m.recorded_at.isoformat() if m.recorded_at else None,
            }
            for m in measurements
        ],
        "reminders": [
            {
                "id": r.id,
                "title": r.title,
                "dosage_or_note": r.dosage_or_note,
                "schedule_time": r.schedule_time,
                "reminder_type": r.reminder_type,
                "status": r.status,
                "created_by": r.created_by,
            }
            for r in reminders
        ],
        "reports": [
            {
                "id": rp.id,
                "title": rp.title,
                "filename": rp.filename,
                "file_type": rp.file_type,
                "raw_text": rp.raw_text,
                "metrics": json.loads(rp.extracted_metrics_json or "[]"),
                "explanation": rp.explanation,
                "shared_with_clinician": rp.shared_with_clinician,
                "created_at": rp.created_at.isoformat() if rp.created_at else None,
            }
            for rp in reports
        ],
    }


@router.post("/history")
def add_medical_history(payload: MedicalHistoryItemRequest, user: User = Depends(require_roles("patient")), db: Session = Depends(get_db)):
    items = json.loads(user.medical_history_json or "[]")
    cleaned = payload.item.strip()
    if cleaned:
        items.append(cleaned)
        user.medical_history_json = json.dumps(items)
        db.commit()
    return {"medical_history": items}


@router.delete("/history/{idx}")
def delete_medical_history(idx: int, user: User = Depends(require_roles("patient")), db: Session = Depends(get_db)):
    items = json.loads(user.medical_history_json or "[]")
    if 0 <= idx < len(items):
        items.pop(idx)
        user.medical_history_json = json.dumps(items)
        db.commit()
    return {"medical_history": items}


@router.patch("/consent")
def update_consent(payload: ConsentUpdateRequest, user: User = Depends(require_roles("patient")), db: Session = Depends(get_db)):
    if payload.consent_ai_processing is not None:
        user.consent_ai_processing = payload.consent_ai_processing
    if payload.consent_share_with_clinician is not None:
        user.consent_share_with_clinician = payload.consent_share_with_clinician
    if payload.consent_location_emergency is not None:
        user.consent_location_emergency = payload.consent_location_emergency
    log_audit(db, user.id, "patient", "update_consent", "user", user.id)
    db.commit()
    return {
        "consent": {
            "consent_ai_processing": user.consent_ai_processing,
            "consent_share_with_clinician": user.consent_share_with_clinician,
            "consent_location_emergency": user.consent_location_emergency,
        }
    }


@router.post("/measurements", status_code=status.HTTP_201_CREATED)
def add_measurement(payload: MeasurementCreateRequest, user: User = Depends(require_roles("patient")), db: Session = Depends(get_db)):
    m = HealthMeasurement(
        id=f"meas-{uuid.uuid4().hex[:8]}",
        patient_id=user.id,
        metric_type=payload.metric_type,
        value=payload.value,
        unit=payload.unit,
        notes=payload.notes,
        is_simulated=payload.is_simulated,
    )
    db.add(m)
    db.commit()
    return {"measurement": {"id": m.id, "metric_type": m.metric_type, "value": m.value, "unit": m.unit, "notes": m.notes, "recorded_at": m.recorded_at.isoformat()}}


@router.post("/reminders", status_code=status.HTTP_201_CREATED)
def add_reminder(payload: ReminderCreateRequest, user: User = Depends(require_roles("patient")), db: Session = Depends(get_db)):
    r = MedicationReminder(
        id=f"rem-{uuid.uuid4().hex[:8]}",
        patient_id=user.id,
        title=payload.title,
        dosage_or_note=payload.dosage_or_note,
        schedule_time=payload.schedule_time,
        reminder_type=payload.reminder_type,
        status="Scheduled",
        created_by="patient",
    )
    db.add(r)
    db.commit()
    return {"reminder": {"id": r.id, "title": r.title, "dosage_or_note": r.dosage_or_note, "schedule_time": r.schedule_time, "reminder_type": r.reminder_type, "status": r.status}}


@router.patch("/reminders/{rem_id}")
def update_reminder_status(rem_id: str, payload: ReminderStatusUpdate, user: User = Depends(require_roles("patient")), db: Session = Depends(get_db)):
    r = db.query(MedicationReminder).filter(MedicationReminder.id == rem_id, MedicationReminder.patient_id == user.id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Reminder not found")
    r.status = payload.status
    db.commit()
    return {"reminder": {"id": r.id, "status": r.status}}


@router.post("/reports/upload", status_code=status.HTTP_201_CREATED)
async def upload_report_file(
    title: str = Form("Uploaded Medical Report"),
    shared_with_clinician: bool = Form(True),
    override_text: str = Form(""),
    file: UploadFile = File(...),
    user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    if not user.consent_ai_processing:
        raise HTTPException(status_code=403, detail="Please enable AI report processing consent in your profile settings first.")
    raw_bytes = await file.read()
    safe_name = f"{uuid.uuid4().hex[:8]}_{file.filename or 'report.txt'}"
    (settings.UPLOAD_DIR / safe_name).write_bytes(raw_bytes)

    extracted_text, file_type = extract_text_from_upload(file.filename or "report.txt", raw_bytes)
    analysis_input = override_text.strip() or extracted_text
    metrics, explanation = analyze_report_text(analysis_input)

    report = MedicalReport(
        id=f"rep-{uuid.uuid4().hex[:8]}",
        patient_id=user.id,
        title=title,
        filename=file.filename or safe_name,
        file_type=file_type,
        raw_text=analysis_input,
        extracted_metrics_json=json.dumps(metrics),
        explanation=explanation,
        shared_with_clinician=shared_with_clinician,
    )
    db.add(report)
    log_audit(db, user.id, "patient", "upload_medical_report", "medical_report", report.id, report.filename)
    db.commit()
    return {
        "report": {
            "id": report.id,
            "title": report.title,
            "filename": report.filename,
            "raw_text": report.raw_text,
            "metrics": metrics,
            "explanation": report.explanation,
            "shared_with_clinician": report.shared_with_clinician,
            "created_at": report.created_at.isoformat() if report.created_at else None,
        }
    }


@router.post("/reports/analyze-text", status_code=status.HTTP_201_CREATED)
def analyze_report_text_endpoint(
    payload: ReportTextUploadRequest,
    user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    if not user.consent_ai_processing:
        raise HTTPException(status_code=403, detail="Please enable AI processing consent first.")
    metrics, explanation = analyze_report_text(payload.raw_text)
    report = MedicalReport(
        id=f"rep-{uuid.uuid4().hex[:8]}",
        patient_id=user.id,
        title=payload.title,
        filename="pasted_lab_report.txt",
        file_type="text/plain",
        raw_text=payload.raw_text,
        extracted_metrics_json=json.dumps(metrics),
        explanation=explanation,
        shared_with_clinician=payload.shared_with_clinician,
    )
    db.add(report)
    log_audit(db, user.id, "patient", "analyze_report_text", "medical_report", report.id)
    db.commit()
    return {
        "report": {
            "id": report.id,
            "title": report.title,
            "filename": report.filename,
            "raw_text": report.raw_text,
            "metrics": metrics,
            "explanation": report.explanation,
            "shared_with_clinician": report.shared_with_clinician,
            "created_at": report.created_at.isoformat() if report.created_at else None,
        }
    }


@router.patch("/reports/{report_id}/share")
def toggle_report_share(report_id: str, payload: ReportShareUpdate, user: User = Depends(require_roles("patient")), db: Session = Depends(get_db)):
    rp = db.query(MedicalReport).filter(MedicalReport.id == report_id, MedicalReport.patient_id == user.id).first()
    if not rp:
        raise HTTPException(status_code=404, detail="Report not found")
    rp.shared_with_clinician = payload.shared_with_clinician
    db.commit()
    return {"id": rp.id, "shared_with_clinician": rp.shared_with_clinician}


@router.get("/notifications")
def list_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = db.query(Notification)
    if user.role == "admin":
        items = query.filter(Notification.role_target.in_(["admin", "all"])).order_by(Notification.created_at.desc()).limit(30).all()
    elif user.role == "doctor":
        items = query.filter((Notification.user_id == user.id) | (Notification.role_target.in_(["doctor", "all"]))).order_by(Notification.created_at.desc()).limit(30).all()
    else:
        items = query.filter((Notification.user_id == user.id) | (Notification.role_target == "all")).order_by(Notification.created_at.desc()).limit(30).all()
    return {
        "notifications": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "category": n.category,
                "is_read": n.is_read,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in items
        ]
    }


@router.patch("/notifications/{notif_id}/read")
def mark_notification_read(notif_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.query(Notification).filter(Notification.id == notif_id).first()
    if n:
        n.is_read = True
        db.commit()
    return {"ok": True}
