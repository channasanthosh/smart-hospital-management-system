from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

import httpx
from sqlalchemy.orm import Session

from ..config import settings
from ..models import (
    Appointment,
    Department,
    DoctorProfile,
    HospitalSetting,
    MedicalReport,
    MedicationReminder,
    Service,
    User,
)
from .audit import create_notification, log_audit
from .rag import retrieve_hospital_knowledge

LANGUAGE_PREFIXES = {
    "te": "[Telugu Support — తెలుగు సారాంశం] ",
    "hi": "[Hindi Support — हिंदी सारांश] ",
    "en": "",
}

LOCALIZED_OPENERS = {
    "en": {
        "greeting": "Hello! I am CareMind AI, your SmartCare hospital navigator. I can search doctors, check or book appointments (with your confirmation), explain hospital services/policies, summarize symptoms safely, create reminders, explain uploaded reports, or trigger an emergency SOS.",
        "disclaimer": "Note: CareMind AI provides navigation and educational guidance only — it does not diagnose conditions or prescribe medication.",
        "emergency_warn": "URGENT SYMPTOM ALERT: What you described may need immediate emergency evaluation. Please confirm below if you want to trigger an Emergency SOS alert, or call emergency helpline immediately.",
    },
    "te": {
        "greeting": "నమస్కారం! నేను CareMind AI, మీ SmartCare హాస్పిటల్ సహాయకుడిని. డాక్టర్లను వెతకడం, అపాయింట్‌మెంట్ బుక్ చేయడం, ఆసుపత్రి సేవలు/నియమాలు వివరించడం, లక్షణాల సారాంశం ఇవ్వడం, రిమైండర్లు పెట్టడం లేదా అత్యవసర SOS ప్రారంభించడంలో నేను సహాయపడగలను.",
        "disclaimer": "గమనిక: CareMind AI కేవలం సమాచారం మరియు మార్గదర్శకత్వం కోసం మాత్రమే — ఇది వ్యాధి నిర్ధారణ చేయదు లేదా మందులు సూచించదు.",
        "emergency_warn": "అత్యవసర హెచ్చరిక: మీరు తెలిపిన లక్షణాలకు తక్షణ వైద్య సహాయం అవసరం కావచ్చు. దయచేసి ఎమర్జెన్సీ SOS నిర్ధారించండి లేదా హెల్ప్‌లైన్‌కు కాల్ చేయండి.",
    },
    "hi": {
        "greeting": "नमस्ते! मैं CareMind AI हूँ, आपका SmartCare अस्पताल सहायक। मैं डॉक्टर खोजने, अपॉइंटमेंट बुक करने/देखने, अस्पताल सेवाओं की जानकारी देने, लक्षणों का सारांश बनाने, रिमाइंडर सेट करने, रिपोर्ट समझाने या आपातकालीन SOS शुरू करने में मदद कर सकता हूँ।",
        "disclaimer": "नोट: CareMind AI केवल मार्गदर्शन और जानकारी के लिए है — यह रोग का निदान नहीं करता और दवा नहीं लिखता।",
        "emergency_warn": "आपातकालीन चेतावनी: आपके लक्षणों के लिए तुरंत आपातकालीन चिकित्सा जांच आवश्यक हो सकती है। कृपया नीचे SOS की पुष्टि करें या हेल्पलाइन पर कॉल करें।",
    },
}

RED_FLAG_KEYWORDS = [
    "chest pain",
    "can't breathe",
    "cannot breathe",
    "shortness of breath",
    "difficulty breathing",
    "unconscious",
    "severe bleeding",
    "stroke",
    "seizure",
    "heart attack",
    "choking",
    "suicide",
    "emergency",
    "sos",
]

