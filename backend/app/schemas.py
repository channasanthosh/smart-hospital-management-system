from __future__ import annotations

from typing import Any, List, Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str
    password: str
    role: Optional[str] = None


class RegisterPatientRequest(BaseModel):
    name: str
    email: str
    password: str
    phone: str = ""
    age: int = Field(ge=1, le=120)
    gender: str


class ConsentUpdateRequest(BaseModel):
    consent_ai_processing: Optional[bool] = None
    consent_share_with_clinician: Optional[bool] = None
    consent_location_emergency: Optional[bool] = None


class MedicalHistoryItemRequest(BaseModel):
    item: str


class AppointmentCreateRequest(BaseModel):
    patient_name: str
    age: int = Field(ge=1, le=120)
    gender: str
    phone: str
    health_issue: str
    department_id: str
    doctor_id: str
    date: str
    time: str
    booked_via: str = "web"


class AppointmentStatusUpdate(BaseModel):
    status: Optional[str] = None
    queue_status: Optional[str] = None
    diagnosis: Optional[str] = None
    prescription: Optional[str] = None
    date: Optional[str] = None
    time: Optional[str] = None


class DoctorCreateUpdate(BaseModel):
    name: str
    email: str
    password: Optional[str] = None
    dept_id: str
    speciality: str
    room: str
    timing: str
    rating: float = 4.8
    availability_status: str = "Available"


class DoctorAvailabilityUpdate(BaseModel):
    availability_status: str


class DepartmentCreateUpdate(BaseModel):
    name: str
    icon: str = "fa-stethoscope"
    issue: str
    description: str


class ServiceCreateUpdate(BaseModel):
    name: str
    description: str
    cost: str
    department_name: str = "General Medicine"


class EmergencySettingsUpdate(BaseModel):
    emergency_phone: str
    emergency_email: str
    address: Optional[str] = None


class BedUpdateRequest(BaseModel):
    status: str
    assigned_note: Optional[str] = ""


class PharmacyUpdateRequest(BaseModel):
    stock_qty: int = Field(ge=0)
    reorder_level: Optional[int] = None


class EmergencyCreateRequest(BaseModel):
    patient_name: str
    phone: str
    description: str
    severity: str = "High"
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_shared: bool = False
    consent_confirmed: bool = True


class EmergencyUpdateRequest(BaseModel):
    status: str
    ambulance_status: Optional[str] = None
    ambulance_lat: Optional[float] = None
    ambulance_lng: Optional[float] = None


class MeasurementCreateRequest(BaseModel):
    metric_type: str
    value: float
    unit: str
    notes: str = ""
    is_simulated: bool = False


class ReminderCreateRequest(BaseModel):
    title: str
    dosage_or_note: str = ""
    schedule_time: str
    reminder_type: str = "Medication"


class ReminderStatusUpdate(BaseModel):
    status: str


class ReportTextUploadRequest(BaseModel):
    title: str
    raw_text: str
    shared_with_clinician: bool = True


class ReportShareUpdate(BaseModel):
    shared_with_clinician: bool


class ChatMessageRequest(BaseModel):
    session_id: Optional[str] = None
    message: str
    language: str = "en"  # en | te | hi
    confirm_action: Optional[dict[str, Any]] = None


class CopilotApproveRequest(BaseModel):
    history_summary: str
    consultation_note_draft: str
    followup_checklist: List[str] = []
    diagnosis: Optional[str] = None
    prescription: Optional[str] = None
    followup_reminder_title: Optional[str] = None
    followup_reminder_time: Optional[str] = None


class CopilotAssistRequest(BaseModel):
    question: str
