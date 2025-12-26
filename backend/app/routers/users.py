"""
Users Router - Clerk User Sync and Profile Management

This router handles:
1. User sync from Clerk to local database (called after successful Clerk auth)
2. User profile retrieval and updates
"""

from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import logging

from ..database import get_db
from ..models import User, Vendor, CustomerProfile
from ..schemas import UserSyncRequest, UserSyncResponse, ClerkUserResponse
from ..utils.clerk_auth import verify_clerk_token, extract_token_from_header, get_current_user_clerk

router = APIRouter(prefix="/users", tags=["Users"])
logger = logging.getLogger(__name__)


@router.post("/sync", response_model=UserSyncResponse)
async def sync_user(
    request: UserSyncRequest,
    authorization: str = Header(..., description="Clerk JWT token"),
    db: AsyncSession = Depends(get_db)
):
    """
    Sync user from Clerk to local database.
    
    This endpoint is called after successful Clerk authentication to ensure
    the user exists in our local database with the correct profile.
    
    Flow:
    1. Verify Clerk JWT token
    2. Check if user exists by clerk_id
    3. If exists, update user info
    4. If not exists, create user and role-specific profile (CustomerProfile or Vendor)
    
    Args:
        request: User sync request containing email, name, role, and optional phone
        authorization: Clerk JWT token in Authorization header
        db: Database session
        
    Returns:
        UserSyncResponse with user details and is_new_user flag
    """
    # Verify the Clerk token
    token = extract_token_from_header(authorization)
    payload = verify_clerk_token(token)
    
    clerk_id = payload.get("sub")
    if not clerk_id:
        raise HTTPException(status_code=401, detail="Invalid token: missing user ID")
    
    # Check if user already exists by clerk_id
    result = await db.execute(select(User).where(User.clerk_id == clerk_id))
    user = result.scalar_one_or_none()
    
    is_new_user = False
    
    if user:
        # Update existing user
        logger.info(f"Updating existing user: {user.email}")
        user.email = request.email
        user.name = request.name
        if request.phone:
            user.phone = request.phone
        # Note: We don't update role on existing users to prevent privilege escalation
    else:
        # Check if email is already used by another user (legacy or different Clerk account)
        email_check = await db.execute(select(User).where(User.email == request.email))
        existing_email_user = email_check.scalar_one_or_none()
        
        if existing_email_user:
            # If the email exists but with no clerk_id, link the accounts
            if existing_email_user.clerk_id is None:
                logger.info(f"Linking existing user {existing_email_user.email} to Clerk account {clerk_id}")
                existing_email_user.clerk_id = clerk_id
                existing_email_user.name = request.name
                if request.phone:
                    existing_email_user.phone = request.phone
                user = existing_email_user
            else:
                # Email is linked to a different Clerk account
                raise HTTPException(
                    status_code=400,
                    detail="This email is already registered with a different account."
                )
        else:
            # Create new user
            logger.info(f"Creating new {request.role} user: {request.email}")
            is_new_user = True
            
            user = User(
                clerk_id=clerk_id,
                email=request.email,
                name=request.name,
                phone=request.phone,
                role=request.role,
                hashed_password=None  # Not needed with Clerk auth
            )
            db.add(user)
            await db.flush()  # Flush to get the user.id
            
            # Create role-specific profile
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
                    is_active=False  # Vendor starts inactive until profile is completed
                )
                db.add(vendor)
                logger.info(f"Created vendor profile for user {user.id}")
    
    await db.commit()
    await db.refresh(user)
    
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
    """
    Get the current authenticated user's profile.
    
    This is a protected endpoint that requires a valid Clerk JWT token.
    
    Returns:
        ClerkUserResponse with user details
    """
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
    """
    Check if an email is already registered.
    
    This is a public endpoint used during registration to provide
    immediate feedback to users.
    
    Args:
        email: Email address to check
        
    Returns:
        Dict with 'exists' boolean and 'has_clerk_id' boolean
    """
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
    """
    Check if a phone number is already registered.
    
    This is a public endpoint used during registration to ensure
    each phone number is used only once.
    
    Args:
        phone: Phone number to check (10 digits)
        
    Returns:
        Dict with 'exists' boolean indicating if phone is already registered
    """
    # Normalize phone number - remove any non-digit characters
    normalized_phone = ''.join(filter(str.isdigit, phone))
    
    # Check for the raw 10-digit number
    result = await db.execute(select(User).where(User.phone == normalized_phone))
    user = result.scalar_one_or_none()
    
    return {
        "exists": user is not None
    }
