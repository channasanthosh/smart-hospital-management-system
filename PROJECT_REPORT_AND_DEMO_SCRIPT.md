# SmartCare AI — Final Project Report & Demo Script

## 1. Abstract
SmartCare AI upgrades a static multi-page Smart Hospital Management System into an AI-powered, real-time healthcare coordination platform. Centered on **CareMind AI**, the system combines verified hospital knowledge retrieval (RAG), confirmation-gated workflow execution, WebSocket real-time operational updates, a non-diagnostic AI Medical Report Analyzer, a clinician-approved Doctor AI Copilot, and a clearly labeled IoT Vital-Sign Simulation module.

## 2. System Architecture

```mermaid
flowchart LR
  UI["React + Vite SPA (Public, CareMind AI, Live Board, Report AI, Patient/Doctor/Admin Portals)"]
  WS["WebSocket /ws (Live Queue, Doctor Status, Beds, Emergencies, IoT Alerts)"]
  API["FastAPI Backend + RBAC + Audit Log"]
  AI["CareMind AI + Hospital RAG + Report Analyzer + Doctor Copilot"]
  DB["SQLite (WAL Mode) / SQLAlchemy"]
  UI <-->|REST + SSE| API
  UI <-->|Real-Time Events| WS
  API --> AI
  API --> DB
  AI --> DB
```

## 3. Implemented Modules & Safety Controls
1. **CareMind AI (`/caremind` & Floating Widget)**: Streaming responses, session history, English/Telugu/Hindi support, voice input & TTS, grounded hospital RAG, and 9 confirmation-gated actions (`find_doctor`, `book_appointment`, `check_appointment`, `find_hospital_service`, `summarize_symptoms`, `emergency_request`, `view_health_records`, `create_reminder`, `explain_report`).
2. **Real-Time Live Board (`/live-board`) & Operations**: WebSocket broadcasts for waiting-room token queue updates, clinician availability (`Available`, `In Consultation`, `Unavailable`, `On Leave`), bed tracking (`Available`, `Occupied`, `Reserved`, `Cleaning` — demo simulation), pharmacy low-stock alerts, and instant emergency SOS alerts.
3. **AI Medical Report Analyzer (`/report-analyzer`)**: Dedicated workflow to upload PDF/image/text reports, extract test names/values/units/reference ranges, highlight Low/High values, explain findings in plain language with explicit non-diagnostic disclaimers, store in patient history, and control clinician sharing.
4. **Doctor AI Copilot (`/doctor`)**: AI-generated patient history summary, consultation note draft, previous shared report summaries, follow-up checklist, chronological visit timeline, allergy & medication warnings, live consultation AI assistant, follow-up reminder creation, and mandatory clinician approval before saving.
5. **IoT Patient Monitoring Simulator (`/doctor` & `/admin`)**: Live-updating simulated heart rate, SpO2, temperature, and respiratory rate charts with abnormal threshold scenarios (`normal`, `tachycardia`, `hypoxia`, `fever`) that trigger persistent simulated alerts over WebSockets.

## 4. Live Demo Script (5 Minutes)
1. **Public Portal & CareMind AI (`http://127.0.0.1:8000/`)**:
   - Type `"I need a dermatologist"` in the Hero Ask Bar -> inspect retrieved specialists & available slots -> confirm booking as `mark@gmail.com` / `password123`.
   - Test multilingual greeting by switching CareMind language to **తెలుగు** or **हिंदी**.
2. **Week 5 Real-Time Sync (`/live-board`)**:
   - Open `/live-board` in one browser tab and `/doctor` (`sarah@smarthospital.com` / `password123`) in another.
   - Toggle Dr. Sarah's status to **In Consultation** and call a patient token in -> observe `/live-board` update immediately via WebSocket.
3. **Week 6 Report Analyzer (`/report-analyzer`)**:
   - Sign in as `mark@gmail.com`, click **Load Sample Panel** or upload a PDF/TXT report -> review highlighted `Low`/`High` rows, plain-language summary, and **Shared with Doctor** toggle.
4. **Week 7 Doctor Copilot & IoT Simulator (`/doctor` & `/admin`)**:
   - In `/doctor`, click **AI Copilot** on an appointment -> review allergy alert (`Penicillin Allergy`), previous shared report summary, visit timeline, ask the consultation assistant, and click **Approve & Save to Official Record**.
   - Switch to **IoT Vitals Monitor (Sim)** and click **Scenario: tachycardia** or **hypoxia** -> observe live abnormal alert banner and staff notification.
5. **Emergency SOS & Digital Twin (`/contact` & `/admin`)**:
   - Submit a confirmed SOS request with opt-in location on `/contact` -> sign in as `admin@smarthospital.com` / `admin123` on `/admin` -> dispatch simulated ambulance on the Leaflet map, update a bed to `Cleaning`, and inspect Security Audit Logs.
