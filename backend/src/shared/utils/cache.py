"""
Backend Cache Utility for TheLSC MVP

Provides simple in-memory caching with TTL (Time To Live) for frequently
accessed data to reduce database load and improve response times.

Usage:
    from app.utils.cache import get_cached_or_fetch, invalidate_cache

    @router.get("/vendors")
    async def get_vendors(area: str = None, db: AsyncSession = Depends(get_db)):
        cache_key = f"vendors:{area or 'all'}"
        
        async def fetch_vendors():
            return await vendor_service.get_vendors(db, area)
        
        return await get_cached_or_fetch(cache_key, fetch_vendors, ttl_seconds=120)
"""

from datetime import datetime, timedelta
from typing import TypeVar, Callable, Any, Optional, Dict, List, Tuple
import asyncio
import logging

logger = logging.getLogger(__name__)

T = TypeVar('T')

# In-memory cache storage
# Format: { key: (data, expiry_time) }
_cache: Dict[str, Tuple[Any, datetime]] = {}

# Cache statistics for monitoring
_stats = {
    "hits": 0,
    "misses": 0,
    "invalidations": 0,
}


async def get_cached_or_fetch(
    key: str,
    fetch_fn: Callable[[], Any],
    ttl_seconds: int = 300
) -> Any:
    """
    Get data from cache or fetch from source if expired/missing.
    
    This implements a write-through cache pattern:
    1. Check if key exists and is not expired
    2. If valid cache exists, return it (cache hit)
    3. If not, fetch fresh data, store in cache, and return
    
    Args:
        key: Unique cache key (e.g., "vendors:all", "orders:vendor_123")
        fetch_fn: Async function that returns fresh data (called on cache miss)
        ttl_seconds: Time to live in seconds (default 5 minutes)
    
    Returns:
        Cached or freshly fetched data
    
    Example:
        async def fetch_vendors():
            return await db.execute(select(Vendor).where(...))
        
        vendors = await get_cached_or_fetch("vendors:area1", fetch_vendors, ttl_seconds=120)
    """
    global _stats
    now = datetime.utcnow()
    
    # Check cache
    if key in _cache:
        data, expires = _cache[key]
        if now < expires:
            _stats["hits"] += 1
            logger.debug(f"Cache HIT for key: {key}")
            return data
    
    # Cache miss - fetch fresh data
    _stats["misses"] += 1
    logger.debug(f"Cache MISS for key: {key}")
    
    try:
        # Fetch fresh data
        data = await fetch_fn()
        
        # Store in cache
        _cache[key] = (data, now + timedelta(seconds=ttl_seconds))
        
        return data
    except Exception as e:
        logger.error(f"Error fetching data for cache key {key}: {e}")
        raise


def get_cached(key: str) -> Optional[Any]:
    """
    Get cached data if exists and not expired.
    
    Returns None if cache miss or expired.
    Does not trigger a fetch.
    """
    if key in _cache:
        data, expires = _cache[key]
        if datetime.utcnow() < expires:
            return data
    return None


def set_cache(key: str, data: Any, ttl_seconds: int = 300) -> None:
    """
    Manually set a cache entry.
    
    Useful for caching data after a write operation.
    """
    _cache[key] = (data, datetime.utcnow() + timedelta(seconds=ttl_seconds))
    logger.debug(f"Cache SET for key: {key}, TTL: {ttl_seconds}s")


def invalidate_cache(key_prefix: str) -> int:
    """
    Invalidate all cache entries matching prefix.
    
    Args:
        key_prefix: Prefix to match (e.g., "vendors:" invalidates all vendor caches)
    
    Returns:
        Number of entries invalidated
    """
    global _stats
    keys_to_delete = [k for k in _cache.keys() if k.startswith(key_prefix)]
    
    for key in keys_to_delete:
        del _cache[key]
    
    count = len(keys_to_delete)
    _stats["invalidations"] += count
    
    if count > 0:
        logger.info(f"Invalidated {count} cache entries with prefix: {key_prefix}")
    
    return count


def invalidate_key(key: str) -> bool:
    """
    Invalidate a specific cache key.
    
    Returns:
        True if key was found and deleted, False otherwise
    """
    global _stats
    if key in _cache:
        del _cache[key]
        _stats["invalidations"] += 1
        logger.debug(f"Invalidated cache key: {key}")
        return True
    return False


