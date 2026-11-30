from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from .auth import hash_password
from .models import (
    Appointment,
    BedResource,
    Department,
    DoctorProfile,
    HospitalKnowledgeDoc,
    HospitalSetting,
    HealthMeasurement,
    MedicalReport,
    MedicationReminder,
    Notification,
    PharmacyItem,
    Service,
    User,
)

DEFAULT_DEPARTMENTS = [
    {"id": "dept-1", "name": "Cardiology", "description": "Specialized care for heart and vascular disorders.", "issue": "heart problems", "icon": "fa-heartbeat"},
    {"id": "dept-2", "name": "Neurology", "description": "Diagnosis and treatment of brain, spine, and nerve conditions.", "issue": "brain and nerve issues", "icon": "fa-brain"},
    {"id": "dept-3", "name": "Orthopedics", "description": "Care for bone, joint, ligament, tendon, and muscle ailments.", "issue": "bone and joint problems", "icon": "fa-bone"},
    {"id": "dept-4", "name": "Dermatology", "description": "Expert medical and aesthetic care for skin, hair, and nails.", "issue": "skin problems", "icon": "fa-allergies"},
    {"id": "dept-5", "name": "Pediatrics", "description": "Comprehensive healthcare for infants, children, and adolescents.", "issue": "children health", "icon": "fa-baby"},
    {"id": "dept-6", "name": "Gynecology", "description": "Compassionate women's health, obstetric, and reproductive services.", "issue": "women health", "icon": "fa-venus"},
    {"id": "dept-7", "name": "ENT", "description": "Expert treatment for Ear, Nose, Throat, and head/neck issues.", "issue": "ear, nose, throat", "icon": "fa-deaf"},
    {"id": "dept-8", "name": "Ophthalmology", "description": "Advanced eye care, exams, vision correction, and surgeries.", "issue": "eye problems", "icon": "fa-eye"},
    {"id": "dept-9", "name": "Dentistry", "description": "Full-range preventative, restorative, and cosmetic dental services.", "issue": "dental problems", "icon": "fa-tooth"},
    {"id": "dept-10", "name": "General Medicine", "description": "Primary care for colds, flu, infections, and chronic diseases.", "issue": "fever, cold, common illness", "icon": "fa-stethoscope"},
]

DEFAULT_DOCTORS = [
    {"id": "doc-1", "name": "Dr. Sarah Jenkins", "email": "sarah@smarthospital.com", "password": "password123", "dept_id": "dept-1", "speciality": "Senior Cardiologist", "room": "301-A", "rating": 4.9, "timing": "09:00 AM - 01:00 PM", "availability_status": "Available"},
    {"id": "doc-2", "name": "Dr. Robert Chen", "email": "robert@smarthospital.com", "password": "password123", "dept_id": "dept-2", "speciality": "Neurosurgeon", "room": "402-B", "rating": 4.8, "timing": "10:00 AM - 03:00 PM", "availability_status": "Consulting"},
    {"id": "doc-3", "name": "Dr. Elena Rostova", "email": "elena@smarthospital.com", "password": "password123", "dept_id": "dept-3", "speciality": "Orthopedic Surgeon", "room": "205-A", "rating": 4.7, "timing": "08:30 AM - 12:30 PM", "availability_status": "Available"},
    {"id": "doc-4", "name": "Dr. Marcus Vance", "email": "marcus@smarthospital.com", "password": "password123", "dept_id": "dept-4", "speciality": "Consultant Dermatologist", "room": "112-C", "rating": 4.9, "timing": "02:00 PM - 06:00 PM", "availability_status": "Available"},
    {"id": "doc-5", "name": "Dr. Priya Patel", "email": "priya@smarthospital.com", "password": "password123", "dept_id": "dept-5", "speciality": "Consultant Pediatrician", "room": "210-B", "rating": 4.8, "timing": "09:00 AM - 02:00 PM", "availability_status": "Available"},
    {"id": "doc-6", "name": "Dr. Amina Yusuf", "email": "amina@smarthospital.com", "password": "password123", "dept_id": "dept-6", "speciality": "OB-GYN Specialist", "room": "108-A", "rating": 4.9, "timing": "11:00 AM - 04:00 PM", "availability_status": "Consulting"},
    {"id": "doc-7", "name": "Dr. David Kovic", "email": "david@smarthospital.com", "password": "password123", "dept_id": "dept-7", "speciality": "ENT Consultant", "room": "314-B", "rating": 4.6, "timing": "01:00 PM - 05:00 PM", "availability_status": "Available"},
    {"id": "doc-8", "name": "Dr. Lisa Wong", "email": "lisa@smarthospital.com", "password": "password123", "dept_id": "dept-8", "speciality": "Refractive Eye Specialist", "room": "220-C", "rating": 4.8, "timing": "10:00 AM - 02:00 PM", "availability_status": "Available"},
    {"id": "doc-9", "name": "Dr. Thomas Miller", "email": "thomas@smarthospital.com", "password": "password123", "dept_id": "dept-9", "speciality": "Orthodontist", "room": "101-A", "rating": 4.7, "timing": "09:00 AM - 05:00 PM", "availability_status": "Unavailable"},
    {"id": "doc-10", "name": "Dr. John Doe", "email": "john@smarthospital.com", "password": "password123", "dept_id": "dept-10", "speciality": "General Practitioner", "room": "201-B", "rating": 4.9, "timing": "08:00 AM - 08:00 PM", "availability_status": "Available"},
]