SPECIALTY_KEYWORDS = {
    "cardio": "Cardiology",
    "heart": "Cardiology",
    "chest": "Cardiology",
    "neuro": "Neurology",
    "brain": "Neurology",
    "nerve": "Neurology",
    "migraine": "Neurology",
    "headache": "Neurology",
    "ortho": "Orthopedics",
    "bone": "Orthopedics",
    "joint": "Orthopedics",
    "knee": "Orthopedics",
    "fracture": "Orthopedics",
    "derma": "Dermatology",
    "skin": "Dermatology",
    "rash": "Dermatology",
    "acne": "Dermatology",
    "pediatric": "Pediatrics",
    "child": "Pediatrics",
    "baby": "Pediatrics",
    "gynec": "Gynecology",
    "women": "Gynecology",
    "pregnan": "Gynecology",
    "ent": "ENT",
    "ear": "ENT",
    "nose": "ENT",
    "throat": "ENT",
    "sinus": "ENT",
    "eye": "Ophthalmology",
    "vision": "Ophthalmology",
    "ophthal": "Ophthalmology",
    "dent": "Dentistry",
    "tooth": "Dentistry",
    "dental": "Dentistry",
    "fever": "General Medicine",
    "cold": "General Medicine",
    "flu": "General Medicine",
    "cough": "General Medicine",
}

DEFAULT_SLOTS = ["09:00 AM", "10:30 AM", "11:30 AM", "02:30 PM", "04:00 PM"]


def _detect_specialty(db: Session, text: str) -> Optional[Department]:
    lower = text.lower()
    for kw, dept_name in SPECIALTY_KEYWORDS.items():
        if kw in lower:
            dept = db.query(Department).filter(Department.name == dept_name).first()
            if dept:
                return dept
    for dept in db.query(Department).all():
        if dept.name.lower() in lower or dept.issue.lower() in lower:
            return dept
    return None


def _get_doctors_for_dept(db: Session, dept_id: Optional[str] = None) -> list[dict[str, Any]]:
    query = (
        db.query(DoctorProfile, User, Department)
        .join(User, DoctorProfile.user_id == User.id)
        .join(Department, DoctorProfile.dept_id == Department.id)
    )
    if dept_id:
        query = query.filter(DoctorProfile.dept_id == dept_id)
    rows = query.all()
    return [
        {
            "id": prof.id,
            "name": user.name,
            "department_id": dept.id,
            "department_name": dept.name,
            "speciality": prof.speciality,
            "room": prof.room,
            "timing": prof.timing,
            "rating": prof.rating,
            "availability_status": prof.availability_status,
            "available_slots": DEFAULT_SLOTS,
        }
        for prof, user, dept in rows
    ]


