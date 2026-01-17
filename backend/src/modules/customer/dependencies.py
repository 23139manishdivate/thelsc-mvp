"""
Customer Dependencies

Common dependencies used across customer endpoints.
"""

from fastapi import Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import Dict
import logging

from src.core.database import get_db
from src.shared.models import User, CustomerProfile, Order
from src.shared.timezone import get_ist_now
from src.modules.auth.dependencies import get_current_user

logger = logging.getLogger(__name__)


async def get_current_customer(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> Dict:
    """Get the current customer user and profile."""
    if user.role != "customer":
        raise HTTPException(
            status_code=403, 
            detail="Not authorized as customer. Your account is registered as a vendor."
        )
    
    profile_result = await db.execute(
        select(CustomerProfile).where(CustomerProfile.user_id == user.id)
    )
    profile = profile_result.scalar_one_or_none()
    
    if not profile:
        logger.info(f"Auto-creating customer profile for user {user.id}")
        profile = CustomerProfile(
            user_id=user.id,
            current_address="Address not set"
        )
        db.add(profile)
        await db.commit()
        await db.refresh(profile)
    
    return {"user": user, "profile": profile}


async def get_monthly_order_count(customer_id: str, vendor_id: str, db: AsyncSession) -> int:
    """Count non-cancelled orders for a customer-vendor pair in the current month."""
    now = get_ist_now()
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    
    if now.month == 12:
        month_end = now.replace(year=now.year + 1, month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
    else:
        month_end = now.replace(month=now.month + 1, day=1, hour=0, minute=0, second=0, microsecond=0)
    
    cancelled_statuses = ('cancelled', 'cancelled_by_customer', 'cancelled_by_vendor')
    
    result = await db.execute(
        select(func.count(Order.id)).where(
            Order.customer_id == customer_id,
            Order.vendor_id == vendor_id,
            Order.status.notin_(cancelled_statuses),
            Order.order_date >= month_start,
            Order.order_date < month_end
        )
    )
    count = result.scalar()
    return count or 0
