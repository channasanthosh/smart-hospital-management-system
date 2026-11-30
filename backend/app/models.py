from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, index=True)
    role = Column(String, nullable=False, index=True)  # patient | doctor | admin
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    phone = Column(String, default="")
    age = Column(Integer, nullable=True)
    gender = Column(String, nullable=True)
    medical_history_json = Column(Text, default="[]")
    consent_ai_processing = Column(Boolean, default=True)
    consent_share_with_clinician = Column(Boolean, default=True)
    consent_location_emergency = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utcnow)

    doctor_profile = relationship("DoctorProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")


class Department(Base):
    __tablename__ = "departments"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    issue = Column(String, nullable=False)
    icon = Column(String, default="fa-stethoscope")


class DoctorProfile(Base):
    __tablename__ = "doctor_profiles"

    id = Column(String, primary_key=True, index=True)
    user_id = Column(String, ForeignKey("users.id"), unique=True, nullable=False)
    dept_id = Column(String, ForeignKey("departments.id"), nullable=False)
    speciality = Column(String, nullable=False)
    room = Column(String, nullable=False)
    rating = Column(Float, default=4.8)
    timing = Column(String, nullable=False)
    availability_status = Column(String, default="Available")  # Available | Consulting | Unavailable | On Leave

    user = relationship("User", back_populates="doctor_profile")
    department = relationship("Department")


class Service(Base):
    __tablename__ = "services"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    cost = Column(String, nullable=False)
    department_name = Column(String, default="General Medicine")


class Appointment(Base):
    __tablename__ = "appointments"

    id = Column(String, primary_key=True, index=True)
    patient_id = Column(String, nullable=False, index=True)
    patient_name = Column(String, nullable=False)
    age = Column(Integer, nullable=False)
    gender = Column(String, nullable=False)
    phone = Column(String, nullable=False)
    health_issue = Column(String, nullable=False)
    department_id = Column(String, ForeignKey("departments.id"), nullable=False)
    department_name = Column(String, nullable=False)
    doctor_id = Column(String, ForeignKey("doctor_profiles.id"), nullable=False)
    doctor_name = Column(String, nullable=False)
    date = Column(String, nullable=False)
    time = Column(String, nullable=False)
    status = Column(String, default="Pending")  # Pending | Approved | Completed | Cancelled | Rejected
    token_number = Column(Integer, nullable=True)
    queue_status = Column(String, default="Waiting")  # Waiting | In Consultation | Done | Cancelled
    estimated_wait_mins = Column(Integer, nullable=True)
    diagnosis = Column(Text, default="")
    prescription = Column(Text, default="")
    doctor_approved_note = Column(Text, default="")
    booked_via = Column(String, default="web")  # web | caremind_ai
    created_at = Column(DateTime, default=utcnow)


class BedResource(Base):
    __tablename__ = "bed_resources"

    id = Column(String, primary_key=True, index=True)
    ward = Column(String, nullable=False)
    bed_number = Column(String, nullable=False)
    bed_type = Column(String, nullable=False)  # General | ICU | Emergency
    status = Column(String, default="Available")  # Available | Occupied | Reserved | Cleaning
    assigned_note = Column(String, default="")
    updated_at = Column(DateTime, default=utcnow)


class PharmacyItem(Base):
    __tablename__ = "pharmacy_items"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, nullable=False)
    category = Column(String, nullable=False)
    stock_qty = Column(Integer, default=0)
    reorder_level = Column(Integer, default=20)
    unit = Column(String, default="packs")
    updated_at = Column(DateTime, default=utcnow)


class EmergencyRequest(Base):
    __tablename__ = "emergency_requests"

    id = Column(String, primary_key=True, index=True)
    patient_id = Column(String, nullable=True)
    patient_name = Column(String, nullable=False)
    phone = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    severity = Column(String, default="High")
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_shared = Column(Boolean, default=False)
    consent_confirmed = Column(Boolean, default=True)
    status = Column(String, default="Requested")  # Requested | Acknowledged | Dispatched | Resolved
    ambulance_status = Column(String, default="Simulated Dispatch: Preparing Unit")
    ambulance_lat = Column(Float, default=17.4415)
    ambulance_lng = Column(Float, default=78.3910)
    is_simulated = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utcnow)


