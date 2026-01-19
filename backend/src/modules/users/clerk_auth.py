"""
Clerk JWT Authentication Utilities

This module provides utilities for verified Clerk JWT tokens.
Moved from backend/app/utils/clerk_auth.py to src/modules/users/clerk_auth.py
"""

import os
import logging
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, Tuple

import httpx
import jwt
from jwt import PyJWKClient, PyJWKClientError
from fastapi import Depends, HTTPException, Header
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

# Updated import to point to new core location via compatibility layer or direct
from src.core.database import get_db
# Models still in old location for now
from src.shared.models import User

logger = logging.getLogger(__name__)

# Environment configuration
CLERK_JWKS_URL = os.getenv("CLERK_JWKS_URL", "")
CLERK_ISSUER = os.getenv("CLERK_ISSUER", "")
CLERK_SECRET_KEY = os.getenv("CLERK_SECRET_KEY", "")

# Authorized parties - where tokens can originate from
# Include production domains by default to prevent deployment issues
CLERK_AUTHORIZED_PARTIES = os.getenv(
    "CLERK_AUTHORIZED_PARTIES", 
    "http://localhost:3000,http://127.0.0.1:3000,https://www.thelsc.in,https://thelsc.in,https://thelsc-mvp.vercel.app"
)

# Parse authorized parties into a list
AUTHORIZED_PARTIES = [party.strip() for party in CLERK_AUTHORIZED_PARTIES.split(",") if party.strip()]
logger.info(f"Clerk authorized parties: {AUTHORIZED_PARTIES}")

# JWKS client caching
_jwks_client: Optional[PyJWKClient] = None
_jwks_last_refresh: Optional[datetime] = None
_jwks_cache_duration = timedelta(hours=1)


def get_jwks_client() -> PyJWKClient:
    global _jwks_client, _jwks_last_refresh
    
    if not CLERK_JWKS_URL:
        # Don't crash if env var missing, just fail when used
        return None
    
    now = datetime.utcnow()
    
    should_refresh = (
        _jwks_client is None or
        _jwks_last_refresh is None or
        (now - _jwks_last_refresh > _jwks_cache_duration)
    )
    
    if should_refresh:
        logger.info(f"Initializing/refreshing JWKS client from {CLERK_JWKS_URL}")
        # Add timeout to prevent hanging on network issues
        _jwks_client = PyJWKClient(
            CLERK_JWKS_URL, 
            lifespan=3600,  # 1 hour key lifespan
            timeout=10  # 10 second timeout for JWKS fetch
        )
        _jwks_last_refresh = now
    
    return _jwks_client


# Cache for signing keys
_signing_key_cache: Dict[str, Any] = {}
_signing_key_cache_time: Dict[str, datetime] = {}
_key_cache_duration = timedelta(minutes=30)


def get_cached_signing_key(token: str):
    global _signing_key_cache, _signing_key_cache_time
    
    try:
        header = jwt.get_unverified_header(token)
        kid = header.get("kid")
    except Exception:
        kid = None
    
    now = datetime.utcnow()
    
    if kid and kid in _signing_key_cache:
        cache_time = _signing_key_cache_time.get(kid)
        if cache_time and (now - cache_time) < _key_cache_duration:
            return _signing_key_cache[kid]
    
    jwks_client = get_jwks_client()
    if not jwks_client:
         raise HTTPException(
            status_code=500,
            detail="Clerk JWKS URL not configured."
        )

    signing_key = jwks_client.get_signing_key_from_jwt(token)
    
    if kid:
        _signing_key_cache[kid] = signing_key
        _signing_key_cache_time[kid] = now
    
    return signing_key


