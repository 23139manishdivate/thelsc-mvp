"""
Users Router - Clerk User Sync and Profile Management

This router has been moved to backend/src/modules/users/router.py
"""

from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import logging

# Updated imports
from src.core.database import get_db
from src.core.audit_logger import audit_user_sync
from src.shared.models import User, Vendor, CustomerProfile
from src.shared.schemas import UserSyncRequest, UserSyncResponse, ClerkUserResponse
# Use the local re-export (or direct module import) - let's use the new location directly
from src.modules.users.clerk_auth import verify_clerk_token, extract_token_from_header, get_current_user_clerk

router = APIRouter(prefix="/users", tags=["Users"])
logger = logging.getLogger(__name__)


@router.post("/sync", response_model=UserSyncResponse)
async def sync_user(
    request: UserSyncRequest,
    authorization: str = Header(..., description="Clerk JWT token"),
    db: AsyncSession = Depends(get_db)
):
    token = extract_token_from_header(authorization)
    payload = verify_clerk_token(token)
    
    clerk_id = payload.get("sub")
    if not clerk_id:
        raise HTTPException(status_code=401, detail="Invalid token: missing user ID")
    
    result = await db.execute(select(User).where(User.clerk_id == clerk_id))
    user = result.scalar_one_or_none()
    
    is_new_user = False
    
    if user:
        logger.info(f"Updating existing user: {user.email}")
        user.email = request.email
        user.name = request.name
        if request.phone:
            user.phone = request.phone
    else:
        # Check if user exists by email (might have different or null clerk_id)
        email_check = await db.execute(select(User).where(User.email == request.email))
        existing_email_user = email_check.scalar_one_or_none()
        
        if existing_email_user:
            # User exists with this email - link/update the clerk_id
            # This handles OAuth after password reset, or any Clerk account linking scenario
            old_clerk_id = existing_email_user.clerk_id
            logger.info(f"Linking user {existing_email_user.email} to Clerk account. Old clerk_id: {old_clerk_id}, New: {clerk_id}")
            existing_email_user.clerk_id = clerk_id
            existing_email_user.name = request.name
            if request.phone:
                existing_email_user.phone = request.phone
            user = existing_email_user
        else:
            logger.info(f"Creating new {request.role} user: {request.email}")
            is_new_user = True
            
            user = User(
                clerk_id=clerk_id,
                email=request.email,
                name=request.name,
                phone=request.phone,
                role=request.role,
                hashed_password=None
            )
            db.add(user)
            await db.flush()
            
            if request.role == 'customer':
                customer_profile = CustomerProfile(
                    user_id=user.id,
                    current_address="Address not set"
                )
                db.add(customer_profile)
                logger.info(f"Created customer profile for user {user.id}")
            elif request.role == 'vendor':
                vendor = Vendor(
                    user_id=user.id,
                    business_name=request.name,
                    address="Address not set",
                    service_areas=[],
                    is_active=False
                )
                db.add(vendor)
                logger.info(f"Created vendor profile for user {user.id}")
    
    await db.commit()
    await db.refresh(user)
    
    # Log the sync event for audit trail
    audit_user_sync(
        user_email=user.email,
        user_id=str(user.id),
        clerk_id=user.clerk_id,
        is_new_user=is_new_user,
        role=user.role
    )
    
    return UserSyncResponse(
        id=str(user.id),
        clerk_id=user.clerk_id,
        email=user.email,
        name=user.name,
        phone=user.phone,
        role=user.role,
        is_new_user=is_new_user
    )


@router.get("/me", response_model=ClerkUserResponse)
async def get_current_user_profile(
    current_user: User = Depends(get_current_user_clerk)
):
    return ClerkUserResponse(
        id=str(current_user.id),
        clerk_id=current_user.clerk_id or "",
        email=current_user.email,
        name=current_user.name,
        phone=current_user.phone,
        role=current_user.role
    )


@router.get("/check-email/{email}")
async def check_email_exists(
    email: str,
    db: AsyncSession = Depends(get_db)
):
    """Check if an email is already registered."""
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    
    return {
        "exists": user is not None,
        "has_clerk_id": user.clerk_id is not None if user else False
    }


@router.get("/check-phone/{phone}")
async def check_phone_exists(
    phone: str,
    db: AsyncSession = Depends(get_db)
):
    """Check if a phone number is already registered."""
    normalized_phone = ''.join(filter(str.isdigit, phone))
    
    result = await db.execute(select(User).where(User.phone == normalized_phone))
    user = result.scalar_one_or_none()
    
    return {
        "exists": user is not None
    }


@router.get("/check-exists")
async def check_user_exists(
    email: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Check if a user exists with the given email.
    Used for OAuth sign-in validation to ensure user has registered first.
    
    This endpoint is intentionally unauthenticated to allow pre-auth checks.
    """
    if not email:
        return {
            "exists": False,
            "has_password": False
        }
    
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    
    return {
        "exists": user is not None,
        "has_password": bool(user.hashed_password) if user else False,
        "has_clerk_id": bool(user.clerk_id) if user else False
    }

