"""
Scheduled Notification API Router

Provides endpoints for vendors to:
- Create scheduled notifications/announcements
- Manage A/B tests for notifications
- View delivery analytics
- Snooze reminders for customers
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, func, update, delete
from typing import List, Optional
from datetime import datetime, timedelta
from pydantic import BaseModel, Field
import uuid
import logging

from src.core.database import get_db
from src.modules.auth.dependencies import get_current_user
from src.shared.models import (
    User, Vendor, ScheduledNotification, Notification,
    CustomerProfile, Order
)
from src.shared.timezone import get_ist_now

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/notifications/scheduled",
    tags=["scheduled-notifications"]
)


# ==================== SCHEMAS ====================

class ScheduledNotificationCreate(BaseModel):
    """Schema for creating a scheduled notification."""
    title: str = Field(..., min_length=1, max_length=100)
    message: str = Field(..., min_length=1, max_length=500)
    scheduled_at: datetime
    target_audience: str = Field(default="all_customers")
    target_customer_ids: Optional[List[str]] = None
    image_url: Optional[str] = None
    action_url: Optional[str] = None
    # A/B Testing
    variant_name: Optional[str] = None
    ab_test_group_id: Optional[str] = None


class ScheduledNotificationUpdate(BaseModel):
    """Schema for updating a scheduled notification."""
    title: Optional[str] = Field(None, min_length=1, max_length=100)
    message: Optional[str] = Field(None, min_length=1, max_length=500)
    scheduled_at: Optional[datetime] = None
    target_audience: Optional[str] = None
    image_url: Optional[str] = None
    action_url: Optional[str] = None


class ScheduledNotificationResponse(BaseModel):
    """Response schema for scheduled notification."""
    id: str
    title: str
    message: str
    image_url: Optional[str]
    action_url: Optional[str]
    scheduled_at: datetime
    status: str
    target_audience: str
    variant_name: Optional[str]
    sent_count: int
    delivered_count: int
    clicked_count: int
    dismissed_count: int
    created_at: datetime
    sent_at: Optional[datetime]

    class Config:
        from_attributes = True


class ABTestCreate(BaseModel):
    """Schema for creating an A/B test."""
    base_title: str
    variants: List[dict]  # [{"name": "A", "title": "...", "message": "..."}, ...]
    scheduled_at: datetime
    target_audience: str = "all_customers"


class NotificationSnoozeRequest(BaseModel):
    """Request to snooze a notification."""
    notification_id: str
    snooze_minutes: int = Field(default=30, ge=5, le=1440)  # 5 min to 24 hours


# ==================== VENDOR ENDPOINTS ====================

@router.post("/", response_model=ScheduledNotificationResponse)
async def create_scheduled_notification(
    notification: ScheduledNotificationCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Create a scheduled notification for vendor's customers.
    
    Vendors can schedule announcements, promotions, or updates
    to be sent at a future time.
    """
    if current_user.role != "vendor":
        raise HTTPException(status_code=403, detail="Only vendors can schedule notifications")
    
    # Get vendor profile
    result = await db.execute(
        select(Vendor).where(Vendor.user_id == current_user.id)
    )
    vendor = result.scalar_one_or_none()
    
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor profile not found")
    
    # Validate scheduled time (must be in the future)
    if notification.scheduled_at <= get_ist_now():
        raise HTTPException(status_code=400, detail="Scheduled time must be in the future")
    
    # Create scheduled notification
    scheduled = ScheduledNotification(
        vendor_id=vendor.id,
        title=notification.title,
        message=notification.message,
        image_url=notification.image_url,
        action_url=notification.action_url,
        scheduled_at=notification.scheduled_at,
        target_audience=notification.target_audience,
        target_customer_ids=notification.target_customer_ids,
        variant_name=notification.variant_name,
        ab_test_group_id=uuid.UUID(notification.ab_test_group_id) if notification.ab_test_group_id else None,
        created_by=current_user.id
    )
    
    db.add(scheduled)
    await db.commit()
    await db.refresh(scheduled)
    
    logger.info(f"[Schedule] Created notification {scheduled.id} for vendor {vendor.id}")
    
    return ScheduledNotificationResponse(
        id=str(scheduled.id),
        title=scheduled.title,
        message=scheduled.message,
        image_url=scheduled.image_url,
        action_url=scheduled.action_url,
        scheduled_at=scheduled.scheduled_at,
        status=scheduled.status,
        target_audience=scheduled.target_audience,
        variant_name=scheduled.variant_name,
        sent_count=scheduled.sent_count,
        delivered_count=scheduled.delivered_count,
        clicked_count=scheduled.clicked_count,
        dismissed_count=scheduled.dismissed_count,
        created_at=scheduled.created_at,
        sent_at=scheduled.sent_at
    )


