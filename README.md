# SmartCare AI — Smart Healthcare, Patient Assistance & Real-Time Response Platform

Upgraded from `santhu Hospital Management` using **FastAPI + SQLite + WebSockets + React (Vite)**.

## Quick Start

### 1. Start the FastAPI Backend
```powershell
cd backend
python -m uvicorn app.main:app --reload --port 8000
```
*(Optional)* Copy `backend/.env.example` to `backend/.env` and set `LLM_PROVIDER` (`gemini`, `openai`, or `groq`) and `LLM_API_KEY` to enable external LLM responses in CareMind AI. Without an API key, CareMind AI runs honestly in **Grounded Hospital RAG** mode.

### 2. Start the React Frontend
```powershell
cd frontend
npm.cmd run dev
```
Open `http://localhost:5173`. Vite proxies `/api` and `/ws` directly to `http://127.0.0.1:8000`.

## Demo Accounts (Migrated from Original Project)
- **Patient**: `mark@gmail.com` / `password123` (or `jane@gmail.com` / `password123`)
- **Doctor**: `sarah@smarthospital.com` / `password123` (or `john@smarthospital.com` / `password123`, plus all 10 specialists)
- **Admin**: `admin@smarthospital.com` / `admin123`

## Safety & Simulation Disclosures
- CareMind AI and the Report Analyzer provide educational/navigation support only and never diagnose or prescribe.
- Doctor AI Copilot drafts require explicit clinician review and approval before entering official records.
- IoT vital telemetry, ambulance dispatch tracking, bed/ICU demo states, and weekly demand forecasts are clearly labeled as demo simulations.