def verify_clerk_token(token: str) -> Dict[str, Any]:
    try:
        signing_key = get_cached_signing_key(token)
        
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            issuer=CLERK_ISSUER if CLERK_ISSUER else None,
            options={
                "verify_aud": False,
                "verify_iss": bool(CLERK_ISSUER),
                "verify_exp": True,
                "verify_nbf": True,
            }
        )
        
        # Log successful verification details in production for now
        # logger.info(f"Token verified! Issuer: {payload.get('iss')}, Expected: {CLERK_ISSUER}")
        
        azp = payload.get("azp")
        if azp and AUTHORIZED_PARTIES and azp not in AUTHORIZED_PARTIES:
            logger.warning(f"Invalid azp claim: {azp}. Expected one of: {AUTHORIZED_PARTIES}")
            raise HTTPException(
                status_code=401,
                detail="Invalid token: unauthorized origin"
            )
        
        return payload
        
    except jwt.ExpiredSignatureError:
        logger.warning("Clerk token has expired")
        raise HTTPException(status_code=401, detail="Token has expired. Please sign in again.")
    except jwt.ImmatureSignatureError:
        logger.warning("Clerk token not yet valid")
        raise HTTPException(status_code=401, detail="Token is not yet valid.")
    except jwt.InvalidIssuerError:
        logger.warning(f"Invalid issuer. Expected: {CLERK_ISSUER}")
        raise HTTPException(status_code=401, detail="Invalid token issuer.")
    except PyJWKClientError as e:
        logger.error(f"Failed to fetch JWKS: {e}")
        raise HTTPException(status_code=500, detail="Failed to verify token.")
    except jwt.PyJWTError as e:
        logger.error(f"JWT verification failed: {e}")
        raise HTTPException(status_code=401, detail=f"Invalid token: {str(e)}")
    except (TimeoutError, ConnectionError, OSError) as e:
        # Network-related errors - log and fail gracefully
        logger.error(f"Network error during token verification: {type(e).__name__}: {e}")
        raise HTTPException(status_code=503, detail="Authentication service temporarily unavailable. Please try again.")
    except Exception as e:
        logger.error(f"Unexpected error during token verification: {type(e).__name__}: {e}")
        raise HTTPException(status_code=401, detail="Authentication failed.")


def extract_token_from_header(authorization: str) -> str:
    if not authorization:
        raise HTTPException(status_code=401, detail="Authorization header is required.")
    
    if authorization.startswith("Bearer "):
        return authorization[7:]
    
    return authorization


async def get_current_user_clerk(
    authorization: str = Header(..., description="JWT token from Clerk"),
    db: AsyncSession = Depends(get_db)
) -> User:
    try:
        token = extract_token_from_header(authorization)
        payload = verify_clerk_token(token)
        
        clerk_id = payload.get("sub")
        if not clerk_id:
            raise HTTPException(status_code=401, detail="Invalid token: missing user identifier.")
        
        result = await db.execute(select(User).where(User.clerk_id == clerk_id))
        user = result.scalar_one_or_none()
        
        if not user:
            raise HTTPException(status_code=404, detail="User not found. Please complete profile setup.")
        
        return user
        
    except HTTPException:
        raise
    except (TimeoutError, ConnectionError, OSError) as e:
        # Network-related errors should return 503, not 401
        logger.error(f"Authentication network error: {type(e).__name__}: {e}")
        raise HTTPException(status_code=503, detail="Authentication service temporarily unavailable. Please try again.")
    except Exception as e:
        logger.error(f"Authentication failed: {type(e).__name__}: {e}")
        raise HTTPException(status_code=401, detail="Authentication failed.")


async def get_optional_user_clerk(
    authorization: Optional[str] = Header(None, description="Optional JWT token from Clerk"),
    db: AsyncSession = Depends(get_db)
) -> Optional[User]:
    if not authorization:
        return None
    try:
        return await get_current_user_clerk(authorization, db)
    except HTTPException:
        return None

def get_clerk_user_metadata(payload: Dict[str, Any]) -> Tuple[str, str, Optional[str]]:
    email = payload.get("email", "")
    metadata = payload.get("public_metadata", {}) or payload.get("publicMetadata", {})
    unsafe_metadata = payload.get("unsafe_metadata", {}) or payload.get("unsafeMetadata", {})
    
    role = metadata.get("role") or unsafe_metadata.get("role", "customer")
    name = unsafe_metadata.get("name", "")
    
    return email, role, name
