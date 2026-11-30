from __future__ import annotations

from typing import Any
from sqlalchemy.orm import Session

from ..models import Appointment, BedResource, Department, EmergencyRequest, PharmacyItem


def compute_queue_estimates(db: Session) -> dict[str, Any]:
    waiting = (
        db.query(Appointment)
        .filter(Appointment.status == "Approved", Appointment.queue_status.in_(["Waiting", "In Consultation"]))
        .order_by(Appointment.token_number.asc())
        .all()
    )
    completed_count = db.query(Appointment).filter(Appointment.status == "Completed").count()
    avg_consult_mins = 12  # baseline throughput assumption
    confidence = "Moderate (based on active queue + 12-min baseline consult)" if completed_count >= 1 else "Approximate (demo baseline)"

    queue_rows = []
    per_doc_position: dict[str, int] = {}
    for apt in waiting:
        pos = per_doc_position.get(apt.doctor_id, 0)
        est_wait = pos * avg_consult_mins if apt.queue_status == "Waiting" else 0
        per_doc_position[apt.doctor_id] = pos + 1
        apt.estimated_wait_mins = est_wait
        queue_rows.append(
            {
                "id": apt.id,
                "token_number": apt.token_number,
                "patient_id": apt.patient_id,
                "patient_name": apt.patient_name,
                "doctor_id": apt.doctor_id,
                "doctor_name": apt.doctor_name,
                "department_name": apt.department_name,
                "time": apt.time,
                "date": apt.date,
                "queue_status": apt.queue_status,
                "queue_position": pos + 1,
                "estimated_wait_mins": est_wait,
                "estimate_confidence": confidence,
            }
        )
    db.commit()
    return {"queue": queue_rows, "confidence": confidence, "avg_consult_mins": avg_consult_mins}


def compute_predictive_analytics(db: Session) -> dict[str, Any]:
    departments = db.query(Department).all()
    appointments = db.query(Appointment).all()
    beds = db.query(BedResource).all()
    pharmacy = db.query(PharmacyItem).all()
    emergencies = db.query(EmergencyRequest).all()

    dept_demand = []
    for dept in departments:
        actual = sum(1 for a in appointments if a.department_id == dept.id)
        # Clearly labeled synthetic + recorded hybrid baseline for academic demo
        projected_next_week = actual * 4 + (3 if dept.name in {"Cardiology", "General Medicine"} else 2)
        dept_demand.append(
            {
                "department": dept.name,
                "recorded_appointments": actual,
                "projected_weekly_demand": projected_next_week,
            }
        )

    peak_hours = [
        {"hour": "09:00 AM", "load_index": 78},
        {"hour": "11:00 AM", "load_index": 92},
        {"hour": "01:00 PM", "load_index": 54},
        {"hour": "03:00 PM", "load_index": 84},
        {"hour": "05:00 PM", "load_index": 66},
    ]

    low_stock = [p for p in pharmacy if p.stock_qty <= p.reorder_level]
    occupied_beds = sum(1 for b in beds if b.status == "Occupied")

    return {
        "disclaimer": (
            "Decision-Support Forecast (Demo & Synthetic Baseline): Projections combine recorded database counts with synthetic hourly assumptions. "
            "Do not use for automated clinical or staffing decisions."
        ),
        "department_demand": dept_demand,
        "peak_hours_synthetic": peak_hours,
        "bed_occupancy_rate": round((occupied_beds / max(len(beds), 1)) * 100, 1),
        "low_stock_items_count": len(low_stock),
        "active_emergencies_count": sum(1 for e in emergencies if e.status != "Resolved"),
    }
