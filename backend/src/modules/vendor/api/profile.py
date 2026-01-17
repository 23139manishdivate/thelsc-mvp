"""
Vendor Profile Endpoints

Handles vendor profile CRUD operations.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.database import get_db
from src.shared.models import Vendor
from src.shared.schemas import VendorProfileCreate, VendorProfileResponse
from src.modules.vendor.dependencies import get_current_vendor

router = APIRouter()


@router.post("/profile", response_model=VendorProfileResponse)
async def update_profile(
    profile: VendorProfileCreate,
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Update vendor profile (kitchen details)."""
    vendor.business_name = profile.business_name
    vendor.address = profile.address
    vendor.service_areas = profile.service_areas
    vendor.lunch_cutoff_time = profile.lunch_cutoff_time
    vendor.dinner_cutoff_time = profile.dinner_cutoff_time
    vendor.is_active = True
    
    await db.commit()
    await db.refresh(vendor)
    
    return vendor


@router.get("/profile", response_model=VendorProfileResponse)
async def get_profile(
    vendor: Vendor = Depends(get_current_vendor),
    db: AsyncSession = Depends(get_db)
):
    """Get vendor profile."""
    return vendor
