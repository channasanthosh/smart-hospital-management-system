from __future__ import annotations

import asyncio
import json
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ..auth import get_optional_user
from ..config import settings
from ..database import get_db
from ..models import ChatMessage, ChatSession, MedicalReport, User
from ..schemas import ChatMessageRequest
from ..services.ai_assistant import handle_caremind_message
from ..services.audit import log_audit
from ..services.report_analyzer import analyze_report_text, extract_text_from_upload

router = APIRouter(prefix="/api/chat", tags=["chat"])


def _get_or_create_session(db: Session, session_id: Optional[str], user: Optional[User], title_hint: str, language: str) -> ChatSession:
    session = None
    if session_id:
        session = db.query(ChatSession).filter(ChatSession.id == session_id).first()
        if session and session.user_id and (not user or user.id != session.user_id):
            raise HTTPException(status_code=403, detail="Cannot post to another user's chat session")

    if not session:
        session = ChatSession(
            id=f"chat-{uuid.uuid4().hex[:8]}",
            user_id=user.id if user else None,
            user_role=user.role if user else "guest",
            title=title_hint.strip()[:45] or "CareMind AI Chat",
            language=language,
        )
        db.add(session)
        db.flush()
    return session


@router.get("/sessions")
def list_sessions(user: Optional[User] = Depends(get_optional_user), db: Session = Depends(get_db)):
    if not user:
        return {"sessions": []}
    sessions = db.query(ChatSession).filter(ChatSession.user_id == user.id).order_by(ChatSession.created_at.desc()).all()
    return {
        "sessions": [
            {
                "id": s.id,
                "title": s.title,
                "language": s.language,
                "created_at": s.created_at.isoformat() if s.created_at else None,
            }
            for s in sessions
        ]
    }


@router.get("/sessions/{session_id}/messages")
def get_session_messages(
    session_id: str,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    session = db.query(ChatSession).filter(ChatSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found")
    if session.user_id and (not user or (user.id != session.user_id and user.role != "admin")):
        raise HTTPException(status_code=403, detail="Unauthorized access to chat session")

    msgs = db.query(ChatMessage).filter(ChatMessage.session_id == session_id).order_by(ChatMessage.created_at.asc()).all()
    return {
        "session": {"id": session.id, "title": session.title, "language": session.language},
        "messages": [
            {
                "id": m.id,
                "sender": m.sender,
                "content": m.content,
                "actions": json.loads(m.actions_json or "[]"),
                "citations": json.loads(m.citations_json or "[]"),
                "mode": m.mode,
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
            for m in msgs
        ],
    }


@router.post("/message")
async def send_chat_message(
    payload: ChatMessageRequest,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    session = _get_or_create_session(db, payload.session_id, user, payload.message, payload.language)
    recent_msgs = (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == session.id)
        .order_by(ChatMessage.created_at.desc())
        .limit(6)
        .all()
    )
    session_history = [{"sender": m.sender, "content": m.content} for m in reversed(recent_msgs)]

    user_msg = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        session_id=session.id,
        sender="user",
        content=payload.message,
    )
    db.add(user_msg)

    result = await handle_caremind_message(
        db=db,
        message=payload.message,
        user=user,
        language=payload.language,
        confirm_action=payload.confirm_action,
        session_history=session_history,
    )

    ai_msg = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        session_id=session.id,
        sender="assistant",
        content=result["reply"],
        actions_json=json.dumps(result["actions"]),
        citations_json=json.dumps(result["citations"]),
        mode=result["mode"],
    )
    db.add(ai_msg)
    db.commit()

    return {
        "session_id": session.id,
        "reply": result["reply"],
        "actions": result["actions"],
        "citations": result["citations"],
        "mode": result["mode"],
    }


@router.post("/stream")
async def stream_chat_message(
    payload: ChatMessageRequest,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    response_data = await send_chat_message(payload, user, db)

    async def event_generator():
        words = response_data["reply"].split(" ")
        chunk_size = 8
        for idx in range(0, len(words), chunk_size):
            chunk = " ".join(words[idx : idx + chunk_size])
            if idx + chunk_size < len(words):
                chunk += " "
            yield f"data: {json.dumps({'type': 'token', 'text': chunk})}\n\n"
            await asyncio.sleep(0.008)
        yield f"data: {json.dumps({'type': 'done', **response_data})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.post("/upload-report")
async def upload_report_in_chat(
    session_id: Optional[str] = Form(None),
    language: str = Form("en"),
    file: UploadFile = File(...),
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    raw_bytes = await file.read()
    filename = file.filename or "uploaded_report.txt"
    extracted_text, file_type = extract_text_from_upload(filename, raw_bytes)
    metrics, explanation = analyze_report_text(extracted_text)

    saved_id = None
    if user and user.role == "patient" and user.consent_ai_processing:
        safe_name = f"{uuid.uuid4().hex[:8]}_{filename}"
        (settings.UPLOAD_DIR / safe_name).write_bytes(raw_bytes)
        rep = MedicalReport(
            id=f"rep-{uuid.uuid4().hex[:8]}",
            patient_id=user.id,
            title=f"Chat Upload: {filename}",
            filename=filename,
            file_type=file_type,
            raw_text=extracted_text,
            extracted_metrics_json=json.dumps(metrics),
            explanation=explanation,
            shared_with_clinician=user.consent_share_with_clinician,
        )
        db.add(rep)
        saved_id = rep.id
        log_audit(db, user.id, "patient", "chat_upload_report", "medical_report", rep.id, filename)

    session = _get_or_create_session(db, session_id, user, f"Report: {filename}", language)
    db.add(ChatMessage(id=f"msg-{uuid.uuid4().hex[:8]}", session_id=session.id, sender="user", content=f"Uploaded medical report: {filename}"))

    actions = [
        {
            "type": "explain_report",
            "reports": [{"id": saved_id or "preview", "title": filename, "metrics": metrics, "explanation": explanation}],
        }
    ]
    reply = (
        f"Analyzed '{filename}'"
        + (" and saved it to your patient report history." if saved_id else " (preview only — sign in as a Patient to save to your protected history).")
        + f"\n\n{explanation}"
    )
    db.add(
        ChatMessage(
            id=f"msg-{uuid.uuid4().hex[:8]}",
            session_id=session.id,
            sender="assistant",
            content=reply,
            actions_json=json.dumps(actions),
            citations_json=json.dumps([{"title": "AI Medical Report Analyzer (Informational Only)"}]),
            mode="local_grounded_rag",
        )
    )
    db.commit()

    return {"session_id": session.id, "reply": reply, "actions": actions, "saved_report_id": saved_id}