DEFAULT_SERVICES = [
    {"id": "srv-1", "name": "24/7 Emergency Care", "description": "Trauma treatments, critical response, and ambulance service.", "cost": "$250", "department_name": "Emergency"},
    {"id": "srv-2", "name": "Cardiovascular Care", "description": "Advanced heart screenings, diagnostics, and surgeries.", "cost": "$150", "department_name": "Cardiology"},
    {"id": "srv-3", "name": "Neurological Testing", "description": "Comprehensive brain, nerve, and spine assessments.", "cost": "$200", "department_name": "Neurology"},
    {"id": "srv-4", "name": "Pediatric Wellness Checks", "description": "Routine health checkups, immunizations, and growth monitoring.", "cost": "$80", "department_name": "Pediatrics"},
    {"id": "srv-5", "name": "Diagnostics & Imaging", "description": "High-resolution MRI, CT scan, X-Ray, and lab tests.", "cost": "$120", "department_name": "General Medicine"},
    {"id": "srv-6", "name": "Dental Procedures", "description": "Root canal treatments, extractions, braces, and whitening.", "cost": "$90", "department_name": "Dentistry"},
]

DEFAULT_KNOWLEDGE_DOCS = [
    {
        "id": "kb-1",
        "title": "Hospital Location & Visiting Hours",
        "category": "general",
        "content": "SmartCare AI Hospital (Smart Clinical Hospital) is located at 102 Medical Parkway, Suite A, Metro City. Emergency services operate 24/7. Outpatient Department (OPD) hours are Monday-Friday 08:00 AM - 08:00 PM, Saturday 09:00 AM - 04:00 PM, and Sunday Emergencies Only. General visiting hours for inpatient wards are 10:00 AM - 12:30 PM and 04:00 PM - 07:30 PM.",
    },
    {
        "id": "kb-2",
        "title": "Emergency & Ambulance Helpline Policy",
        "category": "emergency",
        "content": "For life-threatening symptoms such as severe chest pain, difficulty breathing, sudden weakness/numbness, uncontrolled bleeding, or loss of consciousness, call +1-800-555-0199 immediately or trigger an Emergency SOS request in SmartCare AI. Location sharing is strictly optional and requires patient consent.",
    },
    {
        "id": "kb-3",
        "title": "Appointment Booking & Cancellation Policy",
        "category": "appointments",
        "content": "Patients can book appointments directly or via CareMind AI after selecting a specialist and available time slot. Registration fee is $50.00. Approved appointments receive a queue token number and approximate wait-time estimate. Cancellations or reschedules are free up to 2 hours before the slot.",
    },
    {
        "id": "kb-4",
        "title": "Medical Report Upload & AI Explanation Policy",
        "category": "reports",
        "content": "Patients may upload PDF, text, or image lab reports in the Smart Patient Dashboard. CareMind AI extracts test values and reference ranges for plain-language educational explanation only. AI explanations are not a diagnosis and never replace physician evaluation.",
    },
    {
        "id": "kb-5",
        "title": "Privacy, Consent & Clinical Safety",
        "category": "safety",
        "content": "Patient health records, reports, and chat history are protected by role-based access control. Patients control consent for AI processing, clinician sharing, and emergency location sharing. All Doctor Copilot drafts require explicit clinician review and approval before entering official clinical records.",
    },
]