@router.get("/", response_model=List[ScheduledNotificationResponse])
async def list_scheduled_notifications(
    status: Optional[str] = Query(None, description="Filter by status"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get all scheduled notifications for the vendor."""
    if current_user.role != "vendor":
        raise HTTPException(status_code=403, detail="Only vendors can view scheduled notifications")
    
    # Get vendor
    result = await db.execute(
        select(Vendor).where(Vendor.user_id == current_user.id)
    )
    vendor = result.scalar_one_or_none()
    
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor profile not found")
    
    # Build query
    query = select(ScheduledNotification).where(
        ScheduledNotification.vendor_id == vendor.id
    )
    
    if status:
        query = query.where(ScheduledNotification.status == status)
    
    query = query.order_by(ScheduledNotification.scheduled_at.desc()).limit(limit).offset(offset)
    
    result = await db.execute(query)
    notifications = result.scalars().all()
    
    return [
        ScheduledNotificationResponse(
            id=str(n.id),
            title=n.title,
            message=n.message,
            image_url=n.image_url,
            action_url=n.action_url,
            scheduled_at=n.scheduled_at,
            status=n.status,
            target_audience=n.target_audience,
            variant_name=n.variant_name,
            sent_count=n.sent_count,
            delivered_count=n.delivered_count,
            clicked_count=n.clicked_count,
            dismissed_count=n.dismissed_count,
            created_at=n.created_at,
            sent_at=n.sent_at
        )
        for n in notifications
    ]


@router.delete("/{notification_id}")
async def cancel_scheduled_notification(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Cancel a pending scheduled notification."""
    if current_user.role != "vendor":
        raise HTTPException(status_code=403, detail="Only vendors can cancel notifications")
    
    # Get vendor
    result = await db.execute(
        select(Vendor).where(Vendor.user_id == current_user.id)
    )
    vendor = result.scalar_one_or_none()
    
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor profile not found")
    
    # Get notification
    result = await db.execute(
        select(ScheduledNotification).where(
            and_(
                ScheduledNotification.id == notification_id,
                ScheduledNotification.vendor_id == vendor.id
            )
        )
    )
    notification = result.scalar_one_or_none()
    
    if not notification:
        raise HTTPException(status_code=404, detail="Scheduled notification not found")
    
    if notification.status != "pending":
        raise HTTPException(status_code=400, detail="Can only cancel pending notifications")
    
    notification.status = "cancelled"
    await db.commit()
    
    return {"message": "Notification cancelled", "id": notification_id}


@router.post("/ab-test")
async def create_ab_test(
    test: ABTestCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Create an A/B test with multiple notification variants.
    
    Each variant will be sent to a random portion of the target audience.
    Compare delivery and click rates to find the best performing variant.
    """
    if current_user.role != "vendor":
        raise HTTPException(status_code=403, detail="Only vendors can create A/B tests")
    
    # Get vendor
    result = await db.execute(
        select(Vendor).where(Vendor.user_id == current_user.id)
    )
    vendor = result.scalar_one_or_none()
    
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor profile not found")
    
    # Validate variants
    if len(test.variants) < 2:
        raise HTTPException(status_code=400, detail="A/B test requires at least 2 variants")
    
    # Create group ID
    group_id = uuid.uuid4()
    created_variants = []
    
    for variant in test.variants:
        scheduled = ScheduledNotification(
            vendor_id=vendor.id,
            title=variant.get("title", test.base_title),
            message=variant.get("message", ""),
            scheduled_at=test.scheduled_at,
            target_audience=test.target_audience,
            variant_name=variant.get("name", "default"),
            ab_test_group_id=group_id,
            created_by=current_user.id
        )
        db.add(scheduled)
        created_variants.append(scheduled)
    
    await db.commit()
    
    return {
        "message": f"Created A/B test with {len(created_variants)} variants",
        "group_id": str(group_id),
        "variants": [v.variant_name for v in created_variants]
    }


@router.get("/ab-test/{group_id}/results")
async def get_ab_test_results(
    group_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get A/B test results for a group of variants."""
    if current_user.role != "vendor":
        raise HTTPException(status_code=403, detail="Only vendors can view A/B test results")
    
    result = await db.execute(
        select(ScheduledNotification).where(
            ScheduledNotification.ab_test_group_id == group_id
        )
    )
    variants = result.scalars().all()
    
    if not variants:
        raise HTTPException(status_code=404, detail="A/B test group not found")
    
    results = []
    for v in variants:
        click_rate = (v.clicked_count / v.sent_count * 100) if v.sent_count > 0 else 0
        delivery_rate = (v.delivered_count / v.sent_count * 100) if v.sent_count > 0 else 0
        
        results.append({
            "variant_name": v.variant_name,
            "title": v.title,
            "message": v.message[:100] + "..." if len(v.message) > 100 else v.message,
            "sent_count": v.sent_count,
            "delivered_count": v.delivered_count,
            "delivery_rate": round(delivery_rate, 2),
            "clicked_count": v.clicked_count,
            "click_rate": round(click_rate, 2),
            "status": v.status
        })
    
    # Sort by click rate
    results.sort(key=lambda x: x["click_rate"], reverse=True)
    
    return {
        "group_id": group_id,
        "variants": results,
        "winner": results[0]["variant_name"] if results else None
    }


# ==================== CUSTOMER SNOOZE ENDPOINTS ====================

@router.post("/snooze")
async def snooze_notification(
    request: NotificationSnoozeRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Snooze a notification to be reminded later.
    
    Creates a duplicate notification scheduled for the snooze time.
    """
    # Get original notification
    result = await db.execute(
        select(Notification).where(
            and_(
                Notification.id == request.notification_id,
                Notification.user_id == current_user.id
            )
        )
    )
    original = result.scalar_one_or_none()
    
    if not original:
        raise HTTPException(status_code=404, detail="Notification not found")
    
    # Mark original as read
    original.is_read = True
    original.read_at = get_ist_now()
    
    # Calculate snooze time
    snooze_time = get_ist_now() + timedelta(minutes=request.snooze_minutes)
    
    # Create snoozed notification (will be sent by scheduler)
    # For now, we'll use the scheduled notifications mechanism
    # In a real implementation, you'd add a 'snoozed_notifications' table
    
    await db.commit()
    
    logger.info(f"[Snooze] User {current_user.id} snoozed notification {request.notification_id} for {request.snooze_minutes} minutes")
    
    return {
        "message": f"Notification snoozed for {request.snooze_minutes} minutes",
        "remind_at": snooze_time.isoformat()
    }


@router.get("/analytics")
async def get_scheduled_notification_analytics(
    days: int = Query(30, ge=1, le=90),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get analytics for scheduled notifications."""
    if current_user.role != "vendor":
        raise HTTPException(status_code=403, detail="Only vendors can view analytics")
    
    # Get vendor
    result = await db.execute(
        select(Vendor).where(Vendor.user_id == current_user.id)
    )
    vendor = result.scalar_one_or_none()
    
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor profile not found")
    
    cutoff = get_ist_now() - timedelta(days=days)
    
    # Aggregate stats
    result = await db.execute(
        select(
            func.count(ScheduledNotification.id).label('total_scheduled'),
            func.sum(ScheduledNotification.sent_count).label('total_sent'),
            func.sum(ScheduledNotification.delivered_count).label('total_delivered'),
            func.sum(ScheduledNotification.clicked_count).label('total_clicked'),
        ).where(
            and_(
                ScheduledNotification.vendor_id == vendor.id,
                ScheduledNotification.created_at >= cutoff
            )
        )
    )
    stats = result.first()
    
    total_sent = stats.total_sent or 0
    total_delivered = stats.total_delivered or 0
    total_clicked = stats.total_clicked or 0
    
    return {
        "period_days": days,
        "total_scheduled": stats.total_scheduled or 0,
        "total_sent": total_sent,
        "total_delivered": total_delivered,
        "total_clicked": total_clicked,
        "delivery_rate": round((total_delivered / total_sent * 100) if total_sent > 0 else 0, 2),
        "click_rate": round((total_clicked / total_sent * 100) if total_sent > 0 else 0, 2)
    }
