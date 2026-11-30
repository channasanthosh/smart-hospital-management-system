from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..auth import require_roles
from ..database import get_db
from ..models import Appointment, DoctorCopilotDraft, DoctorProfile, MedicalReport, MedicationReminder, User
from ..schemas import CopilotApproveRequest, CopilotAssistRequest, DoctorAvailabilityUpdate
from ..services.audit import create_notification, log_audit
from ..services.realtime import ws_manager

router = APIRouter(prefix="/api/doctor", tags=["doctor"])


@router.patch("/availability")
async def update_my_availability(
    payload: DoctorAvailabilityUpdate,
    user: User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
):
    prof = db.query(DoctorProfile).filter(DoctorProfile.user_id == user.id).first()
    if not prof:
        raise HTTPException(status_code=404, detail="Doctor profile not found")
    prof.availability_status = payload.availability_status
    log_audit(db, user.id, "doctor", "update_availability", "doctor_profile", prof.id, payload.availability_status)
    db.commit()
    await ws_manager.broadcast("doctor_status_updated", {"doctor_id": prof.id, "availability_status": prof.availability_status})
    return {"doctor_id": prof.id, "availability_status": prof.availability_status}


@router.get("/patient-history/{apt_id}")
def get_patient_history_for_doctor(
    apt_id: str,
    user: User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
):
    prof = db.query(DoctorProfile).filter(DoctorProfile.user_id == user.id).first()
    apt = db.query(Appointment).filter(Appointment.id == apt_id).first()
    if not apt or not prof or apt.doctor_id != prof.id:
        raise HTTPException(status_code=404, detail="Assigned appointment not found")

    pt = db.query(User).filter(User.id == apt.patient_id).first()
    past_apts = (
        db.query(Appointment)
        .filter(Appointment.patient_id == apt.patient_id, Appointment.status == "Completed", Appointment.id != apt.id)
        .order_by(Appointment.date.desc())
        .all()
    )
    shared_reports = []
    if pt and pt.consent_share_with_clinician:
        reports = (
            db.query(MedicalReport)
            .filter(MedicalReport.patient_id == pt.id, MedicalReport.shared_with_clinician == True)
            .order_by(MedicalReport.created_at.desc())
            .all()
        )
        shared_reports = [
            {
                "id": r.id,
                "title": r.title,
                "metrics": json.loads(r.extracted_metrics_json or "[]"),
                "explanation": r.explanation,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in reports
        ]

    return {
        "patient": {
            "name": pt.name if pt else apt.patient_name,
            "email": pt.email if pt else "Guest (Not Registered)",
            "phone": pt.phone if pt else apt.phone,
            "age": pt.age if pt else apt.age,
            "gender": pt.gender if pt else apt.gender,
            "medical_history": json.loads(pt.medical_history_json or "[]") if pt else ["No history declared by guest."],
        },
        "past_consultations": [
            {
                "id": pa.id,
                "date": pa.date,
                "doctor_name": pa.doctor_name,
                "department_name": pa.department_name,
                "diagnosis": pa.diagnosis,
                "prescription": pa.prescription,
            }
            for pa in past_apts
        ],
        "shared_reports": shared_reports,
    }


@router.post("/copilot/draft/{apt_id}")
def generate_copilot_draft(
    apt_id: str,
    user: User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
):
    prof = db.query(DoctorProfile).filter(DoctorProfile.user_id == user.id).first()
    apt = db.query(Appointment).filter(Appointment.id == apt_id).first()
    if not apt or not prof or apt.doctor_id != prof.id:
        raise HTTPException(status_code=404, detail="Assigned appointment not found")

    pt = db.query(User).filter(User.id == apt.patient_id).first()
    history = json.loads(pt.medical_history_json or "[]") if pt else []
    allergies = [h for h in history if any(k in h.lower() for k in ("allerg", "intoleran", "penicillin", "sulfa"))]
    past_apts = (
        db.query(Appointment)
        .filter(Appointment.patient_id == apt.patient_id, Appointment.status == "Completed", Appointment.id != apt.id)
        .order_by(Appointment.date.desc())
        .all()
    )
    active_meds = [pa.prescription for pa in past_apts if pa.prescription]
    existing_reminders = []
    if pt:
        rems = db.query(MedicationReminder).filter(MedicationReminder.patient_id == pt.id).all()
        for r in rems:
            existing_reminders.append(
                {
                    "id": r.id,
                    "title": r.title,
                    "schedule_time": r.schedule_time,
                    "reminder_type": r.reminder_type,
                    "status": r.status,
                }
            )
            if r.reminder_type == "Medication":
                active_meds.append(f"{r.title} ({r.schedule_time})")

    shared_reports = (
        db.query(MedicalReport)
        .filter(MedicalReport.patient_id == apt.patient_id, MedicalReport.shared_with_clinician == True)
        .order_by(MedicalReport.created_at.desc())
        .all()
        if pt and pt.consent_share_with_clinician
        else []
    )

    previous_report_summaries = [
        {
            "id": r.id,
            "title": r.title,
            "explanation": r.explanation,
            "abnormal_metrics": [m for m in json.loads(r.extracted_metrics_json or "[]") if m.get("status") in {"High", "Low"}],
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in shared_reports
    ]

    visit_timeline = [
        {
            "date": apt.date,
            "type": "Current Visit",
            "title": f"{apt.department_name} — {apt.doctor_name}",
            "detail": f"Presenting issue: {apt.health_issue} (Status: {apt.status})",
        }
    ]
    for pa in past_apts:
        visit_timeline.append(
            {
                "date": pa.date,
                "type": "Completed Consult",
                "title": f"{pa.department_name} — {pa.doctor_name}",
                "detail": f"Dx: {pa.diagnosis or 'N/A'} | Rx: {pa.prescription or 'N/A'}",
            }
        )
    for r in shared_reports:
        visit_timeline.append(
            {
                "date": r.created_at.strftime("%Y-%m-%d") if r.created_at else "Recent",
                "type": "Shared Lab Report",
                "title": r.title,
                "detail": r.explanation[:160] + ("..." if len(r.explanation) > 160 else ""),
            }
        )

    past_summary = "; ".join(f"{pa.date} ({pa.department_name}): {pa.diagnosis}" for pa in past_apts) or "No prior completed visits."
    report_summary = "; ".join(r.title for r in shared_reports) or "No shared lab reports."

    history_summary = (
        f"Patient {apt.patient_name} ({apt.age}y {apt.gender}) presenting with '{apt.health_issue}'. "
        f"Declared conditions/history: {', '.join(history) if history else 'None'}. "
        f"Prior visits: {past_summary} Shared reports: {report_summary}."
    )
    note_draft = (
        f"[DRAFT — CLINICIAN REVIEW REQUIRED]\n"
        f"Chief Complaint: {apt.health_issue}\n"
        f"Department: {apt.department_name} | Clinician: {user.name}\n"
        f"Allergy/Risk Check: {', '.join(allergies) if allergies else 'No declared drug allergies'}\n"
        f"Current Medications: {', '.join(active_meds) if active_meds else 'None recorded'}\n"
        f"Assessment Plan: Review vitals, confirm symptom onset/duration, correlate with shared lab results, and finalize diagnosis & prescription."
    )
    checklist = [
        "Verify patient identity, allergies, and current medications",
        "Confirm symptom onset, severity, and red-flag negatives",
        "Review shared laboratory reports if available",
        "Finalize clinician-approved diagnosis, treatment plan, and follow-up date",
    ]

    draft = DoctorCopilotDraft(
        id=f"cop-{uuid.uuid4().hex[:8]}",
        appointment_id=apt.id,
        doctor_id=prof.id,
        history_summary=history_summary,
        consultation_note_draft=note_draft,
        followup_checklist_json=json.dumps(checklist),
        allergy_alerts_json=json.dumps(allergies),
        approved_by_doctor=False,
    )
    db.add(draft)
    log_audit(db, user.id, "doctor", "generate_copilot_draft", "appointment", apt.id)
    db.commit()

    return {
        "draft": {
            "id": draft.id,
            "appointment_id": apt.id,
            "history_summary": draft.history_summary,
            "consultation_note_draft": draft.consultation_note_draft,
            "followup_checklist": checklist,
            "allergy_alerts": allergies,
            "medication_warnings": active_meds,
            "existing_reminders": existing_reminders,
            "previous_report_summaries": previous_report_summaries,
            "visit_timeline": visit_timeline,
            "approved_by_doctor": False,
        }
    }


@router.post("/copilot/assist/{apt_id}")
def consultation_ai_assist(
    apt_id: str,
    payload: CopilotAssistRequest,
    user: User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
):
    prof = db.query(DoctorProfile).filter(DoctorProfile.user_id == user.id).first()
    apt = db.query(Appointment).filter(Appointment.id == apt_id).first()
    if not apt or not prof or apt.doctor_id != prof.id:
        raise HTTPException(status_code=404, detail="Assigned appointment not found")

    pt = db.query(User).filter(User.id == apt.patient_id).first()
    history = json.loads(pt.medical_history_json or "[]") if pt else []
    allergies = [h for h in history if "allerg" in h.lower()]
    q = payload.question.lower().strip()

    if "allerg" in q or "drug" in q or "med" in q:
        answer = (
            f"Allergy & History Check for {apt.patient_name}: "
            f"{', '.join(allergies) if allergies else 'No documented drug allergies in profile'}. "
            f"Full history: {', '.join(history) if history else 'None declared'}. Always confirm verbally before prescribing."
        )
    elif "follow" in q or "instruction" in q or "discharge" in q:
        answer = (
            f"Draft Patient Instructions ({apt.department_name}): "
            f"1) Take clinician-prescribed medications as directed. "
            f"2) Monitor for worsening symptoms related to '{apt.health_issue}'. "
            f"3) Return promptly or trigger emergency care if red-flag symptoms develop."
        )
    elif "report" in q or "lab" in q:
        reports = (
            db.query(MedicalReport)
            .filter(MedicalReport.patient_id == apt.patient_id, MedicalReport.shared_with_clinician == True)
            .all()
            if pt and pt.consent_share_with_clinician
            else []
        )
        answer = (
            " | ".join(f"{r.title}: {r.explanation}" for r in reports)
            if reports
            else "No consent-shared laboratory reports are attached to this patient's account."
        )
    else:
        answer = (
            f"Consultation Support for {apt.patient_name} ({apt.health_issue}): "
            f"Recommended structured checks: onset/duration, vitals review, allergy verification ({', '.join(allergies) or 'none declared'}), "
            f"and explicit follow-up scheduling. Clinician judgment governs all clinical decisions."
        )

    log_audit(db, user.id, "doctor", "copilot_consultation_assist", "appointment", apt.id, payload.question[:80])
    db.commit()
    return {"answer": answer, "disclaimer": "Assistive clinical workflow tool only — clinician retains full clinical authority."}


@router.post("/copilot/approve/{draft_id}")
async def approve_copilot_draft(
    draft_id: str,
    payload: CopilotApproveRequest,
    user: User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
):
    prof = db.query(DoctorProfile).filter(DoctorProfile.user_id == user.id).first()
    draft = db.query(DoctorCopilotDraft).filter(DoctorCopilotDraft.id == draft_id).first()
    if not draft or not prof or draft.doctor_id != prof.id:
        raise HTTPException(status_code=404, detail="Copilot draft not found")

    apt = db.query(Appointment).filter(Appointment.id == draft.appointment_id).first()
    if not apt:
        raise HTTPException(status_code=404, detail="Appointment not found")

    draft.history_summary = payload.history_summary
    draft.consultation_note_draft = payload.consultation_note_draft
    draft.followup_checklist_json = json.dumps(payload.followup_checklist)
    draft.approved_by_doctor = True
    draft.approved_at = datetime.now(timezone.utc)

    apt.doctor_approved_note = payload.consultation_note_draft
    if payload.diagnosis:
        apt.diagnosis = payload.diagnosis
    if payload.prescription:
        apt.prescription = payload.prescription

    created_reminder = None
    if payload.followup_reminder_title and apt.patient_id.startswith("pat-"):
        rem = MedicationReminder(
            id=f"rem-{uuid.uuid4().hex[:8]}",
            patient_id=apt.patient_id,
            title=payload.followup_reminder_title.strip(),
            dosage_or_note=f"Set by {user.name} during consultation ({apt.id})",
            schedule_time=payload.followup_reminder_time or "10:00 AM (Follow-Up)",
            reminder_type="Follow-Up",
            status="Scheduled",
            created_by="doctor",
        )
        db.add(rem)
        created_reminder = rem.id
        create_notification(
            db,
            title=f"Doctor Follow-Up Reminder ({apt.id})",
            message=f"{user.name} scheduled: {rem.title} ({rem.schedule_time}).",
            role_target="patient",
            user_id=apt.patient_id,
            category="reminder",
        )

    log_audit(db, user.id, "doctor", "approve_copilot_draft", "appointment", apt.id, f"draft={draft.id}")
    db.commit()
    await ws_manager.broadcast("notification_created", {"user_id": apt.patient_id, "title": f"Clinician approved note for {apt.id}"})
    return {"ok": True, "approved_at": draft.approved_at.isoformat(), "appointment_id": apt.id, "followup_reminder_id": created_reminder}
