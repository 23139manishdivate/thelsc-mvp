from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from ..database import get_db
from ..models import User, Vendor, CustomerProfile
from ..schemas import RegisterRequest, LoginRequest, LoginResponse
from ..utils.password import hash_password, verify_password
import jwt
from datetime import datetime, timedelta
import re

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