class MedicalReport(Base):
    __tablename__ = "medical_reports"

    id = Column(String, primary_key=True, index=True)
    patient_id = Column(String, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String, nullable=False)
    filename = Column(String, nullable=False)
    file_type = Column(String, default="text/plain")
    raw_text = Column(Text, default="")
    extracted_metrics_json = Column(Text, default="[]")
    explanation = Column(Text, default="")
    shared_with_clinician = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utcnow)


class HealthMeasurement(Base):
    __tablename__ = "health_measurements"

    id = Column(String, primary_key=True, index=True)
    patient_id = Column(String, ForeignKey("users.id"), nullable=False, index=True)
    metric_type = Column(String, nullable=False)  # Heart Rate | Blood Pressure Systolic | SpO2 | Temperature | Blood Glucose
    value = Column(Float, nullable=False)
    unit = Column(String, nullable=False)
    notes = Column(String, default="")
    is_simulated = Column(Boolean, default=False)
    recorded_at = Column(DateTime, default=utcnow)


class MedicationReminder(Base):
    __tablename__ = "medication_reminders"

    id = Column(String, primary_key=True, index=True)
    patient_id = Column(String, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String, nullable=False)
    dosage_or_note = Column(String, default="")
    schedule_time = Column(String, nullable=False)
    reminder_type = Column(String, default="Medication")  # Medication | Follow-Up | Recovery Check-in
    status = Column(String, default="Scheduled")  # Scheduled | Taken | Missed | Delayed
    created_by = Column(String, default="patient")  # patient | caremind_ai | doctor
    created_at = Column(DateTime, default=utcnow)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(String, primary_key=True, index=True)
    user_id = Column(String, nullable=True, index=True)
    role_target = Column(String, default="patient")  # patient | doctor | admin | all
    title = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    category = Column(String, default="system")  # appointment | queue | emergency | reminder | stock
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utcnow)


class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id = Column(String, primary_key=True, index=True)
    user_id = Column(String, nullable=True, index=True)
    user_role = Column(String, default="guest")
    title = Column(String, default="New CareMind Conversation")
    language = Column(String, default="en")
    created_at = Column(DateTime, default=utcnow)


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(String, primary_key=True, index=True)
    session_id = Column(String, ForeignKey("chat_sessions.id"), nullable=False, index=True)
    sender = Column(String, nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    actions_json = Column(Text, default="[]")
    citations_json = Column(Text, default="[]")
    mode = Column(String, default="local_grounded_rag")
    created_at = Column(DateTime, default=utcnow)


class DoctorCopilotDraft(Base):
    __tablename__ = "doctor_copilot_drafts"

    id = Column(String, primary_key=True, index=True)
    appointment_id = Column(String, ForeignKey("appointments.id"), nullable=False, index=True)
    doctor_id = Column(String, ForeignKey("doctor_profiles.id"), nullable=False)
    history_summary = Column(Text, default="")
    consultation_note_draft = Column(Text, default="")
    followup_checklist_json = Column(Text, default="[]")
    allergy_alerts_json = Column(Text, default="[]")
    approved_by_doctor = Column(Boolean, default=False)
    approved_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow)


class HospitalKnowledgeDoc(Base):
    __tablename__ = "hospital_knowledge_docs"

    id = Column(String, primary_key=True, index=True)
    title = Column(String, nullable=False)
    category = Column(String, nullable=False)
    content = Column(Text, nullable=False)


class HospitalSetting(Base):
    __tablename__ = "hospital_settings"

    id = Column(String, primary_key=True, default="default")
    emergency_phone = Column(String, default="+1-800-555-0199")
    emergency_email = Column(String, default="emergency@smarthospital.com")
    address = Column(String, default="102 Medical Parkway, Suite A, Metro City")
    registration_fee = Column(String, default="$50.00")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String, primary_key=True, index=True)
    actor_id = Column(String, default="anonymous")
    actor_role = Column(String, default="guest")
    action = Column(String, nullable=False)
    target_type = Column(String, default="")
    target_id = Column(String, default="")
    details = Column(Text, default="")
    created_at = Column(DateTime, default=utcnow)
