"""
Rate Limiter using Redis

Implements sliding window rate limiting:
- Anonymous users: 30 requests/minute
- Authenticated users: 100 requests/minute
- Premium users: 500 requests/minute
"""

import logging
from typing import Optional
from datetime import datetime
import redis.asyncio as redis
import os

logger = logging.getLogger(__name__)

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")

# Rate limit tiers (requests per minute)
RATE_LIMITS = {
    "anonymous": 30,
    "authenticated": 100,
    "premium": 500,
}


async def check_rate_limit(
    identifier: str,
    tier: str = "anonymous",
    window_seconds: int = 60
) -> tuple[bool, int, int]:
    """
    Check if request is within rate limit.
    
    Returns:
        (allowed: bool, remaining: int, reset_in: int)
    """
    try:
        client = redis.from_url(REDIS_URL, decode_responses=True)
        limit = RATE_LIMITS.get(tier, RATE_LIMITS["anonymous"])
        key = f"ratelimit:{tier}:{identifier}"
        
        # Increment counter
        count = await client.incr(key)
        
        # Set expiry on first request
        if count == 1:
            await client.expire(key, window_seconds)
        
        # Get TTL for reset time
        ttl = await client.ttl(key)
        
        allowed = count <= limit
        remaining = max(0, limit - count)
        
        await client.close()
        
        return (allowed, remaining, ttl)
        
    except Exception as e:
        logger.warning(f"Rate limit check failed: {e}")
        # Fail open - allow request if Redis is down
        return (True, 999, 60)


# FastAPI Dependency
from fastapi import Request, HTTPException

async def rate_limit_dependency(request: Request):
    """FastAPI dependency for rate limiting."""
    # Get identifier (user ID or IP)
    user = getattr(request.state, "user", None)
    
    if user:
        identifier = str(user.id)
        # Check if user has is_premium attribute, safely default to False
        is_premium = getattr(user, "is_premium", False)
        tier = "premium" if is_premium else "authenticated"
    else:
        identifier = request.client.host if request.client else "unknown"
        tier = "anonymous"
    
    allowed, remaining, reset_in = await check_rate_limit(identifier, tier)
    
    # Add headers
    request.state.rate_limit_remaining = remaining
    request.state.rate_limit_reset = reset_in
    
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail=f"Rate limit exceeded. Try again in {reset_in} seconds."
        )
