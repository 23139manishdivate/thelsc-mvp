"""
Auth Router

Moved from backend/app/routers/auth.py to backend/src/modules/auth/router.py
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from src.core.database import get_db
from src.core.config import SECRET_KEY, ALGORITHM
from src.shared.models import User, Vendor, CustomerProfile, PasswordResetToken
from src.shared.schemas import (
    RegisterRequest, LoginRequest, LoginResponse,
    ForgotPasswordRequest, ForgotPasswordResponse,
    ResetPasswordRequest, ResetPasswordResponse
)
from src.modules.auth.password import hash_password, verify_password
from src.shared.utils.email import send_password_reset_email
from src.shared.timezone import get_ist_now
import jwt
from datetime import datetime, timedelta
import re
import secrets
import logging
import os

logger = logging.getLogger(__name__)

IS_DEVELOPMENT = os.getenv("ENVIRONMENT", "development").lower() == "development"

router = APIRouter(prefix="/auth", tags=["Authentication"])


def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=1440)  # 24 hours
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def validate_email(email: str) -> bool:
    pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
    return re.match(pattern, email) is not None


def validate_phone(phone: str) -> bool:
    return phone.isdigit() and len(phone) == 10


def validate_password(password: str) -> bool:
    return len(password) >= 6


@router.post("/register", response_model=LoginResponse)
async def register(request: RegisterRequest, db: AsyncSession = Depends(get_db)):
    if not validate_email(request.email):
        raise HTTPException(status_code=400, detail="Invalid email format")
    
    if not validate_phone(request.phone):
        raise HTTPException(status_code=400, detail="Phone number must be 10 digits")
    
    if not validate_password(request.password):
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    
    if request.role not in ['customer', 'vendor']:
        raise HTTPException(status_code=400, detail="Role must be 'customer' or 'vendor'")
    
    result = await db.execute(select(User).where(User.email == request.email))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")
    
    result = await db.execute(select(User).where(User.phone == request.phone))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Phone number already registered")
    
    user = User(
        phone=request.phone,
        email=request.email,
        hashed_password=hash_password(request.password),
        role=request.role,
        name=request.name
    )
    db.add(user)
    await db.flush()
    
    if request.role == 'customer':
        customer_profile = CustomerProfile(
            user_id=user.id,
            current_address="Address not set"
        )
        db.add(customer_profile)
    else:
        vendor = Vendor(
            user_id=user.id,
            business_name=request.name,
            address="Address not set",
            service_areas=[],
            is_active=False
        )
        db.add(vendor)
    
    await db.commit()
    await db.refresh(user)
    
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
    if not validate_email(request.email):
        raise HTTPException(status_code=400, detail="Invalid email format")
    
    result = await db.execute(select(User).where(User.email == request.email))
    user = result.scalar_one_or_none()
    
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    if not verify_password(request.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    if request.role:
        if user.role != request.role:
            if request.role == 'customer':
                raise HTTPException(status_code=401, detail="Invalid login. Please use Vendor Login.")
            else:
                raise HTTPException(status_code=401, detail="Invalid login. Please use Customer Login.")
    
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
    if not validate_email(request.email):
        raise HTTPException(status_code=400, detail="Invalid email format")
    
    result = await db.execute(select(User).where(User.email == request.email))
    user = result.scalar_one_or_none()
    
    if user:
        reset_token = secrets.token_urlsafe(32)
        expires_at = get_ist_now() + timedelta(hours=1)
        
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
        
        reset_token_record = PasswordResetToken(
            user_id=user.id,
            token=reset_token,
            expires_at=expires_at,
            used=False
        )
        db.add(reset_token_record)
        await db.commit()
        
        try:
            send_password_reset_email(user.email, reset_token)
        except Exception as e:
            logger.error(f"Failed to send password reset email: {e}")
        
        reset_link = None
        if IS_DEVELOPMENT:
            frontend_url = os.getenv("FRONTEND_URL", "http://localhost:3000")
            reset_link = f"{frontend_url}/reset-password?token={reset_token}"
        
        return ForgotPasswordResponse(
            message="If an account with that email exists, a password reset link has been sent.",
            reset_link=reset_link
        )
    
    return ForgotPasswordResponse(
        message="If an account with that email exists, a password reset link has been sent."
    )


@router.post("/reset-password", response_model=ResetPasswordResponse)
async def reset_password(request: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    if not validate_password(request.new_password):
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    
    result = await db.execute(
        select(PasswordResetToken)
        .where(PasswordResetToken.token == request.token)
    )
    reset_token_record = result.scalar_one_or_none()
    
    if not reset_token_record:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")
    
    if reset_token_record.used:
        raise HTTPException(status_code=400, detail="This reset token has already been used")
    
    if reset_token_record.expires_at < get_ist_now():
        raise HTTPException(status_code=400, detail="This reset token has expired")
    
    result = await db.execute(select(User).where(User.id == reset_token_record.user_id))
    user = result.scalar_one_or_none()
    
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    user.hashed_password = hash_password(request.new_password)
    reset_token_record.used = True
    
    await db.commit()
    
    return ResetPasswordResponse(
        message="Password has been reset successfully. You can now login with your new password."
    )
