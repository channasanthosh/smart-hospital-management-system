from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from ..auth import get_current_user, get_optional_user, hash_password, require_roles
from ..database import get_db
from ..models import (
    AuditLog,
    BedResource,
    Department,
    DoctorProfile,
    EmergencyRequest,
    HospitalSetting,
    PharmacyItem,
    Service,
    User,
)
from ..schemas import (
    BedUpdateRequest,
    DepartmentCreateUpdate,
    DoctorCreateUpdate,
    EmergencyCreateRequest,
    EmergencySettingsUpdate,
    EmergencyUpdateRequest,
    PharmacyUpdateRequest,
    ServiceCreateUpdate,
)
from ..services.analytics import compute_predictive_analytics, compute_queue_estimates
from ..services.audit import create_notification, log_audit
from ..services.iot_simulator import iot_simulator
from ..services.realtime import ws_manager

router = APIRouter(prefix="/api/ops", tags=["operations"])


@router.get("/queue")
def get_live_queue(db: Session = Depends(get_db)):
    return compute_queue_estimates(db)


@router.get("/live-board")
def get_live_board_summary(db: Session = Depends(get_db)):
    queue_info = compute_queue_estimates(db)
    beds = db.query(BedResource).all()
    docs = (
        db.query(DoctorProfile, User, Department)
        .join(User, DoctorProfile.user_id == User.id)
        .join(Department, DoctorProfile.dept_id == Department.id)
        .all()
    )
    active_emergencies = db.query(EmergencyRequest).filter(EmergencyRequest.status != "Resolved").count()
    bed_counts = {
        "Available": sum(1 for b in beds if b.status == "Available"),
        "Occupied": sum(1 for b in beds if b.status == "Occupied"),
        "Reserved": sum(1 for b in beds if b.status == "Reserved"),
        "Cleaning": sum(1 for b in beds if b.status == "Cleaning"),
        "total": len(beds),
    }
    return {
        "queue": [
            {
                "id": q["id"],
                "token_number": q["token_number"],
                "department_name": q["department_name"],
                "doctor_name": q["doctor_name"],
                "queue_status": q["queue_status"],
                "queue_position": q["queue_position"],
                "estimated_wait_mins": q["estimated_wait_mins"],
            }
            for q in queue_info["queue"]
        ],
        "confidence": queue_info["confidence"],
        "doctors": [
            {
                "id": p.id,
                "name": u.name,
                "department_name": dept.name,
                "room": p.room,
                "availability_status": p.availability_status,
            }
            for p, u, dept in docs
        ],
        "bed_counts": bed_counts,
        "beds_demo_label": "Demo Simulation / Staff-Driven Updates",
        "active_emergencies_count": active_emergencies,
    }


@router.get("/beds")
def list_beds(db: Session = Depends(get_db)):
    beds = db.query(BedResource).all()
    return {
        "is_demo_data": True,
        "beds": [
            {
                "id": b.id,
                "ward": b.ward,
                "bed_number": b.bed_number,
                "bed_type": b.bed_type,
                "status": b.status,
                "assigned_note": b.assigned_note,
                "updated_at": b.updated_at.isoformat() if b.updated_at else None,
            }
            for b in beds
        ],
    }


@router.patch("/beds/{bed_id}")
async def update_bed(
    bed_id: str,
    payload: BedUpdateRequest,
    user: User = Depends(require_roles("admin", "doctor")),
    db: Session = Depends(get_db),
):
    bed = db.query(BedResource).filter(BedResource.id == bed_id).first()
    if not bed:
        raise HTTPException(status_code=404, detail="Bed not found")
    bed.status = payload.status
    bed.assigned_note = payload.assigned_note or ""
    bed.updated_at = datetime.now(timezone.utc)
    log_audit(db, user.id, user.role, "update_bed", "bed", bed.id, f"{bed.bed_number} -> {bed.status}")
    db.commit()
    await ws_manager.broadcast("bed_updated", {"id": bed.id, "bed_number": bed.bed_number, "status": bed.status, "assigned_note": bed.assigned_note})
    return {"bed": {"id": bed.id, "status": bed.status, "assigned_note": bed.assigned_note}}


@router.get("/pharmacy")
def list_pharmacy(user: User = Depends(require_roles("admin", "doctor")), db: Session = Depends(get_db)):
    items = db.query(PharmacyItem).all()
    return {
        "items": [
            {
                "id": i.id,
                "name": i.name,
                "category": i.category,
                "stock_qty": i.stock_qty,
                "reorder_level": i.reorder_level,
                "unit": i.unit,
                "low_stock": i.stock_qty <= i.reorder_level,
            }
            for i in items
        ]
    }


