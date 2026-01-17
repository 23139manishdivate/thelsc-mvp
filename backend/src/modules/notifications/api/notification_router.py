"""
Notifications Router

Moved from backend/app/routers/notifications.py to backend/src/modules/notifications/api/notification_router.py
"""

from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, update, delete
from datetime import datetime
import uuid
from typing import List, Optional

from src.core.database import get_db
from src.shared.models import Notification, User, NotificationPreference
from src.modules.auth.dependencies import get_current_user
from src.shared.timezone import get_ist_now
from src.shared.schemas import (
    NotificationResponse,
    NotificationListResponse,
    UnreadCountResponse,
    NotificationPreferencesResponse,
    NotificationPreferencesUpdate
)

router = APIRouter(
    prefix="/notifications",
    tags=["notifications"]
)


@router.get("/", response_model=List[NotificationResponse])
async def get_notifications(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    limit: int = Query(50, ge=1, le=100),
    unread_only: bool = Query(False)
):
    query = select(Notification).where(Notification.user_id == current_user.id)
    
    if unread_only:
        query = query.where(Notification.is_read == False)
    
    query = query.order_by(Notification.created_at.desc()).limit(limit)
    
    result = await db.execute(query)
    notifications = result.scalars().all()
    
    return [
        NotificationResponse(
            id=str(n.id),
            type=n.type,
            title=n.title,
            message=n.message,
            data=n.data,
            is_read=n.is_read,
            is_critical=n.is_critical or False,
            created_at=n.created_at,
            read_at=n.read_at
        )
        for n in notifications
    ]


@router.get("/unread-count", response_model=UnreadCountResponse)
async def get_unread_count(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(func.count(Notification.id))
        .where(
            Notification.user_id == current_user.id,
            Notification.is_read == False
        )
    )
    count = result.scalar() or 0
    return UnreadCountResponse(count=count)


@router.put("/{notification_id}/read")
async def mark_notification_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.user_id == current_user.id
        )
    )
    notification = result.scalar_one_or_none()

    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    await db.delete(notification)
    await db.commit()
    
    return {"message": "Notification deleted"}


@router.put("/mark-all-read")
async def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    await db.execute(
        delete(Notification).where(
            Notification.user_id == current_user.id
        )
    )
    await db.commit()
    
    return {"message": "All notifications deleted"}


@router.get("/preferences", response_model=NotificationPreferencesResponse)
async def get_notification_preferences(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(NotificationPreference).where(
            NotificationPreference.user_id == current_user.id
        )
    )
    pref = result.scalar_one_or_none()
    
    if not pref:
        return NotificationPreferencesResponse(
            push_enabled=True,
            in_app_enabled=True,
            preferences=None
        )
    
    return NotificationPreferencesResponse(
        push_enabled=pref.push_enabled,
        in_app_enabled=pref.in_app_enabled,
        preferences=pref.preferences
    )


@router.put("/preferences", response_model=NotificationPreferencesResponse)
async def update_notification_preferences(
    prefs_update: NotificationPreferencesUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    def _serialize_prefs(pref_map):
        if not pref_map:
            return None
        return {
            key: value.dict() if hasattr(value, "dict") else value
            for key, value in pref_map.items()
        }

    result = await db.execute(
        select(NotificationPreference).where(
            NotificationPreference.user_id == current_user.id
        )
    )
    pref = result.scalar_one_or_none()
    
    if not pref:
        pref = NotificationPreference(
            user_id=current_user.id,
            push_enabled=prefs_update.push_enabled if prefs_update.push_enabled is not None else True,
            in_app_enabled=prefs_update.in_app_enabled if prefs_update.in_app_enabled is not None else True,
            preferences=_serialize_prefs(prefs_update.preferences)
        )
        db.add(pref)
    else:
        if prefs_update.push_enabled is not None:
            pref.push_enabled = prefs_update.push_enabled
        if prefs_update.in_app_enabled is not None:
            pref.in_app_enabled = prefs_update.in_app_enabled
        if prefs_update.preferences is not None:
            existing = pref.preferences or {}
            for key, value in prefs_update.preferences.items():
                existing[key] = value.dict() if hasattr(value, 'dict') else value
            pref.preferences = existing
    
    await db.commit()
    await db.refresh(pref)
    
    return NotificationPreferencesResponse(
        push_enabled=pref.push_enabled,
        in_app_enabled=pref.in_app_enabled,
        preferences=pref.preferences
    )
