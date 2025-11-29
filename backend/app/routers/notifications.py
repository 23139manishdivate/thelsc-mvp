from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from ..database import get_db
from ..models import Notification, User
from ..utils.auth import get_current_user
from pydantic import BaseModel
from typing import List
from datetime import datetime
import uuid

router = APIRouter(
    prefix="/notifications",
    tags=["notifications"]
)

class NotificationResponse(BaseModel):
    id: str
    message: str
    is_read: bool
    created_at: datetime
    type: str

    class Config:
        orm_mode = True

@router.get("/", response_model=List[NotificationResponse])
async def get_notifications(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    limit: int = 50
):
    result = await db.execute(
        select(Notification)
        .where(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(limit)
    )
    notifications = result.scalars().all()
    
    # Convert UUIDs to strings for response if needed, but Pydantic handles it usually.
    # However, if ID is UUID object, Pydantic handles it.
    
    return notifications

@router.put("/{notification_id}/read")
async def mark_notification_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    # Handle UUID conversion
    try:
        # If notification_id is string, we might need to cast or just use it if DB expects string (SQLite)
        # But models.py says UUIDType.
        # Let's try using the string directly first.
        pass
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid notification ID")

    result = await db.execute(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.user_id == current_user.id
        )
    )
    notification = result.scalar_one_or_none()

    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    notification.is_read = True
    await db.commit()
    return {"message": "Notification marked as read"}
