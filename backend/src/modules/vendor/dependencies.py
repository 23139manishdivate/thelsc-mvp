"""
Vendor Dependencies

Common dependencies used across vendor endpoints.
"""

from fastapi import Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import logging

from src.core.database import get_db
from src.shared.models import User, Vendor
from src.modules.auth.dependencies import get_current_user

logger = logging.getLogger(__name__)


async def get_current_vendor(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> Vendor:
    """Get the current vendor from the authenticated user."""
    if user.role != "vendor":
        raise HTTPException(
            status_code=403, 
            detail="Not authorized as vendor. Your account is registered as a customer."
        )
    
    vendor_result = await db.execute(
        select(Vendor).where(Vendor.user_id == user.id)
    )
    vendor = vendor_result.scalar_one_or_none()
    
    if not vendor:
        logger.info(f"Auto-creating vendor profile for user {user.id}")
        vendor = Vendor(
            user_id=user.id,
            business_name=user.name,
            address="Address not set",
            service_areas=[],
            is_active=False
        )
        db.add(vendor)
        await db.commit()
        await db.refresh(vendor)
    
    return vendor


# Valid order state transitions for vendors
VENDOR_VALID_TRANSITIONS = {
    'pending': {'accepted', 'rejected', 'cancelled_by_vendor'},
    'accepted': {'preparing', 'cancelled_by_vendor'},
    'preparing': {'dispatched', 'cancelled_by_vendor'},
    'dispatched': {'delivered', 'failed_delivery'},
}
