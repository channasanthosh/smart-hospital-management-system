from __future__ import annotations

import uuid
from sqlalchemy.orm import Session
from ..models import AuditLog, Notification


def log_audit(
    db: Session,
    actor_id: str,
    actor_role: str,
    action: str,
    target_type: str = "",
    target_id: str = "",
    details: str = "",
) -> None:
    entry = AuditLog(
        id=f"aud-{uuid.uuid4().hex[:10]}",
        actor_id=actor_id,
        actor_role=actor_role,
        action=action,
        target_type=target_type,
        target_id=target_id,
        details=details,
    )
    db.add(entry)


def create_notification(
    db: Session,
    title: str,
    message: str,
    role_target: str = "patient",
    user_id: str | None = None,
    category: str = "system",
) -> Notification:
    notif = Notification(
        id=f"notif-{uuid.uuid4().hex[:10]}",
        user_id=user_id,
        role_target=role_target,
        title=title,
        message=message,
        category=category,
    )
    db.add(notif)
    return notif
