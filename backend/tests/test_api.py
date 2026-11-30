from __future__ import annotations

import json
import os
import sys
from pathlib import Path

os.environ["DATABASE_URL"] = "sqlite:///./test_smartcare.db"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient
from app.database import engine
from app.main import app


def run_tests():
    db_file = Path("test_smartcare.db")
    if db_file.exists():
        db_file.unlink()

    with TestClient(app) as client:
        # 1. Health, Public Overview, Live Board
        assert client.get("/api/health").status_code == 200
        overview = client.get("/api/public/overview").json()
        assert len(overview["departments"]) == 10
        assert len(overview["doctors"]) == 10
        assert len(overview["services"]) == 6

        board = client.get("/api/ops/live-board").json()
        assert "queue" in board and "doctors" in board and "bed_counts" in board

        # 2. Auth Login (All Roles + Error States)
        bad_login = client.post("/api/auth/login", json={"email": "mark@gmail.com", "password": "wrong", "role": "patient"})
        assert bad_login.status_code == 401

        pt_login = client.post("/api/auth/login", json={"email": "mark@gmail.com", "password": "password123", "role": "patient"})
        assert pt_login.status_code == 200
        pt_headers = {"Authorization": f"Bearer {pt_login.json()['access_token']}"}

        doc_login = client.post("/api/auth/login", json={"email": "sarah@smarthospital.com", "password": "password123", "role": "doctor"})
        assert doc_login.status_code == 200
        doc_headers = {"Authorization": f"Bearer {doc_login.json()['access_token']}"}

        adm_login = client.post("/api/auth/login", json={"email": "admin@smarthospital.com", "password": "admin123", "role": "admin"})
        assert adm_login.status_code == 200
        adm_headers = {"Authorization": f"Bearer {adm_login.json()['access_token']}"}

        # 3. RBAC check
        assert client.get("/api/ops/admin/patients", headers=pt_headers).status_code == 403

        # 4. CareMind AI actions + Multilingual
        chat_doc = client.post("/api/chat/message", json={"message": "I need a dermatologist", "language": "en"}, headers=pt_headers)
        assert chat_doc.status_code == 200
        assert any(a["type"] in {"find_doctor", "book_appointment"} for a in chat_doc.json()["actions"])

        confirm_book = client.post(
            "/api/chat/message",
            json={
                "session_id": chat_doc.json()["session_id"],
                "message": "Confirm booking with Dr. Marcus Vance",
                "language": "en",
                "confirm_action": {
                    "type": "book_appointment",
                    "payload": {"doctor_id": "doc-4", "time": "03:30 PM", "health_issue": "skin problems"},
                },
            },
            headers=pt_headers,
        )
        assert confirm_book.status_code == 200
        created_apt_id = confirm_book.json()["actions"][0]["appointment"]["id"]

        # Check appointment & symptom summary & reminder
        assert client.post("/api/chat/message", json={"message": "Check my upcoming appointments"}, headers=pt_headers).json()["actions"][0]["type"] == "check_appointment"
        assert client.post("/api/chat/message", json={"message": "Help me understand my medicines."}, headers=pt_headers).json()["actions"][0]["type"] == "understand_medicines"
        assert client.post("/api/chat/message", json={"message": "I have fever and cough"}, headers=pt_headers).json()["actions"][0]["type"] == "summarize_symptoms"
        assert client.post("/api/chat/message", json={"message": "Remind me to take medicine at 08:00 PM"}, headers=pt_headers).json()["actions"][0]["type"] == "create_reminder"
        assert client.post("/api/chat/message", json={"message": "Severe chest pain emergency"}, headers=pt_headers).json()["actions"][0]["type"] == "emergency_request"
        assert "Telugu" in client.post("/api/chat/message", json={"message": "Visiting hours?", "language": "te"}, headers=pt_headers).json()["reply"]
        assert "Hindi" in client.post("/api/chat/message", json={"message": "Visiting hours?", "language": "hi"}, headers=pt_headers).json()["reply"]

        # Context-aware follow-up & in-chat file upload
        ctx_1 = client.post("/api/chat/message", json={"message": "I need a cardiologist"}, headers=pt_headers).json()
        ctx_2 = client.post("/api/chat/message", json={"session_id": ctx_1["session_id"], "message": "Yes, book a slot"}, headers=pt_headers).json()
        assert ctx_2["actions"][0]["department"] == "Cardiology"

        chat_upload = client.post(
            "/api/chat/upload-report",
            data={"session_id": ctx_1["session_id"], "language": "en"},
            files={"file": ("chat_lab.txt", b"Hemoglobin: 10.5 g/dL (Ref: 13.5 - 17.5)", "text/plain")},
            headers=pt_headers,
        )
        assert chat_upload.status_code == 200 and chat_upload.json()["saved_report_id"]

        # 5. Booking & Cancellation workflow
        cancel_res = client.patch(f"/api/appointments/{created_apt_id}", json={"status": "Cancelled"}, headers=pt_headers)
        assert cancel_res.status_code == 200 and cancel_res.json()["appointment"]["status"] == "Cancelled"

        # 6. Week 6 Report Analyzer (file upload + text + sharing)
        upload_res = client.post(
            "/api/patient/reports/upload",
            data={"title": "Uploaded CBC", "shared_with_clinician": "true"},
            files={"file": ("cbc.txt", b"Hemoglobin: 10.9 g/dL (Ref: 13.5 - 17.5)\nFasting Glucose: 142 mg/dL (Ref: 70 - 99)", "text/plain")},
            headers=pt_headers,
        )
        assert upload_res.status_code == 201
        rep_data = upload_res.json()["report"]
        assert rep_data["metrics"][0]["status"] == "Low"
        assert rep_data["metrics"][1]["status"] == "High"
        assert client.patch(f"/api/patient/reports/{rep_data['id']}/share", json={"shared_with_clinician": True}, headers=pt_headers).status_code == 200

        # 7. Week 7 Doctor Copilot (summary, previous reports, timeline, allergies, consultation AI, approval + follow-up reminder)
        apts = client.get("/api/appointments", headers=doc_headers).json()["appointments"]
        apt_id = apts[0]["id"]
        draft_res = client.post(f"/api/doctor/copilot/draft/{apt_id}", headers=doc_headers)
        assert draft_res.status_code == 200
        draft = draft_res.json()["draft"]
        assert "previous_report_summaries" in draft and len(draft["previous_report_summaries"]) >= 1
        assert "visit_timeline" in draft and len(draft["visit_timeline"]) >= 1
        assert "allergy_alerts" in draft and "medication_warnings" in draft and "existing_reminders" in draft

        assert client.post("/api/ops/iot/thresholds?heart_rate_max=105&spo2_min=93&temp_max=37.8", headers=doc_headers).status_code == 200

        assist_res = client.post(f"/api/doctor/copilot/assist/{apt_id}", json={"question": "Check allergy risks"}, headers=doc_headers)
        assert assist_res.status_code == 200 and "Allergy" in assist_res.json()["answer"]

        approve_res = client.post(
            f"/api/doctor/copilot/approve/{draft['id']}",
            json={
                "history_summary": draft["history_summary"],
                "consultation_note_draft": "Clinician approved note with follow-up.",
                "followup_checklist": draft["followup_checklist"],
                "followup_reminder_title": "Repeat ECG in 2 weeks",
                "followup_reminder_time": "10:00 AM",
            },
            headers=doc_headers,
        )
        assert approve_res.status_code == 200 and approve_res.json()["followup_reminder_id"]

        # 8. Week 5 & 7 Real-time WebSocket broadcasts (Doctor Status, Beds, Emergency SOS, IoT Abnormal Alert)
        with client.websocket_connect("/ws") as ws:
            assert client.patch("/api/doctor/availability", json={"availability_status": "In Consultation"}, headers=doc_headers).status_code == 200
            ev1 = json.loads(ws.receive_text())
            assert ev1["event"] == "doctor_status_updated" and ev1["data"]["availability_status"] == "In Consultation"

            assert client.patch("/api/ops/beds/bed-2", json={"status": "Cleaning", "assigned_note": "Turnover"}, headers=adm_headers).status_code == 200
            ev2 = json.loads(ws.receive_text())
            assert ev2["event"] == "bed_updated" and ev2["data"]["status"] == "Cleaning"

            sos = client.post(
                "/api/ops/emergencies",
                json={"patient_name": "Mark Harrison", "phone": "555-0144", "description": "SOS test", "location_shared": True, "latitude": 17.44, "longitude": 78.39, "consent_confirmed": True},
                headers=pt_headers,
            )
            assert sos.status_code == 201
            ev3 = json.loads(ws.receive_text())
            assert ev3["event"] == "emergency_created"

            iot_res = client.post("/api/ops/iot/scenario?scenario=hypoxia", headers=doc_headers)
            assert iot_res.status_code == 200 and len(iot_res.json()["alerts"]) > 0
            ev4 = json.loads(ws.receive_text())
            assert ev4["event"] in {"notification_created", "vitals_tick"}

    engine.dispose()
    if db_file.exists():
        db_file.unlink()
    print("ALL WEEK 5-8 E2E & WEBSOCKET TESTS PASSED!")


if __name__ == "__main__":
    run_tests()
