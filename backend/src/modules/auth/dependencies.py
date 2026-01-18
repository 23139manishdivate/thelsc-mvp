"""
Authentication Utilities

Moved from backend/app/utils/auth.py to backend/src/modules/auth/dependencies.py

This module provides authentication dependencies for FastAPI routes.
It supports both:
1. Legacy JWT authentication (using local JWTs)
2. Clerk JWT authentication (using Clerk's JWKS)
"""

from fastapi import Depends, HTTPException, Header, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional
import logging
import jwt

from src.core.database import get_db
from src.core.config import SECRET_KEY, ALGORITHM
from src.shared.models import User
from src.modules.users.clerk_auth import verify_clerk_token, get_current_user_clerk

logger = logging.getLogger(__name__)


def is_clerk_token(token: str) -> bool:
    """
    Check if a token appears to be a Clerk JWT.
    
    Clerk tokens have a specific structure and are signed with RS256.
    Legacy tokens are signed with HS256.
    """
    try:
        header = jwt.get_unverified_header(token)
        return header.get("alg") == "RS256"
    except Exception:
        return False


async def get_current_user(
    authorization: str = Header(...),
    db: AsyncSession = Depends(get_db)
) -> User:
    """
    Extract user from JWT token (supports both legacy and Clerk tokens).
    
    This function auto-detects the token type and uses the appropriate
    verification method:
    - RS256 tokens -> Clerk verification (JWKS)
    - HS256 tokens -> Legacy verification (shared secret)
    """
    try:
        token = authorization.replace("Bearer ", "")
        
        if is_clerk_token(token):
            return await get_current_user_clerk(authorization, db)
        else:
            payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
            user_id = payload.get("user_id")
            
            if user_id is None:
                raise HTTPException(status_code=401, detail="Invalid token")
                
            result = await db.execute(select(User).where(User.id == user_id))
            user = result.scalar_one_or_none()
            
            if user is None:
                raise HTTPException(status_code=401, detail="User not found")
                
            return user
            
    except HTTPException:
        raise
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.PyJWTError as e:
        logger.error(f"JWT verification failed: {type(e).__name__}: {e}")
        raise HTTPException(status_code=401, detail="Invalid token")
    except Exception as e:
        logger.error(f"Authentication failed: {type(e).__name__}: {e}")
        raise HTTPException(status_code=401, detail="Authentication failed")


async def get_optional_user(
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db)
) -> Optional[User]:
    """
    Get the current user if authenticated, or None if not.
    """
    if not authorization:
        return None
    
    try:
        return await get_current_user(authorization, db)
    except HTTPException:
        return None