@router.patch("/pharmacy/{item_id}")
async def update_pharmacy(
    item_id: str,
    payload: PharmacyUpdateRequest,
    user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    item = db.query(PharmacyItem).filter(PharmacyItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Pharmacy item not found")
    item.stock_qty = payload.stock_qty
    if payload.reorder_level is not None:
        item.reorder_level = payload.reorder_level
    item.updated_at = datetime.now(timezone.utc)
    if item.stock_qty <= item.reorder_level:
        create_notification(
            db,
            title=f"Low Stock: {item.name}",
            message=f"{item.name} is at {item.stock_qty} {item.unit} (reorder threshold: {item.reorder_level}).",
            role_target="admin",
            category="stock",
        )
    db.commit()
    await ws_manager.broadcast("pharmacy_updated", {"id": item.id, "stock_qty": item.stock_qty, "low_stock": item.stock_qty <= item.reorder_level})
    return {"item": {"id": item.id, "stock_qty": item.stock_qty, "low_stock": item.stock_qty <= item.reorder_level}}


@router.get("/emergencies")
def list_emergencies(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role in {"admin", "doctor"}:
        rows = db.query(EmergencyRequest).order_by(EmergencyRequest.created_at.desc()).all()
    else:
        rows = db.query(EmergencyRequest).filter(EmergencyRequest.patient_id == user.id).order_by(EmergencyRequest.created_at.desc()).all()
    return {
        "emergencies": [
            {
                "id": e.id,
                "patient_id": e.patient_id,
                "patient_name": e.patient_name,
                "phone": e.phone,
                "description": e.description,
                "severity": e.severity,
                "latitude": e.latitude,
                "longitude": e.longitude,
                "location_shared": e.location_shared,
                "status": e.status,
                "ambulance_status": e.ambulance_status,
                "ambulance_lat": e.ambulance_lat,
                "ambulance_lng": e.ambulance_lng,
                "is_simulated": e.is_simulated,
                "created_at": e.created_at.isoformat() if e.created_at else None,
            }
            for e in rows
        ]
    }


@router.post("/emergencies", status_code=status.HTTP_201_CREATED)
async def create_emergency(
    payload: EmergencyCreateRequest,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    if not payload.consent_confirmed:
        raise HTTPException(status_code=400, detail="Explicit confirmation is required to trigger an SOS request")
    lat = payload.latitude if payload.location_shared else None
    lng = payload.longitude if payload.location_shared else None
    emg = EmergencyRequest(
        id=f"sos-{uuid.uuid4().hex[:6]}",
        patient_id=user.id if user else None,
        patient_name=payload.patient_name,
        phone=payload.phone,
        description=payload.description,
        severity=payload.severity,
        latitude=lat,
        longitude=lng,
        location_shared=payload.location_shared,
        consent_confirmed=True,
        status="Requested",
        ambulance_status="SIMULATED DISPATCH: Standby at Hospital Bay",
        ambulance_lat=17.4415,
        ambulance_lng=78.3910,
        is_simulated=True,
    )
    db.add(emg)
    create_notification(
        db,
        title=f"EMERGENCY SOS ({emg.id})",
        message=f"{emg.patient_name} ({emg.phone}) reported: {emg.description}",
        role_target="admin",
        category="emergency",
    )
    log_audit(db, user.id if user else "guest", user.role if user else "guest", "create_emergency_sos", "emergency", emg.id)
    db.commit()
    data = {
        "id": emg.id,
        "patient_name": emg.patient_name,
        "phone": emg.phone,
        "description": emg.description,
        "severity": emg.severity,
        "status": emg.status,
        "ambulance_status": emg.ambulance_status,
        "ambulance_lat": emg.ambulance_lat,
        "ambulance_lng": emg.ambulance_lng,
        "latitude": emg.latitude,
        "longitude": emg.longitude,
        "location_shared": emg.location_shared,
        "is_simulated": emg.is_simulated,
    }
    await ws_manager.broadcast("emergency_created", data)
    return {"emergency": data}


@router.patch("/emergencies/{emg_id}")
async def update_emergency(
    emg_id: str,
    payload: EmergencyUpdateRequest,
    user: User = Depends(require_roles("admin", "doctor")),
    db: Session = Depends(get_db),
):
    emg = db.query(EmergencyRequest).filter(EmergencyRequest.id == emg_id).first()
    if not emg:
        raise HTTPException(status_code=404, detail="Emergency case not found")
    emg.status = payload.status
    if payload.ambulance_status:
        emg.ambulance_status = payload.ambulance_status
    if payload.ambulance_lat is not None:
        emg.ambulance_lat = payload.ambulance_lat
    if payload.ambulance_lng is not None:
        emg.ambulance_lng = payload.ambulance_lng

    if emg.patient_id:
        create_notification(
            db,
            title=f"Emergency Case {emg.id}: {emg.status}",
            message=emg.ambulance_status,
            role_target="patient",
            user_id=emg.patient_id,
            category="emergency",
        )
    log_audit(db, user.id, user.role, "update_emergency", "emergency", emg.id, f"status={emg.status}")
    db.commit()
    await ws_manager.broadcast("emergency_updated", {"id": emg.id, "status": emg.status, "ambulance_status": emg.ambulance_status, "ambulance_lat": emg.ambulance_lat, "ambulance_lng": emg.ambulance_lng})
    return {"emergency": {"id": emg.id, "status": emg.status, "ambulance_status": emg.ambulance_status}}


@router.get("/iot/reading")
async def get_simulated_iot_reading(
    patient_id: str = "pat-1",
    patient_name: str = "Mark Harrison",
    db: Session = Depends(get_db),
):
    reading = iot_simulator.generate_reading(patient_id=patient_id, patient_name=patient_name)
    if reading["alerts"]:
        await ws_manager.broadcast("vitals_tick", reading)
    return reading


@router.post("/iot/scenario")
async def set_iot_scenario(
    scenario: str = Query("normal"),
    patient_id: str = Query("pat-1"),
    patient_name: str = Query("Mark Harrison"),
    user: User = Depends(require_roles("admin", "doctor")),
    db: Session = Depends(get_db),
):
    if scenario not in {"normal", "tachycardia", "hypoxia", "fever"}:
        raise HTTPException(status_code=400, detail="Unsupported demo scenario")
    iot_simulator.scenario = scenario
    reading = iot_simulator.generate_reading(patient_id=patient_id, patient_name=patient_name)
    if reading["alerts"]:
        create_notification(
            db,
            title=f"[SIMULATED IOT ALERT] {patient_name} — {scenario.upper()}",
            message=" | ".join(reading["alerts"]),
            role_target="admin",
            category="iot_sim",
        )
        create_notification(
            db,
            title=f"[SIMULATED IOT ALERT] {patient_name} — {scenario.upper()}",
            message=" | ".join(reading["alerts"]),
            role_target="doctor",
            category="iot_sim",
        )
        log_audit(db, user.id, user.role, "iot_simulated_alert", "iot_sim", scenario, " | ".join(reading["alerts"]))
        db.commit()
        await ws_manager.broadcast("notification_created", {"title": f"SIMULATED IOT ALERT: {scenario}"})
    await ws_manager.broadcast("vitals_tick", reading)
    return reading


@router.post("/iot/thresholds")
async def update_iot_thresholds(
    heart_rate_max: int = Query(110, ge=80, le=200),
    spo2_min: int = Query(92, ge=70, le=99),
    temp_max: float = Query(38.0, ge=36.5, le=41.5),
    user: User = Depends(require_roles("admin", "doctor")),
):
    iot_simulator.thresholds["heart_rate_max"] = heart_rate_max
    iot_simulator.thresholds["spo2_min"] = spo2_min
    iot_simulator.thresholds["temp_max"] = temp_max
    reading = iot_simulator.generate_reading()
    await ws_manager.broadcast("vitals_tick", reading)
    return reading


@router.get("/analytics")
def get_analytics(user: User = Depends(require_roles("admin", "doctor")), db: Session = Depends(get_db)):
    return compute_predictive_analytics(db)


@router.get("/admin/patients")
def list_patients(user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    pts = db.query(User).filter(User.role == "patient").all()
    return {
        "patients": [
            {
                "id": p.id,
                "name": p.name,
                "email": p.email,
                "phone": p.phone,
                "age": p.age,
                "gender": p.gender,
                "medical_history": json.loads(p.medical_history_json or "[]"),
            }
            for p in pts
        ]
    }


@router.get("/admin/audit-logs")
def list_audit_logs(user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(50).all()
    return {
        "logs": [
            {
                "id": l.id,
                "actor_id": l.actor_id,
                "actor_role": l.actor_role,
                "action": l.action,
                "target_type": l.target_type,
                "target_id": l.target_id,
                "details": l.details,
                "created_at": l.created_at.isoformat() if l.created_at else None,
            }
            for l in logs
        ]
    }


# --- ADMIN CRUD: DOCTORS, DEPARTMENTS, SERVICES, SETTINGS ---
@router.post("/admin/doctors", status_code=status.HTTP_201_CREATED)
def create_doctor(payload: DoctorCreateUpdate, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    doc_id = f"doc-{uuid.uuid4().hex[:6]}"
    user_id = f"user-{doc_id}"
    doc_user = User(
        id=user_id,
        role="doctor",
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(payload.password or "password123"),
        phone="555-0100",
    )
    prof = DoctorProfile(
        id=doc_id,
        user_id=user_id,
        dept_id=payload.dept_id,
        speciality=payload.speciality,
        room=payload.room,
        timing=payload.timing,
        rating=payload.rating,
        availability_status=payload.availability_status,
    )
    db.add_all([doc_user, prof])
    log_audit(db, user.id, "admin", "create_doctor", "doctor", doc_id, doc_user.name)
    db.commit()
    return {"id": doc_id}


@router.put("/admin/doctors/{doc_id}")
def update_doctor(doc_id: str, payload: DoctorCreateUpdate, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    prof = db.query(DoctorProfile).filter(DoctorProfile.id == doc_id).first()
    if not prof:
        raise HTTPException(status_code=404, detail="Doctor not found")
    doc_user = db.query(User).filter(User.id == prof.user_id).first()
    if doc_user:
        doc_user.name = payload.name.strip()
        doc_user.email = payload.email.strip().lower()
        if payload.password:
            doc_user.password_hash = hash_password(payload.password)
    prof.dept_id = payload.dept_id
    prof.speciality = payload.speciality
    prof.room = payload.room
    prof.timing = payload.timing
    prof.rating = payload.rating
    prof.availability_status = payload.availability_status
    db.commit()
    return {"ok": True}


@router.delete("/admin/doctors/{doc_id}")
def delete_doctor(doc_id: str, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    prof = db.query(DoctorProfile).filter(DoctorProfile.id == doc_id).first()
    if not prof:
        raise HTTPException(status_code=404, detail="Doctor not found")
    doc_user = db.query(User).filter(User.id == prof.user_id).first()
    db.delete(prof)
    if doc_user:
        db.delete(doc_user)
    db.commit()
    return {"ok": True}


@router.post("/admin/departments", status_code=status.HTTP_201_CREATED)
def create_department(payload: DepartmentCreateUpdate, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    dept = Department(id=f"dept-{uuid.uuid4().hex[:6]}", **payload.model_dump())
    db.add(dept)
    db.commit()
    return {"id": dept.id}


@router.put("/admin/departments/{dept_id}")
def update_department(dept_id: str, payload: DepartmentCreateUpdate, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    dept = db.query(Department).filter(Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    for k, v in payload.model_dump().items():
        setattr(dept, k, v)
    db.commit()
    return {"ok": True}


@router.delete("/admin/departments/{dept_id}")
def delete_department(dept_id: str, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    dept = db.query(Department).filter(Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    db.delete(dept)
    db.commit()
    return {"ok": True}


@router.post("/admin/services", status_code=status.HTTP_201_CREATED)
def create_service(payload: ServiceCreateUpdate, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    srv = Service(id=f"srv-{uuid.uuid4().hex[:6]}", **payload.model_dump())
    db.add(srv)
    db.commit()
    return {"id": srv.id}


@router.put("/admin/services/{srv_id}")
def update_service(srv_id: str, payload: ServiceCreateUpdate, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    srv = db.query(Service).filter(Service.id == srv_id).first()
    if not srv:
        raise HTTPException(status_code=404, detail="Service not found")
    for k, v in payload.model_dump().items():
        setattr(srv, k, v)
    db.commit()
    return {"ok": True}


@router.delete("/admin/services/{srv_id}")
def delete_service(srv_id: str, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    srv = db.query(Service).filter(Service.id == srv_id).first()
    if not srv:
        raise HTTPException(status_code=404, detail="Service not found")
    db.delete(srv)
    db.commit()
    return {"ok": True}


@router.put("/admin/settings")
def update_settings(payload: EmergencySettingsUpdate, user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    setting = db.query(HospitalSetting).filter(HospitalSetting.id == "default").first()
    if not setting:
        setting = HospitalSetting(id="default")
        db.add(setting)
    setting.emergency_phone = payload.emergency_phone
    setting.emergency_email = payload.emergency_email
    if payload.address:
        setting.address = payload.address
    db.commit()
    return {"ok": True}
