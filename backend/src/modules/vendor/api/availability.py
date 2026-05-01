"""
Vendor Availability Endpoints

Handles vendor availability management.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from typing import Optional, List
from collections import defaultdict
from datetime import datetime, timedelta

from src.core.database import get_db
from src.shared.models import Vendor, Order, VendorAvailability, CustomerProfile, PushSubscription
from src.shared.schemas import (
    VendorAvailabilityCreate, VendorAvailabilityResponse, AvailabilityChangeResponse
)
from src.shared.timezone import get_ist_now
from src.modules.notifications.services.notification_service import NotificationService
from src.modules.vendor.dependencies import get_current_vendor

router = APIRouter()


@router.post("/availability", response_model=AvailabilityChangeResponse)
async def set_availability(
    availability_data: VendorAvailabilityCreate,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Set vendor availability for a specific date."""
    today = get_ist_now().date()
    if availability_data.date < today:
        raise HTTPException(
            status_code=400,
            detail="Cannot set availability for past dates"
        )
    
    result = await db.execute(
        select(VendorAvailability).where(
            VendorAvailability.vendor_id == vendor.id,
            VendorAvailability.date == availability_data.date
        )
    )
    existing = result.scalar_one_or_none()
    
    if existing:
        lunch_became_unavailable = existing.lunch_available and not availability_data.lunch_available
        dinner_became_unavailable = existing.dinner_available and not availability_data.dinner_available
        
        existing.lunch_available = availability_data.lunch_available
        existing.dinner_available = availability_data.dinner_available
        existing.updated_at = get_ist_now()
        availability = existing
    else:
        availability = VendorAvailability(
            vendor_id=vendor.id,
            date=availability_data.date,
            lunch_available=availability_data.lunch_available,
            dinner_available=availability_data.dinner_available
        )
        db.add(availability)
        
        lunch_became_unavailable = not availability_data.lunch_available
        dinner_became_unavailable = not availability_data.dinner_available
    
    await db.flush()
    await db.refresh(availability)
    
    affected_order_ids = []
    notifications_sent = 0
    
    affected_meals = []
    if lunch_became_unavailable:
        affected_meals.append('lunch')
    if dinner_became_unavailable:
        affected_meals.append('dinner')
    
    if affected_meals:
        orders_query = select(Order).where(
            Order.vendor_id == vendor.id,
            Order.status.in_(['pending', 'accepted', 'preparing']),
            func.date(Order.order_date) == availability_data.date,
            Order.meal_type.in_(affected_meals)
        ).options(selectinload(Order.customer))
        
        orders_result = await db.execute(orders_query)
        affected_orders = orders_result.scalars().all()
        
        customer_orders = defaultdict(list)
        
        for order in affected_orders:
            affected_order_ids.append(str(order.id))
            customer_orders[order.customer_id].append(order)
        
        notification_service = NotificationService(db)
        
        for customer_id, orders in customer_orders.items():
            meal_types = set(o.meal_type for o in orders)
            if len(meal_types) == 2:
                affected_meal = 'full_day'
            else:
                affected_meal = list(meal_types)[0]
            
            order_ids_for_customer = [str(o.id) for o in orders]
            
            notification = await notification_service.notify_vendor_unavailable(
                customer_id=str(customer_id),
                vendor=vendor,
                affected_date=availability_data.date.isoformat(),
                affected_meal=affected_meal,
                affected_order_ids=order_ids_for_customer
            )
            
            if notification:
                notifications_sent += 1
    
    await db.commit()
    await db.refresh(availability)
    
    return AvailabilityChangeResponse(
        availability=VendorAvailabilityResponse(
            id=availability.id,
            vendor_id=availability.vendor_id,
            date=availability.date,
            lunch_available=availability.lunch_available,
            dinner_available=availability.dinner_available,
            created_at=availability.created_at,
            updated_at=availability.updated_at
        ),
        affected_order_count=len(affected_order_ids),
        affected_order_ids=affected_order_ids,
        notifications_sent=notifications_sent
    )


@router.get("/availability", response_model=List[VendorAvailabilityResponse])
async def get_availability(
    start_date: Optional[str] = Query(None, description="Start date (YYYY-MM-DD)"),
    end_date: Optional[str] = Query(None, description="End date (YYYY-MM-DD)"),
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get vendor availability records for a date range."""
    if start_date:
        s_date = datetime.strptime(start_date, "%Y-%m-%d").date()
    else:
        s_date = get_ist_now().date()
    
    if end_date:
        e_date = datetime.strptime(end_date, "%Y-%m-%d").date()
    else:
        e_date = s_date + timedelta(days=30)
    
    result = await db.execute(
        select(VendorAvailability).where(
            VendorAvailability.vendor_id == vendor.id,
            VendorAvailability.date >= s_date,
            VendorAvailability.date <= e_date
        ).order_by(VendorAvailability.date)
    )
    records = result.scalars().all()
    
    return [
        VendorAvailabilityResponse(
            id=r.id,
            vendor_id=r.vendor_id,
            date=r.date,
            lunch_available=r.lunch_available,
            dinner_available=r.dinner_available,
            created_at=r.created_at,
            updated_at=r.updated_at
        )
        for r in records
    ]


@router.delete("/availability/{date_str}")
async def reset_availability(
    date_str: str,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Reset availability for a date (make fully available)."""
    try:
        target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid date format. Use YYYY-MM-DD"
        )
    
    today = get_ist_now().date()
    if target_date < today:
        raise HTTPException(
            status_code=400,
            detail="Cannot modify availability for past dates"
        )
    
    result = await db.execute(
        select(VendorAvailability).where(
            VendorAvailability.vendor_id == vendor.id,
            VendorAvailability.date == target_date
        )
    )
    record = result.scalar_one_or_none()
    
    if not record:
        return {"message": f"Availability reset for {date_str} (was already available)"}
    
    await db.delete(record)
    await db.commit()
    
    return {"message": f"Availability reset for {date_str}. You are now available for both meals."}


@router.get("/notification-stats")
async def get_notification_stats(
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get notification statistics for vendor's customers."""
    customer_result = await db.execute(
        select(CustomerProfile)
        .where(CustomerProfile.default_vendor_id == vendor.id)
        .options(selectinload(CustomerProfile.user))
    )
    customers = customer_result.scalars().all()
    
    total_customers = len(customers)
    customer_ids = [c.user_id for c in customers if c.user]
    
    if not customer_ids:
        return {
            "total_customers": 0,
            "notifications_enabled": 0,
            "notifications_disabled": 0,
            "enable_rate": 0
        }
    
    subscription_result = await db.execute(
        select(func.count(func.distinct(PushSubscription.user_id)))
        .where(PushSubscription.user_id.in_(customer_ids))
    )
    customers_with_notifications = subscription_result.scalar() or 0
    
    notifications_disabled = total_customers - customers_with_notifications
    enable_rate = round((customers_with_notifications / total_customers * 100), 1) if total_customers > 0 else 0
    
    return {
        "total_customers": total_customers,
        "notifications_enabled": customers_with_notifications,
        "notifications_disabled": notifications_disabled,
        "enable_rate": enable_rate
    }
