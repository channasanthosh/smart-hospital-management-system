# SmartCare AI — Week 1 Audit & Upgrade Architecture

## 1. Audit of Existing `santhu Hospital Management`

The source project at `C:\Users\chann\OneDrive\Desktop\santhu Hospital Management` was audited before starting the upgrade.

### Existing Assets & Working Flows Preserved
- **10 Specialty Departments** (`dept-1` to `dept-10`): Cardiology, Neurology, Orthopedics, Dermatology, Pediatrics, Gynecology, ENT, Ophthalmology, Dentistry, and General Medicine, each with symptom-issue keywords and FontAwesome icons.
- **10 Clinicians** (`doc-1` to `doc-10`): e.g., `sarah@smarthospital.com`, `john@smarthospital.com` (with rooms, ratings, consultation timings, specialities).
- **6 Core Services** (`srv-1` to `srv-6`): 24/7 Emergency Care, Cardiovascular Care, Neurological Testing, Pediatric Wellness Checks, Diagnostics & Imaging, Dental Procedures.
- **Role-Based Portals & Demo Accounts**:
  - Patients: `mark@gmail.com` / `password123`, `jane@gmail.com` / `password123`
  - Doctors: `sarah@smarthospital.com` / `password123`, `john@smarthospital.com` / `password123` (and all 10 seeded clinicians)
  - Admin: `admin@smarthospital.com` / `admin123`
- **Existing Functional Flows Retained & Enhanced**:
  - Symptom-to-department & doctor matching
  - Appointment booking with printable & downloadable receipt
  - Patient medical history management & prescription viewing/printing
  - Doctor diagnosis/prescription recording & patient history view
  - Admin CRUD for doctors, departments, services, emergency contacts, and Chart.js department analytics
  - Light/Dark mode theme toggle with Teal (`#0f766e`), Royal Blue (`#2563eb`), and Emerald (`#10b981`) visual identity

### Gaps Addressed in SmartCare AI Upgrade
1. **Persistence & Security**: Migrated from browser `localStorage` + plaintext credentials to **FastAPI + SQLite (SQLAlchemy)** with PBKDF2-HMAC password hashing, JWT role-based auth, ownership verification, and audit logging.
2. **Frontend Scalability**: Migrated from 13 duplicated static HTML pages to a modular **React + Vite** single-page application preserving all existing pages and visual branding.
3. **CareMind AI & RAG**: Added conversational healthcare navigator with verified hospital knowledge retrieval (RAG), streaming responses, multilingual support (English, Telugu, Hindi), voice input/TTS, and permission-checked tool actions.
4. **Real-Time Operations**: Added WebSockets for live patient queue tokens, doctor availability status, bed/ICU occupancy, emergency SOS dispatch, pharmacy low-stock alerts, and event-driven notifications.
5. **Clinical & Patient Intelligence**: Added AI Medical Report Analyzer, Doctor AI Copilot (with mandatory clinician approval), Smart Patient Health Trends & Medication Reminders, Predictive Operational Analytics, and clearly labeled Simulated IoT Vitals Monitoring.

## 2. System Architecture

- `backend/` — FastAPI REST + WebSocket server, SQLite database (`smartcare.db`), RAG engine, CareMind AI orchestrator, Report Analyzer, IoT Simulator, Analytics engine.
- `frontend/` — React + Vite SPA with Public Portal, CareMind AI Assistant (floating + full view), Patient Portal, Doctor Portal, and Admin Digital Twin Portal.
