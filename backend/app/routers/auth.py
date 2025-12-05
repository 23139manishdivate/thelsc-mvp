from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from ..database import get_db
from ..models import User, Vendor, CustomerProfile, PasswordResetToken
from ..schemas import (
    RegisterRequest, LoginRequest, LoginResponse,
    ForgotPasswordRequest, ForgotPasswordResponse,
    ResetPasswordRequest, ResetPasswordResponse
)
from ..utils.password import hash_password, verify_password
from ..utils.email import send_password_reset_email
from ..utils.timezone import get_ist_now
import jwt
from datetime import datetime, timedelta
import re
import secrets
import logging
import os

logger = logging.getLogger(__name__)

# Check if we're in development mode
IS_DEVELOPMENT = os.getenv("ENVIRONMENT", "development").lower() == "development"

router = APIRouter(prefix="/auth", tags=["Authentication"])

from ..config import SECRET_KEY, ALGORITHM

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=1440) # 24 hours
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

def validate_email(email: str) -> bool:
    """Validate email format using regex."""
    pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
    return re.match(pattern, email) is not None

def validate_phone(phone: str) -> bool:
    """Validate phone number (should be 10 digits)."""
    return phone.isdigit() and len(phone) == 10

def validate_password(password: str) -> bool:
    """Validate password strength (minimum 6 characters)."""
    return len(password) >= 6

@router.post("/register", response_model=LoginResponse)
async def register(request: RegisterRequest, db: AsyncSession = Depends(get_db)):
    """
    Register a new user (customer or vendor).
    """
    # Validate inputs
    if not validate_email(request.email):
        raise HTTPException(status_code=400, detail="Invalid email format")
    
    if not validate_phone(request.phone):
        raise HTTPException(status_code=400, detail="Phone number must be 10 digits")
    
    if not validate_password(request.password):
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    
    if request.role not in ['customer', 'vendor']:
        raise HTTPException(status_code=400, detail="Role must be 'customer' or 'vendor'")
    
    # Check if email already exists
    result = await db.execute(select(User).where(User.email == request.email))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Check if phone already exists
    result = await db.execute(select(User).where(User.phone == request.phone))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Phone number already registered")
    
    # Create user
    user = User(
        phone=request.phone,
        email=request.email,
        hashed_password=hash_password(request.password),
        role=request.role,
        name=request.name
    )
    db.add(user)
    await db.flush()
    
    # Create role-specific profile
    if request.role == 'customer':
        customer_profile = CustomerProfile(
            user_id=user.id,
            current_address="Address not set"
        )
        db.add(customer_profile)
    else:  # vendor
        vendor = Vendor(
            user_id=user.id,
            business_name=request.name,  # Use name as default business name
            address="Address not set",
            service_areas=[],
            is_active=False  # Inactive until profile is completed
        )
        db.add(vendor)
    
    await db.commit()
    await db.refresh(user)
    
    # Create JWT token
    token = create_access_token({"user_id": str(user.id), "role": user.role})
    
    return LoginResponse(
        access_token=token,
        token_type="bearer",
        user={
            "id": user.id,
            "phone": user.phone,
            "email": user.email,
            "role": user.role,
            "name": user.name
        },
        role=user.role
    )

@router.post("/login", response_model=LoginResponse)
async def login(request: LoginRequest, db: AsyncSession = Depends(get_db)):
    """
    Login with email and password.
    """
    # Validate email format
    if not validate_email(request.email):
        raise HTTPException(status_code=400, detail="Invalid email format")
    
    # Find user by email
    result = await db.execute(select(User).where(User.email == request.email))
    user = result.scalar_one_or_none()
    
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    # Verify password
    if not verify_password(request.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    # Validate role if specified (for role-specific login pages)
    if request.role:
        if user.role != request.role:
            if request.role == 'customer':
                raise HTTPException(status_code=401, detail="Invalid login. Please use Vendor Login.")
            else:  # request.role == 'vendor'
                raise HTTPException(status_code=401, detail="Invalid login. Please use Customer Login.")
    
    # Create JWT token
    token = create_access_token({"user_id": str(user.id), "role": user.role})
    
    return LoginResponse(
        access_token=token,
        token_type="bearer",
        user={
            "id": user.id,
            "phone": user.phone,
            "email": user.email,
            "role": user.role,
            "name": user.name
        },
        role=user.role
    )

@router.post("/forgot-password", response_model=ForgotPasswordResponse)
async def forgot_password(request: ForgotPasswordRequest, db: AsyncSession = Depends(get_db)):
    """
    Request password reset. Sends reset link to user's email.
    """
    # Validate email format
    if not validate_email(request.email):
        raise HTTPException(status_code=400, detail="Invalid email format")
    
    # Find user by email
    result = await db.execute(select(User).where(User.email == request.email))
    user = result.scalar_one_or_none()
    
    # Always return success message (security: don't reveal if email exists)
    # But only send email if user exists
    if user:
        # Generate secure random token
        reset_token = secrets.token_urlsafe(32)
        
        # Set expiration (1 hour from now)
        expires_at = get_ist_now() + timedelta(hours=1)
        
        # Invalidate any existing unused tokens for this user
        existing_tokens_result = await db.execute(
            select(PasswordResetToken)
            .where(
                and_(
                    PasswordResetToken.user_id == user.id,
                    PasswordResetToken.used == False
                )
            )
        )
        for token in existing_tokens_result.scalars().all():
            token.used = True
        
        # Create new reset token
        reset_token_record = PasswordResetToken(
            user_id=user.id,
            token=reset_token,
            expires_at=expires_at,
            used=False
        )
        db.add(reset_token_record)
        await db.commit()
        
        # Send reset email
        try:
            send_password_reset_email(user.email, reset_token)
        except Exception as e:
            # Log error but don't fail the request
            logger.error(f"Failed to send password reset email: {e}")
        
        # In development mode, also return the reset link in the response
        reset_link = None
        if IS_DEVELOPMENT:
            frontend_url = os.getenv("FRONTEND_URL", "http://localhost:3000")
            reset_link = f"{frontend_url}/reset-password?token={reset_token}"
        
        # Always return success (security best practice)
        # In development, also include the reset link
        return ForgotPasswordResponse(
            message="If an account with that email exists, a password reset link has been sent.",
            reset_link=reset_link
        )
    
    # Always return success (security best practice)
    return ForgotPasswordResponse(
        message="If an account with that email exists, a password reset link has been sent."
    )

@router.post("/reset-password", response_model=ResetPasswordResponse)
async def reset_password(request: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    """
    Reset password using the reset token.
    """
    # Validate password strength
    if not validate_password(request.new_password):
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    
    # Find the reset token
    result = await db.execute(
        select(PasswordResetToken)
        .where(PasswordResetToken.token == request.token)
    )
    reset_token_record = result.scalar_one_or_none()
    
    if not reset_token_record:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")
    
    # Check if token is already used
    if reset_token_record.used:
        raise HTTPException(status_code=400, detail="This reset token has already been used")
    
    # Check if token is expired
    if reset_token_record.expires_at < get_ist_now():
        raise HTTPException(status_code=400, detail="This reset token has expired")
    
    # Get the user
    result = await db.execute(select(User).where(User.id == reset_token_record.user_id))
    user = result.scalar_one_or_none()
    
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Update password
    user.hashed_password = hash_password(request.new_password)
    
    # Mark token as used
    reset_token_record.used = True
    
    await db.commit()
    
    return ResetPasswordResponse(
        message="Password has been reset successfully. You can now login with your new password."
    )
