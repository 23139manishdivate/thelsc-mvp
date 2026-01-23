"""
Caching Utilities for TheLSC Backend

This module provides in-memory caching with TTL (Time-To-Live) for API responses.
For MVP scale, in-memory caching is sufficient. Redis caching can be added later.

Reference: ACTION_PLAN.md - Phase 1 Caching Strategy
"""

import time
import logging
import asyncio
from typing import Any, Optional, Dict, Callable, TypeVar
from functools import wraps
import hashlib
import json

logger = logging.getLogger(__name__)

# Type variable for generic return types
T = TypeVar('T')


class InMemoryCache:
    """
    Simple in-memory cache with TTL support.
    
    Thread-safe for async operations using asyncio.Lock.
    Suitable for single-instance deployments (Render, Azure App Service).
    
    For multi-instance deployments, use Redis caching instead.
    """
    
    def __init__(self, default_ttl: int = 300):
        """
        Initialize cache.
        
        Args:
            default_ttl: Default time-to-live in seconds (default: 5 minutes)
        """
        self._cache: Dict[str, tuple[Any, float]] = {}  # key -> (value, expires_at)
        self._lock = asyncio.Lock()
        self._default_ttl = default_ttl
        self._hit_count = 0
        self._miss_count = 0
    
    async def get(self, key: str) -> Optional[Any]:
        """
        Get a value from cache.
        
        Args:
            key: Cache key
            
        Returns:
            Cached value or None if not found/expired
        """
        async with self._lock:
            if key not in self._cache:
                self._miss_count += 1
                return None
            
            value, expires_at = self._cache[key]
            
            if time.time() > expires_at:
                # Expired, remove and return None
                del self._cache[key]
                self._miss_count += 1
                return None
            
            self._hit_count += 1
            return value
    
    async def set(self, key: str, value: Any, ttl: Optional[int] = None) -> None:
        """
        Set a value in cache.
        
        Args:
            key: Cache key
            value: Value to cache
            ttl: Time-to-live in seconds (uses default if not specified)
        """
        ttl = ttl if ttl is not None else self._default_ttl
        expires_at = time.time() + ttl
        
        async with self._lock:
            self._cache[key] = (value, expires_at)
    
    async def delete(self, key: str) -> bool:
        """
        Delete a key from cache.
        
        Args:
            key: Cache key
            
        Returns:
            True if key was deleted, False if not found
        """
        async with self._lock:
            if key in self._cache:
                del self._cache[key]
                return True
            return False
    
    async def clear(self) -> int:
        """
        Clear all cached values.
        
        Returns:
            Number of items cleared
        """
        async with self._lock:
            count = len(self._cache)
            self._cache.clear()
            return count
    
    async def cleanup_expired(self) -> int:
        """
        Remove expired entries from cache.
        
        Returns:
            Number of expired entries removed
        """
        async with self._lock:
            now = time.time()
            expired_keys = [
                key for key, (_, expires_at) in self._cache.items()
                if now > expires_at
            ]
            for key in expired_keys:
                del self._cache[key]
            return len(expired_keys)
    
    def get_stats(self) -> Dict[str, Any]:
        """
        Get cache statistics.
        
        Returns:
            Dictionary with hit/miss counts and cache size
        """
        total = self._hit_count + self._miss_count
        hit_rate = (self._hit_count / total * 100) if total > 0 else 0
        
        return {
            "size": len(self._cache),
            "hits": self._hit_count,
            "misses": self._miss_count,
            "hit_rate_percent": round(hit_rate, 2)
        }


# Global cache instances for different purposes
# Vendor cache: 5-minute TTL (vendors change rarely)
vendor_cache = InMemoryCache(default_ttl=300)

# Menu cache: 2-minute TTL (menu items might change more often)
menu_cache = InMemoryCache(default_ttl=120)

# General API cache: 1-minute TTL
api_cache = InMemoryCache(default_ttl=60)


def make_cache_key(*args, **kwargs) -> str:
    """
    Create a cache key from arguments.
    
    Args:
        *args: Positional arguments to include in key
        **kwargs: Keyword arguments to include in key
        
    Returns:
        MD5 hash of the serialized arguments
    """
    key_parts = list(args) + sorted(kwargs.items())
    key_str = json.dumps(key_parts, sort_keys=True, default=str)
    return hashlib.md5(key_str.encode()).hexdigest()


def cached(cache: InMemoryCache, ttl: Optional[int] = None, key_prefix: str = ""):
    """
    Decorator to cache async function results.
    
    Usage:
        @cached(vendor_cache, ttl=300, key_prefix="vendors")
        async def get_vendors(area: str = None):
            ...
    
    Args:
        cache: Cache instance to use
        ttl: Time-to-live in seconds (uses cache default if not specified)
        key_prefix: Prefix for cache keys
    """
    def decorator(func: Callable) -> Callable:
        @wraps(func)
        async def wrapper(*args, **kwargs):
            # Build cache key from function name and arguments
            cache_key = f"{key_prefix}:{func.__name__}:{make_cache_key(*args, **kwargs)}"
            
            # Try to get from cache
            cached_result = await cache.get(cache_key)
            if cached_result is not None:
                logger.debug(f"[Cache] HIT: {cache_key}")
                return cached_result
            
            # Cache miss - call function
            logger.debug(f"[Cache] MISS: {cache_key}")
            result = await func(*args, **kwargs)
            
            # Store in cache
            await cache.set(cache_key, result, ttl)
            
            return result
        
        return wrapper
    return decorator


async def invalidate_vendor_cache() -> int:
    """
    Invalidate all vendor-related cache entries.
    
    Call this when vendor data is modified (profile update, menu change, etc.)
    
    Returns:
        Number of entries cleared
    """
    count = await vendor_cache.clear()
    logger.info(f"[Cache] Invalidated {count} vendor cache entries")
    return count


async def invalidate_menu_cache(vendor_id: Optional[str] = None) -> int:
    """
    Invalidate menu cache entries.
    
    Args:
        vendor_id: If specified, only invalidate for this vendor (not implemented yet)
        
    Returns:
        Number of entries cleared
    """
    # For now, clear all menu cache
    # TODO: Implement per-vendor invalidation
    count = await menu_cache.clear()
    logger.info(f"[Cache] Invalidated {count} menu cache entries")
    return count


async def get_all_cache_stats() -> Dict[str, Any]:
    """
    Get statistics from all cache instances.
    
    Returns:
        Dictionary with stats for each cache
    """
    return {
        "vendor_cache": vendor_cache.get_stats(),
        "menu_cache": menu_cache.get_stats(),
        "api_cache": api_cache.get_stats()
    }