async def _call_external_llm(system_prompt: str, user_prompt: str) -> Optional[str]:
    if not settings.LLM_API_KEY or settings.LLM_PROVIDER in {"", "none"}:
        return None
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            if settings.LLM_PROVIDER == "gemini":
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.LLM_MODEL}:generateContent?key={settings.LLM_API_KEY}"
                resp = await client.post(
                    url,
                    json={
                        "system_instruction": {"parts": [{"text": system_prompt}]},
                        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                return data["candidates"][0]["content"]["parts"][0]["text"]
            if settings.LLM_PROVIDER in {"openai", "groq"}:
                base = "https://api.openai.com/v1" if settings.LLM_PROVIDER == "openai" else "https://api.groq.com/openai/v1"
                resp = await client.post(
                    f"{base}/chat/completions",
                    headers={"Authorization": f"Bearer {settings.LLM_API_KEY}"},
                    json={
                        "model": settings.LLM_MODEL,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "temperature": 0.3,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                return data["choices"][0]["message"]["content"]
    except Exception:
        return None
    return None


async def handle_caremind_message(
    db: Session,
    message: str,
    user: Optional[User],
    language: str = "en",
    confirm_action: Optional[dict[str, Any]] = None,
    session_history: Optional[list[dict[str, str]]] = None,
) -> dict[str, Any]:
    lang = language if language in {"en", "te", "hi"} else "en"
    loc = LOCALIZED_OPENERS[lang]
    actions_taken: list[dict[str, Any]] = []
    history_text = " ".join(m.get("content", "") for m in (session_history or [])[-4:])
    citations = retrieve_hospital_knowledge(db, f"{message} {history_text}".strip(), top_k=3)
    setting = db.query(HospitalSetting).filter(HospitalSetting.id == "default").first()
    emergency_phone = setting.emergency_phone if setting else "+1-800-555-0199"

    # 1. Execute explicitly confirmed state-changing actions
    if confirm_action:
        action_type = confirm_action.get("type")
        payload = confirm_action.get("payload", {})
        if action_type == "book_appointment":
            if not user:
                return {
                    "reply": "Please sign in to your Patient account before confirming an appointment booking.",
                    "actions": [{"type": "auth_required", "label": "Login required for booking"}],
                    "citations": citations,
                    "mode": "local_grounded_rag",
                }
            doc_id = payload.get("doctor_id")
            doc_row = (
                db.query(DoctorProfile, User, Department)
                .join(User, DoctorProfile.user_id == User.id)
                .join(Department, DoctorProfile.dept_id == Department.id)
                .filter(DoctorProfile.id == doc_id)
                .first()
            )
            if not doc_row:
                return {
                    "reply": "Selected doctor could not be found. Please choose another specialist.",
                    "actions": [],
                    "citations": citations,
                    "mode": "local_grounded_rag",
                }
            prof, doc_user, dept = doc_row
            today_str = payload.get("date") or datetime.now(timezone.utc).strftime("%Y-%m-%d")
            slot_time = payload.get("time") or "10:30 AM"
            token_num = 100 + db.query(Appointment).count() + 1
            apt = Appointment(
                id=f"apt-{uuid.uuid4().hex[:6]}",
                patient_id=user.id,
                patient_name=user.name,
                age=user.age or 30,
                gender=user.gender or "Other",
                phone=user.phone or "555-0100",
                health_issue=payload.get("health_issue") or dept.issue,
                department_id=dept.id,
                department_name=dept.name,
                doctor_id=prof.id,
                doctor_name=doc_user.name,
                date=today_str,
                time=slot_time,
                status="Approved",
                token_number=token_num,
                queue_status="Waiting",
                estimated_wait_mins=15,
                booked_via="caremind_ai",
            )
            db.add(apt)
            create_notification(
                db,
                title=f"Appointment Confirmed ({apt.id})",
                message=f"Booked with {doc_user.name} ({dept.name}) on {today_str} at {slot_time}. Queue token #{token_num}.",
                role_target="patient",
                user_id=user.id,
                category="appointment",
            )
            log_audit(db, user.id, user.role, "caremind_book_appointment", "appointment", apt.id, f"{doc_user.name} @ {today_str} {slot_time}")
            db.commit()
            return {
                "reply": f"Appointment confirmed! ID: {apt.id} with {doc_user.name} ({dept.name}) on {today_str} at {slot_time}. Your queue token is #{token_num}.",
                "actions": [
                    {
                        "type": "appointment_created",
                        "appointment": {
                            "id": apt.id,
                            "doctor_name": apt.doctor_name,
                            "department_name": apt.department_name,
                            "date": apt.date,
                            "time": apt.time,
                            "token_number": apt.token_number,
                            "status": apt.status,
                        },
                    }
                ],
                "citations": citations,
                "mode": "local_grounded_rag",
            }

        if action_type == "create_reminder":
            if not user:
                return {
                    "reply": "Please sign in as a patient to save personal medication or follow-up reminders.",
                    "actions": [],
                    "citations": citations,
                    "mode": "local_grounded_rag",
                }
            rem = MedicationReminder(
                id=f"rem-{uuid.uuid4().hex[:8]}",
                patient_id=user.id,
                title=payload.get("title", "Medication Reminder"),
                dosage_or_note=payload.get("dosage_or_note", "Approved via CareMind AI"),
                schedule_time=payload.get("schedule_time", "09:00 AM"),
                reminder_type=payload.get("reminder_type", "Medication"),
                status="Scheduled",
                created_by="caremind_ai",
            )
            db.add(rem)
            log_audit(db, user.id, user.role, "caremind_create_reminder", "reminder", rem.id, rem.title)
            db.commit()
            return {
                "reply": f"Reminder saved: '{rem.title}' at {rem.schedule_time}. You can track Taken/Missed/Delayed status in your Patient Dashboard.",
                "actions": [{"type": "reminder_created", "reminder": {"id": rem.id, "title": rem.title, "schedule_time": rem.schedule_time}}],
                "citations": citations,
                "mode": "local_grounded_rag",
            }

    lower = message.lower().strip()

    # 2. Emergency intent routing (Safety first!)
    if any(kw in lower for kw in RED_FLAG_KEYWORDS):
        actions_taken.append(
            {
                "type": "emergency_request",
                "requires_confirmation": True,
                "helpline": emergency_phone,
                "instructions": [
                    "If this is life-threatening, call emergency services or our 24/7 line immediately.",
                    "Stay calm and remain in a safe seated or lying position.",
                    "Only share GPS location if you explicitly consent below.",
                ],
            }
        )
        return {
            "reply": f"{loc['emergency_warn']} 24/7 Emergency Helpline: {emergency_phone}.",
            "actions": actions_taken,
            "citations": citations,
            "mode": "local_grounded_rag",
        }

    # 3. Check user appointments
    if any(phrase in lower for phrase in ["my appointment", "check appointment", "upcoming appointment", "booking status", "queue status", "my token"]):
        if not user:
            return {
                "reply": "Please sign in to your Patient account so I can securely look up only your own appointments.",
                "actions": [{"type": "auth_required"}],
                "citations": citations,
                "mode": "local_grounded_rag",
            }
        apts = db.query(Appointment).filter(Appointment.patient_id == user.id).order_by(Appointment.created_at.desc()).all()
        apt_list = [
            {
                "id": a.id,
                "doctor_name": a.doctor_name,
                "department_name": a.department_name,
                "date": a.date,
                "time": a.time,
                "status": a.status,
                "token_number": a.token_number,
                "queue_status": a.queue_status,
                "estimated_wait_mins": a.estimated_wait_mins,
            }
            for a in apts
        ]
        actions_taken.append({"type": "check_appointment", "appointments": apt_list})
        reply = (
            f"You have {len(apt_list)} appointment(s) on record."
            if apt_list
            else "You currently have no appointments on record. Would you like me to find a specialist and book one?"
        )
        return {"reply": reply, "actions": actions_taken, "citations": citations, "mode": "local_grounded_rag"}

    # 4. View health records or explain report
    if any(phrase in lower for phrase in ["report", "lab", "hemoglobin", "glucose", "cholesterol", "health record", "medical history", "records"]):
        if not user:
            return {
                "reply": "To protect medical privacy, please sign in as a patient before viewing health records or report explanations.",
                "actions": [{"type": "auth_required"}],
                "citations": citations,
                "mode": "local_grounded_rag",
            }
        reports = db.query(MedicalReport).filter(MedicalReport.patient_id == user.id).order_by(MedicalReport.created_at.desc()).all()
        history = json.loads(user.medical_history_json or "[]")
        actions_taken.append(
            {
                "type": "explain_report" if "report" in lower or "lab" in lower else "view_health_records",
                "medical_history": history,
                "reports": [
                    {
                        "id": r.id,
                        "title": r.title,
                        "metrics": json.loads(r.extracted_metrics_json or "[]"),
                        "explanation": r.explanation,
                    }
                    for r in reports[:3]
                ],
            }
        )
        if reports:
            reply = f"{reports[0].explanation}\n\n(Declared medical history: {', '.join(history) if history else 'None'})"
        else:
            reply = f"No uploaded reports found yet. Declared medical history: {', '.join(history) if history else 'None'}. You can upload a PDF or text report in the Patient Dashboard."
        return {"reply": reply, "actions": actions_taken, "citations": citations, "mode": "local_grounded_rag"}

    # 4.5 Create reminder intent (check before medicine lookup so "Remind me to take medicine" creates a reminder)
    if any(phrase in lower for phrase in ["remind", "reminder", "alarm", "medication schedule"]):
        suggested_title = message.strip()
        time_match = re.search(r"(\d{1,2}(?::\d{2})?\s*(?:am|pm))", message, re.IGNORECASE)
        suggested_time = time_match.group(1).upper() if time_match else "09:00 AM"
        actions_taken.append(
            {
                "type": "create_reminder",
                "requires_confirmation": True,
                "draft": {
                    "title": suggested_title[:80],
                    "schedule_time": suggested_time,
                    "reminder_type": "Medication",
                },
            }
        )
        return {
            "reply": f"I prepared a reminder draft for {suggested_time}. Please review and confirm to save it to your Medication & Recovery schedule.",
            "actions": actions_taken,
            "citations": citations,
            "mode": "local_grounded_rag",
        }

    # 5. Understand medicines / prescriptions (authenticated patient's own records)
    if any(phrase in lower for phrase in ["medicine", "medicines", "medication", "prescription", "drug", "pill", "tablet", "atenolol"]):
        if not user:
            return {
                "reply": (
                    "Please sign in to your Patient account so I can review your prescribed medications and reminders securely. "
                    "Note: CareMind AI can explain your recorded medication instructions in plain language, but never changes prescriptions or dosages."
                ),
                "actions": [{"type": "auth_required"}],
                "citations": citations,
                "mode": "local_grounded_rag",
            }
        apts_with_rx = (
            db.query(Appointment)
            .filter(Appointment.patient_id == user.id, Appointment.prescription != "")
            .order_by(Appointment.created_at.desc())
            .all()
        )
        rems = db.query(MedicationReminder).filter(MedicationReminder.patient_id == user.id).all()
        meds_info = [
            {"source": f"{a.doctor_name} ({a.date})", "prescription": a.prescription, "diagnosis": a.diagnosis}
            for a in apts_with_rx
        ]
        rem_info = [
            {"title": r.title, "schedule_time": r.schedule_time, "note": r.dosage_or_note, "status": r.status}
            for r in rems
        ]
        actions_taken.append({"type": "understand_medicines", "prescriptions": meds_info, "reminders": rem_info})
        if meds_info or rem_info:
            lines = ["Here are the medications and reminders currently on your patient record:"]
            for m in meds_info:
                lines.append(f"• Prescription ({m['source']}): {m['prescription']}")
            for r in rem_info:
                lines.append(f"• Reminder: {r['title']} @ {r['schedule_time']} ({r['note']}) — Status: {r['status']}")
            lines.append(f"\n{loc['disclaimer']} Never alter your dose without consulting your prescribing clinician.")
            reply = "\n".join(lines)
        else:
            reply = f"No active prescriptions or medication reminders were found on your record yet. {loc['disclaimer']}"
        return {"reply": reply, "actions": actions_taken, "citations": citations, "mode": "local_grounded_rag"}

    # 6. Symptom summary & urgency guidance
    if any(phrase in lower for phrase in ["symptom", "pain", "ache", "feeling", "rash", "dizzy", "fever", "cough", "nausea", "triage"]):
        matched_dept = _detect_specialty(db, message) or db.query(Department).filter(Department.name == "General Medicine").first()
        docs = _get_doctors_for_dept(db, matched_dept.id if matched_dept else None)
        urgency = "Prompt Medical Review" if any(w in lower for w in ["high fever", "severe", "worsening", "dizzy", "persistent"]) else "Routine Next Step"
        summary = {
            "reported_symptoms": message,
            "urgency_guidance": urgency,
            "suggested_department": matched_dept.name if matched_dept else "General Medicine",
            "warning_signs_to_watch": "Seek emergency care immediately if chest pain, breathing trouble, confusion, or fainting develops.",
            "clinician_note_ready": f"Patient reports: '{message}'. Triage guidance: {urgency}. Suggested clinic: {matched_dept.name if matched_dept else 'General Medicine'}.",
        }
        actions_taken.append({"type": "summarize_symptoms", "summary": summary, "doctors": docs})
        return {
            "reply": (
                f"Symptom Urgency Guidance ({urgency}): Based on what you shared, {summary['suggested_department']} is an appropriate starting department. "
                f"{loc['disclaimer']} You can review the structured clinician summary below or pick an available specialist slot."
            ),
            "actions": actions_taken,
            "citations": citations,
            "mode": "local_grounded_rag",
        }

    # 7. Doctor search or appointment booking flow (with conversation context awareness)
    matched_dept = _detect_specialty(db, message) or _detect_specialty(db, history_text)
    if any(phrase in lower for phrase in ["book", "appointment", "slot", "schedule", "doctor", "specialist", "consult", "yes", "first", "available"]) or _detect_specialty(db, message):
        docs = _get_doctors_for_dept(db, matched_dept.id if matched_dept else None)
        if not docs:
            docs = _get_doctors_for_dept(db, None)[:4]
        action_name = "book_appointment" if any(w in lower for w in ["book", "slot", "schedule", "appointment"]) else "find_doctor"
        actions_taken.append(
            {
                "type": action_name,
                "requires_confirmation": action_name == "book_appointment",
                "department": matched_dept.name if matched_dept else "All Specialties",
                "doctors": docs[:4],
                "suggested_date": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            }
        )
        dept_label = matched_dept.name if matched_dept else "available specialties"
        reply = (
            f"Here are verified specialists in {dept_label} with available consultation slots. "
            "Select a doctor and preferred time slot below, then click Confirm to save your booking."
        )
        return {"reply": reply, "actions": actions_taken, "citations": citations, "mode": "local_grounded_rag"}

    # 8. Hospital services / hours / FAQs (RAG + optional LLM API)
    if any(phrase in lower for phrase in ["service", "cost", "price", "fee", "hour", "time", "address", "location", "policy", "faq", "department", "hello", "hi"]):
        services = db.query(Service).all()
        if "service" in lower or "cost" in lower or "price" in lower:
            actions_taken.append(
                {
                    "type": "find_hospital_service",
                    "services": [{"id": s.id, "name": s.name, "description": s.description, "cost": s.cost} for s in services],
                }
            )
        if citations:
            kb_text = "\n".join(f"• {c['title']}: {c['content']}" for c in citations)
            base_reply = f"Here is the verified SmartCare Hospital information:\n{kb_text}\n\n{loc['disclaimer']}"
        else:
            base_reply = f"{loc['greeting']}\n\n{loc['disclaimer']}"
    else:
        kb_text = "\n".join(f"• {c['title']}: {c['content']}" for c in citations) if citations else ""
        base_reply = (
            f"{loc['greeting']}\n\n{kb_text}\n\n{loc['disclaimer']}"
            if kb_text
            else f"{loc['greeting']}\n\n{loc['disclaimer']}"
        )

    # Optional external LLM enhancement when backend API key is configured
    system_prompt = (
        "You are CareMind AI for SmartCare Hospital. Answer concisely using ONLY the verified hospital facts provided. "
        "Never diagnose diseases or prescribe medications. Always recommend urgent care for red-flag symptoms. "
        f"Respond in language code: {lang}."
    )
    context_blob = json.dumps({"citations": citations, "recent_history": (session_history or [])[-4:]}, ensure_ascii=False)
    llm_reply = await _call_external_llm(system_prompt, f"User: {message}\nVerified Hospital Context: {context_blob}")
    if llm_reply:
        return {
            "reply": llm_reply,
            "actions": actions_taken,
            "citations": citations,
            "mode": f"llm_api:{settings.LLM_PROVIDER}",
        }

    return {
        "reply": f"{LANGUAGE_PREFIXES.get(lang, '')}{base_reply}".strip(),
        "actions": actions_taken,
        "citations": citations,
        "mode": "local_grounded_rag",
    }
