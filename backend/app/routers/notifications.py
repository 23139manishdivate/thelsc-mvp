from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, update
from ..database import get_db
from ..models import Notification, User, NotificationPreference
from ..utils.auth import get_current_user
from ..utils.timezone import get_ist_now
from ..schemas import (
    NotificationResponse,
    NotificationListResponse,
    UnreadCountResponse,
    NotificationPreferencesResponse,
    NotificationPreferencesUpdate
)
from typing import List, Optional
from datetime import datetime
import uuid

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
    """Get notifications for current user with optional filtering."""
    query = select(Notification).where(Notification.user_id == current_user.id)
    
    if unread_only:
        query = query.where(Notification.is_read == False)
    
    query = query.order_by(Notification.created_at.desc()).limit(limit)
    
    result = await db.execute(query)
    notifications = result.scalars().all()
    
    # Convert to response format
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
    """Get count of unread notifications for badge display."""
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
    """Mark a single notification as read."""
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
    notification.read_at = get_ist_now()
    await db.commit()
    
    return {"message": "Notification marked as read"}


@router.put("/mark-all-read")
async def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Mark all notifications as read for current user."""
    now = get_ist_now()
    
    await db.execute(
        update(Notification)
        .where(
            Notification.user_id == current_user.id,
            Notification.is_read == False
        )
        .values(is_read=True, read_at=now)
    )
    await db.commit()
    
    return {"message": "All notifications marked as read"}


@router.get("/preferences", response_model=NotificationPreferencesResponse)
async def get_notification_preferences(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get notification preferences for current user."""
    result = await db.execute(
        select(NotificationPreference).where(
            NotificationPreference.user_id == current_user.id
        )
    )
    pref = result.scalar_one_or_none()
    
    if not pref:
        # Return defaults if no preferences exist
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
    """Update notification preferences for current user."""
    # Normalize preference payload into a JSON-serializable dict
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
        # Create new preferences
        pref = NotificationPreference(
            user_id=current_user.id,
            push_enabled=prefs_update.push_enabled if prefs_update.push_enabled is not None else True,
            in_app_enabled=prefs_update.in_app_enabled if prefs_update.in_app_enabled is not None else True,
            preferences=_serialize_prefs(prefs_update.preferences)
        )
        db.add(pref)
    else:
        # Update existing preferences
        if prefs_update.push_enabled is not None:
            pref.push_enabled = prefs_update.push_enabled
        if prefs_update.in_app_enabled is not None:
            pref.in_app_enabled = prefs_update.in_app_enabled
        if prefs_update.preferences is not None:
            # Merge with existing preferences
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
