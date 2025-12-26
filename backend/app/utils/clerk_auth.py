"""
Clerk JWT Authentication Utilities

This module provides utilities for verifying Clerk JWT tokens using JWKS (JSON Web Key Set).
It handles token verification, user extraction, and database sync for Clerk-authenticated users.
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

from ..database import get_db
from ..models import User

logger = logging.getLogger(__name__)

# Environment configuration
CLERK_JWKS_URL = os.getenv("CLERK_JWKS_URL", "")
CLERK_ISSUER = os.getenv("CLERK_ISSUER", "")
CLERK_SECRET_KEY = os.getenv("CLERK_SECRET_KEY", "")
CLERK_AUTHORIZED_PARTIES = os.getenv("CLERK_AUTHORIZED_PARTIES", "http://localhost:3000,http://127.0.0.1:3000")

# Parse authorized parties into a list
AUTHORIZED_PARTIES = [party.strip() for party in CLERK_AUTHORIZED_PARTIES.split(",") if party.strip()]

# JWKS client caching
_jwks_client: Optional[PyJWKClient] = None
_jwks_last_refresh: Optional[datetime] = None
_jwks_cache_duration = timedelta(hours=1)


def get_jwks_client() -> PyJWKClient:
    """
    Get or create a cached JWKS client.
    
    The client is refreshed every hour to ensure we have up-to-date keys
    while avoiding excessive network requests.
    
    Returns:
        PyJWKClient: The JWKS client for fetching signing keys.
        
    Raises:
        HTTPException: If CLERK_JWKS_URL is not configured.
    """
    global _jwks_client, _jwks_last_refresh
    
    if not CLERK_JWKS_URL:
        raise HTTPException(
            status_code=500,
            detail="Clerk JWKS URL not configured. Set CLERK_JWKS_URL environment variable."
        )
    
    now = datetime.utcnow()
    
    # Refresh JWKS client if it's stale or doesn't exist
    should_refresh = (
        _jwks_client is None or
        _jwks_last_refresh is None or
        (now - _jwks_last_refresh > _jwks_cache_duration)
    )
    
    if should_refresh:
        logger.info(f"Initializing/refreshing JWKS client from {CLERK_JWKS_URL}")
        _jwks_client = PyJWKClient(CLERK_JWKS_URL)
        _jwks_last_refresh = now
    
    return _jwks_client


def verify_clerk_token(token: str) -> Dict[str, Any]:
    """
    Verify a Clerk JWT token and return its payload.
    
    This function:
    1. Fetches the signing key from Clerk's JWKS endpoint
    2. Verifies the token signature using RS256 algorithm
    3. Validates the issuer claim
    4. Checks token expiration and not-before claims
    5. Optionally validates the authorized party (azp) claim
    
    Args:
        token: The JWT token string (without "Bearer " prefix).
        
    Returns:
        dict: The decoded token payload containing claims like:
            - sub: The Clerk user ID
            - email: User's email address
            - exp: Expiration timestamp
            - iat: Issued-at timestamp
            - nbf: Not-before timestamp
            - iss: Issuer (Clerk Frontend API URL)
            - azp: Authorized party (origin URL)
            
    Raises:
        HTTPException: If token verification fails for any reason.
    """
    try:
        # Get the signing key from JWKS
        jwks_client = get_jwks_client()
        signing_key = jwks_client.get_signing_key_from_jwt(token)
        
        # Verify and decode the token
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            issuer=CLERK_ISSUER if CLERK_ISSUER else None,
            options={
                "verify_aud": False,  # Clerk doesn't use audience claim
                "verify_iss": bool(CLERK_ISSUER),
                "verify_exp": True,
                "verify_nbf": True,
            }
        )
        
        # Validate authorized party (azp) claim if present
        # This helps prevent CSRF attacks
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
        raise HTTPException(
            status_code=401,
            detail="Token has expired. Please sign in again."
        )
    except jwt.ImmatureSignatureError:
        logger.warning("Clerk token not yet valid (nbf claim)")
        raise HTTPException(
            status_code=401,
            detail="Token is not yet valid."
        )
    except jwt.InvalidIssuerError:
        logger.warning(f"Invalid issuer in Clerk token. Expected: {CLERK_ISSUER}")
        raise HTTPException(
            status_code=401,
            detail="Invalid token issuer."
        )
    except PyJWKClientError as e:
        logger.error(f"Failed to fetch JWKS: {e}")
        raise HTTPException(
            status_code=500,
            detail="Failed to verify token. Please try again."
        )
    except jwt.PyJWTError as e:
        logger.error(f"JWT verification failed: {e}")
        raise HTTPException(
            status_code=401,
            detail=f"Invalid token: {str(e)}"
        )
    except Exception as e:
        logger.error(f"Unexpected error verifying token: {e}")
        raise HTTPException(
            status_code=401,
            detail="Authentication failed."
        )


def extract_token_from_header(authorization: str) -> str:
    """
    Extract the JWT token from an Authorization header.
    
    Supports both "Bearer <token>" format and raw token.
    
    Args:
        authorization: The Authorization header value.
        
    Returns:
        str: The extracted token.
        
    Raises:
        HTTPException: If the header format is invalid.
    """
    if not authorization:
        raise HTTPException(
            status_code=401,
            detail="Authorization header is required."
        )
    
    # Handle "Bearer <token>" format
    if authorization.startswith("Bearer "):
        return authorization[7:]
    
    # Assume it's a raw token
    return authorization


async def get_current_user_clerk(
    authorization: str = Header(..., description="JWT token from Clerk"),
    db: AsyncSession = Depends(get_db)
) -> User:
    """
    FastAPI dependency to get the current user from a Clerk JWT token.
    
    This function:
    1. Extracts the JWT from the Authorization header
    2. Verifies the token with Clerk's JWKS
    3. Looks up the user in the local database by clerk_id
    
    Args:
        authorization: The Authorization header containing the JWT.
        db: Database session (injected).
        
    Returns:
        User: The authenticated user from the database.
        
    Raises:
        HTTPException: 401 if authentication fails.
        HTTPException: 404 if user exists in Clerk but not in local DB.
    """
    try:
        # Extract and verify token
        token = extract_token_from_header(authorization)
        payload = verify_clerk_token(token)
        
        # Extract Clerk user ID (stored in 'sub' claim)
        clerk_id = payload.get("sub")
        if not clerk_id:
            raise HTTPException(
                status_code=401,
                detail="Invalid token: missing user identifier."
            )
        
        # Look up user by clerk_id
        result = await db.execute(
            select(User).where(User.clerk_id == clerk_id)
        )
        user = result.scalar_one_or_none()
        
        if not user:
            # User exists in Clerk but not synced to our database
            # This is expected on first login - frontend should call /users/sync
            raise HTTPException(
                status_code=404,
                detail="User not found. Please complete profile setup."
            )
        
        return user
        
    except HTTPException:
        # Re-raise HTTP exceptions as-is
        raise
    except Exception as e:
        logger.error(f"Authentication failed: {e}")
        raise HTTPException(
            status_code=401,
            detail="Authentication failed."
        )


async def get_optional_user_clerk(
    authorization: Optional[str] = Header(None, description="Optional JWT token from Clerk"),
    db: AsyncSession = Depends(get_db)
) -> Optional[User]:
    """
    FastAPI dependency for optional authentication.
    
    Returns the user if a valid token is provided, or None if no token or invalid token.
    Useful for endpoints that have different behavior for authenticated/unauthenticated users.
    
    Args:
        authorization: Optional Authorization header.
        db: Database session (injected).
        
    Returns:
        User or None: The authenticated user, or None if not authenticated.
    """
    if not authorization:
        return None
    
    try:
        return await get_current_user_clerk(authorization, db)
    except HTTPException:
        return None


def get_clerk_user_metadata(payload: Dict[str, Any]) -> Tuple[str, str, Optional[str]]:
    """
    Extract user metadata from Clerk JWT payload.
    
    Clerk stores metadata in specific claims:
    - publicMetadata: Readable in JWT, used for role
    - unsafeMetadata: Set during sign-up, needs to be promoted
    
    Args:
        payload: The decoded JWT payload.
        
    Returns:
        Tuple of (email, role, name)
    """
    # Email is typically in the payload
    email = payload.get("email", "")
    
    # Role can be in public metadata or unsafe metadata
    metadata = payload.get("public_metadata", {}) or payload.get("publicMetadata", {})
    unsafe_metadata = payload.get("unsafe_metadata", {}) or payload.get("unsafeMetadata", {})
    
    role = metadata.get("role") or unsafe_metadata.get("role", "customer")
    name = unsafe_metadata.get("name", "")
    
    return email, role, name
