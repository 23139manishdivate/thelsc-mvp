"""
Customer Vendors Endpoints

Handles vendor discovery and selection for customers.
"""

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_, cast, String
from typing import List, Optional
from datetime import timedelta
import logging

from src.core.database import get_db
from src.core.database import get_db
# from src.core.cache import vendor_cache, make_cache_key # Deprecated
from src.shared.utils.redis_cache import cache_get, cache_set
from src.shared.utils.rate_limiter import rate_limit_dependency
from src.shared.models import Vendor, VendorAvailability, is_postgres
from src.shared.schemas import (
    VendorDiscoveryResponse, VendorDiscoveryWithAvailability,
    MealAvailability, VendorAvailabilityDisplay,
    SetDefaultVendorRequest, VendorLockStatusResponse,
    CustomerProfileCreate
)
from src.shared.timezone import get_ist_now
from src.modules.customer.dependencies import get_current_customer, get_monthly_order_count

router = APIRouter()
logger = logging.getLogger(__name__)

# Cache TTL for vendor discovery (5 minutes)
VENDOR_CACHE_TTL = 300


@router.post("/profile")
async def update_profile(
    profile_data: CustomerProfileCreate,
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Update customer profile (address)."""
    profile = current["profile"]
    profile.current_address = profile_data.current_address
    
    await db.commit()
    await db.refresh(profile)
    
    return {"message": "Profile updated successfully"}


async def _fetch_vendors_from_db(
    area: Optional[str],
    db: AsyncSession
) -> List[VendorDiscoveryWithAvailability]:
    """
    Internal function to fetch vendors from database.
    Separated from endpoint to enable caching.
    """
    query = select(Vendor).where(Vendor.is_active == True)
    
    if area:
        if is_postgres:
            # Postgres ARRAY check - simpler and correct for ARRAY(String)
            query = query.where(Vendor.service_areas.any(area))
        else:
            # SQLite JSON string check
            query = query.where(
                cast(Vendor.service_areas, String).like(f'%"{area}"%')
            )
    
    result = await db.execute(query)
    vendors = result.scalars().all()
    
    if not vendors:
        return []
    
    today = get_ist_now().date()
    tomorrow = today + timedelta(days=1)
    
    vendor_ids = [v.id for v in vendors]
    
    availability_result = await db.execute(
        select(VendorAvailability).where(
            VendorAvailability.vendor_id.in_(vendor_ids),
            VendorAvailability.date.in_([today, tomorrow])
        )
    )
    availability_records = availability_result.scalars().all()
    
    availability_map = {}
    for record in availability_records:
        vendor_id = str(record.vendor_id)
        if vendor_id not in availability_map:
            availability_map[vendor_id] = {}
        availability_map[vendor_id][record.date] = record
    
    response = []
    for vendor in vendors:
        vendor_id = str(vendor.id)
        vendor_availability = availability_map.get(vendor_id, {})
        
        today_record = vendor_availability.get(today)
        today_availability = MealAvailability(
            lunch=today_record.lunch_available if today_record else True,
            dinner=today_record.dinner_available if today_record else True
        )
        
        tomorrow_record = vendor_availability.get(tomorrow)
        tomorrow_availability = MealAvailability(
            lunch=tomorrow_record.lunch_available if tomorrow_record else True,
            dinner=tomorrow_record.dinner_available if tomorrow_record else True
        )
        
        response.append(VendorDiscoveryWithAvailability(
            id=vendor.id,
            business_name=vendor.business_name,
            address=vendor.address,
            service_areas=vendor.service_areas or [],
            is_active=vendor.is_active,
            lunch_cutoff_time=vendor.lunch_cutoff_time,
            dinner_cutoff_time=vendor.dinner_cutoff_time,
            availability=VendorAvailabilityDisplay(
                today=today_availability,
                tomorrow=tomorrow_availability
            )
        ))
    
    return response


@router.get("/vendors", response_model=List[VendorDiscoveryWithAvailability], dependencies=[Depends(rate_limit_dependency)])
async def discover_vendors(
    response: Response,
    area: Optional[str] = None,
    db: AsyncSession = Depends(get_db)
):
    """
    Discovery feed: Get list of vendors with availability info.
    
    This endpoint is cached for 5 minutes (Redis) to reduce database load.
    Vendors rarely change, and availability updates daily.
    """
    # Build cache key based on area filter
    cache_key = f"discover_vendors_v3:{area or 'all'}"
    
    # Try Redis cache first
    cached_result = await cache_get(cache_key)
    if cached_result is not None:
        logger.debug(f"[VendorAPI] Redis Cache HIT for {cache_key}")
        # Add cache headers for edge caching
        response.headers["Cache-Control"] = "public, s-maxage=300, stale-while-revalidate=600"
        response.headers["X-Cache"] = "HIT"
        # Since we stored the Pydantic dicts in Redis, we can return them directly
        # But FastApi response_model will re-validate them. Safe.
        return cached_result
    
    # Cache miss - fetch from database
    logger.debug(f"[VendorAPI] Redis Cache MISS for {cache_key}")
    vendors = await _fetch_vendors_from_db(area, db)
    
    # Serialize vendors to dicts for JSON serialization in Redis
    # Pydantic v2 uses model_dump(), v1 uses dict(). FastAPI handles the response serialization usually,
    # but we need to serialize for Redis.
    vendors_data = [v.model_dump() if hasattr(v, 'model_dump') else v.dict() for v in vendors]
    
    # Store in cache
    await cache_set(cache_key, vendors_data, VENDOR_CACHE_TTL)
    
    # Add cache headers for edge caching
    response.headers["Cache-Control"] = "public, s-maxage=300, stale-while-revalidate=600"
    response.headers["X-Cache"] = "MISS"
    
    return vendors


@router.post("/set-default")
async def set_default_vendor(
    request: SetDefaultVendorRequest,
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Set default vendor for the customer."""
    profile = current["profile"]
    user = current["user"]
    
    vendor_id_str = str(request.vendor_id)
    vendor_result = await db.execute(
        select(Vendor).where(Vendor.id == vendor_id_str, Vendor.is_active == True)
    )
    vendor = vendor_result.scalar_one_or_none()
    
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found or inactive")
    
    if profile.default_vendor_id and profile.default_vendor_id != vendor_id_str:
        monthly_count = await get_monthly_order_count(
            customer_id=user.id,
            vendor_id=profile.default_vendor_id,
            db=db
        )
        
        REQUIRED_ORDERS = 21
        if monthly_count < REQUIRED_ORDERS:
            orders_remaining = REQUIRED_ORDERS - monthly_count
            raise HTTPException(
                status_code=400,
                detail=f"You need {orders_remaining} more orders with your current vendor this month to change. Current progress: {monthly_count}/{REQUIRED_ORDERS} orders."
            )
    
    profile.default_vendor_id = vendor_id_str
    await db.commit()
    
    return {"message": "Default vendor set successfully", "vendor_id": str(request.vendor_id)}


@router.get("/default-vendor", response_model=Optional[VendorDiscoveryResponse])
async def get_default_vendor(
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Get the default vendor for the customer."""
    profile = current["profile"]
    
    if not profile.default_vendor_id:
        return None
    
    vendor_result = await db.execute(
        select(Vendor).where(Vendor.id == profile.default_vendor_id)
    )
    vendor = vendor_result.scalar_one_or_none()
    
    return vendor


@router.get("/vendor-lock-status", response_model=VendorLockStatusResponse)
async def get_vendor_lock_status(
    current: dict = Depends(get_current_customer),
    db: AsyncSession = Depends(get_db)
):
    """Get vendor lock status and monthly order count."""
    profile = current["profile"]
    user = current["user"]
    
    has_default = profile.default_vendor_id is not None
    monthly_count = 0
    
    if has_default:
        monthly_count = await get_monthly_order_count(
            customer_id=user.id,
            vendor_id=profile.default_vendor_id,
            db=db
        )
    
    REQUIRED_ORDERS = 21
    is_locked = has_default and monthly_count < REQUIRED_ORDERS
    orders_remaining = max(0, REQUIRED_ORDERS - monthly_count) if has_default else 0
    
    return VendorLockStatusResponse(
        has_default_vendor=has_default,
        default_vendor_id=profile.default_vendor_id if has_default else None,
        monthly_order_count=monthly_count,
        is_locked=is_locked,
        orders_remaining=orders_remaining
    )