def clear_cache() -> int:
    """
    Clear entire cache.
    
    Returns:
        Number of entries cleared
    """
    global _stats
    count = len(_cache)
    _cache.clear()
    _stats["invalidations"] += count
    logger.info(f"Cleared all {count} cache entries")
    return count


def cleanup_expired() -> int:
    """
    Remove all expired cache entries.
    
    Call periodically to prevent memory bloat.
    
    Returns:
        Number of expired entries removed
    """
    now = datetime.utcnow()
    expired_keys = [k for k, (_, expires) in _cache.items() if now >= expires]
    
    for key in expired_keys:
        del _cache[key]
    
    count = len(expired_keys)
    if count > 0:
        logger.debug(f"Cleaned up {count} expired cache entries")
    
    return count


def get_cache_stats() -> Dict[str, Any]:
    """
    Get cache statistics for monitoring.
    
    Returns:
        Dictionary with cache stats including hit/miss ratio
    """
    total = _stats["hits"] + _stats["misses"]
    hit_ratio = (_stats["hits"] / total * 100) if total > 0 else 0
    
    return {
        "hits": _stats["hits"],
        "misses": _stats["misses"],
        "invalidations": _stats["invalidations"],
        "hit_ratio_percent": round(hit_ratio, 2),
        "total_entries": len(_cache),
        "total_requests": total,
    }


def reset_stats() -> None:
    """Reset cache statistics."""
    global _stats
    _stats = {
        "hits": 0,
        "misses": 0,
        "invalidations": 0,
    }


# ===== Common Cache Key Patterns =====

class CacheKeys:
    """
    Standard cache key patterns for consistency.
    
    Usage:
        from app.utils.cache import CacheKeys
        key = CacheKeys.vendor_profile(vendor_id)
    """
    
    @staticmethod
    def vendor_profile(vendor_id: str) -> str:
        return f"vendor:profile:{vendor_id}"
    
    @staticmethod
    def vendor_menu(vendor_id: str) -> str:
        return f"vendor:menu:{vendor_id}"
    
    @staticmethod
    def vendor_orders(vendor_id: str, date: str) -> str:
        return f"vendor:orders:{vendor_id}:{date}"
    
    @staticmethod
    def vendor_stats(vendor_id: str) -> str:
        return f"vendor:stats:{vendor_id}"
    
    @staticmethod
    def vendor_customers(vendor_id: str) -> str:
        return f"vendor:customers:{vendor_id}"
    
    @staticmethod
    def vendors_by_area(area: str) -> str:
        return f"vendors:area:{area}"
    
    @staticmethod
    def customer_orders(customer_id: str) -> str:
        return f"customer:orders:{customer_id}"
    
    @staticmethod
    def customer_profile(customer_id: str) -> str:
        return f"customer:profile:{customer_id}"
    
    @staticmethod
    def notifications(user_id: str) -> str:
        return f"notifications:{user_id}"


# ===== TTL Constants =====

class CacheTTL:
    """
    Standard TTL values in seconds.
    
    Usage:
        await get_cached_or_fetch(key, fetch_fn, CacheTTL.VENDORS)
    """
    
    # Very short - for data that changes frequently
    ORDERS = 15  # 15 seconds - orders update often
    NOTIFICATIONS = 10  # 10 seconds - time-sensitive
    
    # Short - for data that may change
    MENU = 30  # 30 seconds - menu items can be updated
    STATS = 60  # 1 minute - stats can be stale
    
    # Medium - for data that rarely changes
    PROFILE = 120  # 2 minutes - profiles don't change often
    VENDORS = 180  # 3 minutes - vendor list is stable
    
    # Long - for reference data
    AREAS = 300  # 5 minutes - service areas rarely change


# ===== Background Cleanup Task =====

async def start_cache_cleanup_task(interval_seconds: int = 60):
    """
    Start background task to periodically clean up expired cache entries.
    
    Call this during application startup.
    """
    async def cleanup_loop():
        while True:
            await asyncio.sleep(interval_seconds)
            cleanup_expired()
    
    asyncio.create_task(cleanup_loop())
    logger.info(f"Cache cleanup task started (interval: {interval_seconds}s)")
