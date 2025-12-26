"""
Authentication Utilities

This module provides authentication dependencies for FastAPI routes.
It supports both:
1. Legacy JWT authentication (using local JWTs)
2. Clerk JWT authentication (using Clerk's JWKS)

The get_current_user function auto-detects which authentication method is being used.
"""

from fastapi import Depends, HTTPException, Header, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional
import logging

from ..database import get_db
from ..models import User
from ..config import SECRET_KEY, ALGORITHM
import jwt

# Import Clerk auth utilities
from .clerk_auth import verify_clerk_token, get_current_user_clerk

logger = logging.getLogger(__name__)


def is_clerk_token(token: str) -> bool:
    """
    Check if a token appears to be a Clerk JWT.
    
    Clerk tokens have a specific structure and are signed with RS256.
    Legacy tokens are signed with HS256.
    
    Args:
        token: The JWT token to check.
        
    Returns:
        bool: True if the token appears to be from Clerk.
    """
    try:
        # Decode header without verification to check algorithm
        header = jwt.get_unverified_header(token)
        # Clerk uses RS256, legacy uses HS256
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
    
    Args:
        authorization: The Authorization header value.
        db: Database session.
        
    Returns:
        User: The authenticated user.
        
    Raises:
        HTTPException: 401 if authentication fails.
    """
    try:
        # Remove "Bearer " prefix if present
        token = authorization.replace("Bearer ", "")
        
        # Detect token type and verify accordingly
        if is_clerk_token(token):
            # Use Clerk verification
            return await get_current_user_clerk(authorization, db)
        else:
            # Use legacy verification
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
        # Re-raise HTTP exceptions as-is
        raise
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.PyJWTError as e:
        logger.error(f"JWT verification failed: {e}")
        raise HTTPException(status_code=401, detail="Invalid token")
    except Exception as e:
        logger.error(f"Authentication failed: {e}")
        raise HTTPException(status_code=401, detail="Authentication failed")


async def get_optional_user(
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db)
) -> Optional[User]:
    """
    Get the current user if authenticated, or None if not.
    
    Useful for endpoints that have different behavior for
    authenticated vs unauthenticated users.
    
    Args:
        authorization: Optional Authorization header.
        db: Database session.
        
    Returns:
        User or None
    """
    if not authorization:
        return None
    
    try:
        return await get_current_user(authorization, db)
    except HTTPException:
        return None