def seed_database(db: Session) -> None:
    if db.query(Department).count() == 0:
        for dept in DEFAULT_DEPARTMENTS:
            db.add(Department(**dept))

    if not db.query(HospitalSetting).filter(HospitalSetting.id == "default").first():
        db.add(HospitalSetting(id="default"))

    if db.query(Service).count() == 0:
        for srv in DEFAULT_SERVICES:
            db.add(Service(**srv))

    if db.query(HospitalKnowledgeDoc).count() == 0:
        for doc in DEFAULT_KNOWLEDGE_DOCS:
            db.add(HospitalKnowledgeDoc(**doc))

    if db.query(User).count() == 0:
        # Admin
        db.add(
            User(
                id="admin-1",
                role="admin",
                name="Administrator Team",
                email="admin@smarthospital.com",
                password_hash=hash_password("admin123"),
                phone="+1-800-555-0199",
            )
        )
        # Patients
        db.add(
            User(
                id="pat-1",
                role="patient",
                name="Mark Harrison",
                email="mark@gmail.com",
                password_hash=hash_password("password123"),
                phone="555-0144",
                age=34,
                gender="Male",
                medical_history_json=json.dumps(["Mild Asthma", "Penicillin Allergy"]),
                consent_ai_processing=True,
                consent_share_with_clinician=True,
                consent_location_emergency=True,
            )
        )
        db.add(
            User(
                id="pat-2",
                role="patient",
                name="Jane Smith",
                email="jane@gmail.com",
                password_hash=hash_password("password123"),
                phone="555-0182",
                age=29,
                gender="Female",
                medical_history_json=json.dumps(["Seasonal Allergic Rhinitis"]),
                consent_ai_processing=True,
                consent_share_with_clinician=True,
                consent_location_emergency=False,
            )
        )
        # Doctors
        for d in DEFAULT_DOCTORS:
            user_id = f"user-{d['id']}"
            db.add(
                User(
                    id=user_id,
                    role="doctor",
                    name=d["name"],
                    email=d["email"],
                    password_hash=hash_password(d["password"]),
                    phone="555-0100",
                )
            )
            db.add(
                DoctorProfile(
                    id=d["id"],
                    user_id=user_id,
                    dept_id=d["dept_id"],
                    speciality=d["speciality"],
                    room=d["room"],
                    rating=d["rating"],
                    timing=d["timing"],
                    availability_status=d["availability_status"],
                )
            )

    db.flush()

    if db.query(Appointment).count() == 0:
        today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        db.add_all(
            [
                Appointment(
                    id="apt-101",
                    patient_id="pat-1",
                    patient_name="Mark Harrison",
                    age=34,
                    gender="Male",
                    phone="555-0144",
                    health_issue="heart problems",
                    department_id="dept-1",
                    department_name="Cardiology",
                    doctor_id="doc-1",
                    doctor_name="Dr. Sarah Jenkins",
                    date=today_str,
                    time="10:30 AM",
                    status="Completed",
                    token_number=101,
                    queue_status="Done",
                    estimated_wait_mins=0,
                    diagnosis="Slight tachycardia under exertion",
                    prescription="Atenolol 25mg once daily. Avoid excessive caffeine. Follow up in 4 weeks.",
                    doctor_approved_note="Reviewed ECG & exertion symptoms. Safe for outpatient follow-up.",
                    booked_via="web",
                ),
                Appointment(
                    id="apt-102",
                    patient_id="pat-2",
                    patient_name="Jane Smith",
                    age=29,
                    gender="Female",
                    phone="555-0182",
                    health_issue="skin problems",
                    department_id="dept-4",
                    department_name="Dermatology",
                    doctor_id="doc-4",
                    doctor_name="Dr. Marcus Vance",
                    date=today_str,
                    time="03:00 PM",
                    status="Approved",
                    token_number=102,
                    queue_status="Waiting",
                    estimated_wait_mins=15,
                    diagnosis="",
                    prescription="",
                    booked_via="web",
                ),
                Appointment(
                    id="apt-103",
                    patient_id="pat-1",
                    patient_name="Mark Harrison",
                    age=34,
                    gender="Male",
                    phone="555-0144",
                    health_issue="fever, cold, common illness",
                    department_id="dept-10",
                    department_name="General Medicine",
                    doctor_id="doc-10",
                    doctor_name="Dr. John Doe",
                    date=today_str,
                    time="11:30 AM",
                    status="Approved",
                    token_number=103,
                    queue_status="Waiting",
                    estimated_wait_mins=12,
                    diagnosis="",
                    prescription="",
                    booked_via="caremind_ai",
                ),
            ]
        )

    if db.query(BedResource).count() == 0:
        beds = [
            ("ICU-A", "ICU-101", "ICU", "Occupied", "Post-cardiac monitoring (Demo)"),
            ("ICU-A", "ICU-102", "ICU", "Available", ""),
            ("ICU-A", "ICU-103", "ICU", "Reserved", "Scheduled surgical recovery"),
            ("ICU-A", "ICU-104", "ICU", "Cleaning", "Sanitization in progress"),
            ("ER-Bay", "ER-01", "Emergency", "Occupied", "Trauma observation (Demo)"),
            ("ER-Bay", "ER-02", "Emergency", "Available", ""),
            ("ER-Bay", "ER-03", "Emergency", "Available", ""),
            ("Ward-B", "B-201", "General", "Occupied", "Inpatient care (Demo)"),
            ("Ward-B", "B-202", "General", "Available", ""),
            ("Ward-B", "B-203", "General", "Available", ""),
            ("Ward-B", "B-204", "General", "Reserved", "Admission pending"),
            ("Ward-C", "C-301", "General", "Available", ""),
        ]
        for idx, (ward, num, btype, status, note) in enumerate(beds, start=1):
            db.add(
                BedResource(
                    id=f"bed-{idx}",
                    ward=ward,
                    bed_number=num,
                    bed_type=btype,
                    status=status,
                    assigned_note=note,
                )
            )

    if db.query(PharmacyItem).count() == 0:
        items = [
            ("ph-1", "Atenolol 25mg", "Cardiology", 140, 30, "strips"),
            ("ph-2", "Amoxicillin 500mg", "Antibiotics", 18, 25, "boxes"),
            ("ph-3", "Paracetamol 500mg", "Analgesics", 320, 50, "strips"),
            ("ph-4", "Salbutamol Inhaler", "Respiratory", 12, 20, "units"),
            ("ph-5", "Normal Saline 500ml", "Emergency IV", 85, 25, "bottles"),
            ("ph-6", "Insulin Glargine", "Endocrinology", 14, 15, "pens"),
            ("ph-7", "Atorvastatin 20mg", "Cardiology", 95, 25, "strips"),
            ("ph-8", "Epinephrine Auto-Injector", "Emergency", 9, 10, "units"),
        ]
        for pid, name, cat, qty, reorder, unit in items:
            db.add(PharmacyItem(id=pid, name=name, category=cat, stock_qty=qty, reorder_level=reorder, unit=unit))

    if db.query(HealthMeasurement).count() == 0:
        now = datetime.now(timezone.utc)
        sample_metrics = [
            ("Heart Rate", 76.0, "bpm", "Resting morning check", 5),
            ("Heart Rate", 82.0, "bpm", "Post-walk check", 3),
            ("Heart Rate", 74.0, "bpm", "Resting evening check", 1),
            ("Blood Pressure Systolic", 124.0, "mmHg", "Baseline check", 5),
            ("Blood Pressure Systolic", 128.0, "mmHg", "Midweek check", 3),
            ("Blood Pressure Systolic", 120.0, "mmHg", "Latest check", 1),
            ("SpO2", 98.0, "%", "Pulse oximeter reading", 3),
            ("SpO2", 99.0, "%", "Latest reading", 1),
        ]
        for idx, (mtype, val, unit, notes, days_ago) in enumerate(sample_metrics, start=1):
            db.add(
                HealthMeasurement(
                    id=f"meas-{idx}",
                    patient_id="pat-1",
                    metric_type=mtype,
                    value=val,
                    unit=unit,
                    notes=notes,
                    is_simulated=False,
                    recorded_at=now - timedelta(days=days_ago),
                )
            )

    if db.query(MedicationReminder).count() == 0:
        db.add_all(
            [
                MedicationReminder(
                    id="rem-1",
                    patient_id="pat-1",
                    title="Atenolol 25mg",
                    dosage_or_note="1 tablet after breakfast",
                    schedule_time="08:30 AM",
                    reminder_type="Medication",
                    status="Taken",
                    created_by="doctor",
                ),
                MedicationReminder(
                    id="rem-2",
                    patient_id="pat-1",
                    title="Cardiology Follow-Up & ECG Check",
                    dosage_or_note="Bring latest blood pressure log",
                    schedule_time="10:30 AM (Next Week)",
                    reminder_type="Follow-Up",
                    status="Scheduled",
                    created_by="patient",
                ),
            ]
        )

    if db.query(MedicalReport).count() == 0:
        sample_metrics = [
            {"test": "Hemoglobin", "value": 14.2, "unit": "g/dL", "reference_range": "13.5 - 17.5", "status": "Normal"},
            {"test": "Fasting Glucose", "value": 108.0, "unit": "mg/dL", "reference_range": "70 - 99", "status": "High"},
            {"test": "Total Cholesterol", "value": 192.0, "unit": "mg/dL", "reference_range": "< 200", "status": "Normal"},
            {"test": "TSH", "value": 2.4, "unit": "mIU/L", "reference_range": "0.4 - 4.0", "status": "Normal"},
        ]
        db.add(
            MedicalReport(
                id="rep-1",
                patient_id="pat-1",
                title="Annual Metabolic & CBC Panel (Sample)",
                filename="sample_cbc_metabolic.txt",
                file_type="text/plain",
                raw_text="Hemoglobin: 14.2 g/dL (Ref: 13.5 - 17.5)\nFasting Glucose: 108 mg/dL (Ref: 70 - 99)\nTotal Cholesterol: 192 mg/dL (Ref: <200)\nTSH: 2.4 mIU/L (Ref: 0.4 - 4.0)",
                extracted_metrics_json=json.dumps(sample_metrics),
                explanation=(
                    "Summary (Informational Only — Not a Medical Diagnosis): "
                    "Hemoglobin (14.2 g/dL), Total Cholesterol (192 mg/dL), and TSH (2.4 mIU/L) fall within the supplied laboratory reference ranges. "
                    "Fasting Glucose (108 mg/dL) is mildly above the supplied 70–99 mg/dL reference range. Please discuss this value with your clinician, as fasting status and clinical context matter."
                ),
                shared_with_clinician=True,
            )
        )

    if db.query(Notification).count() == 0:
        db.add_all(
            [
                Notification(
                    id="notif-1",
                    user_id="pat-1",
                    role_target="patient",
                    title="Queue Token #103 Assigned",
                    message="Your General Medicine appointment with Dr. John Doe has token #103 (approx. 12 mins wait).",
                    category="queue",
                ),
                Notification(
                    id="notif-2",
                    user_id=None,
                    role_target="admin",
                    title="Low Pharmacy Stock Alert",
                    message="Amoxicillin 500mg (18 boxes), Salbutamol Inhaler (12 units), and Epinephrine Auto-Injector (9 units) are below reorder thresholds.",
                    category="stock",
                ),
            ]
        )

    db.commit()
