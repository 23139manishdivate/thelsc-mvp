"""
Redis Pub/Sub Service for Multi-Instance SSE Support

This service enables real-time notifications across multiple backend instances.
When Redis is not available, falls back to in-memory queues (single instance mode).

Architecture:
1. When a notification is created, it's published to Redis channel
2. All backend instances subscribe to the Redis channel
3. Each instance broadcasts to its local SSE connections

Environment Variable:
    REDIS_URL: Redis connection string (e.g., redis://localhost:6379)
              If not set, falls back to in-memory mode
"""

import os
import asyncio
import json
import logging
from typing import Optional, Callable, Dict, Any
from contextlib import asynccontextmanager

logger = logging.getLogger(__name__)

# Global Redis client
_redis_client = None
_pubsub = None
_subscriber_task = None
_message_handlers: Dict[str, Callable] = {}
_is_connected = False


def _get_redis_url() -> str:
    """Get Redis URL from environment at runtime."""
    return os.getenv("REDIS_URL", "")


async def get_redis_client():
    """Get or create Redis client."""
    global _redis_client, _is_connected
    
    redis_url = _get_redis_url()
    
    if not redis_url:
        logger.debug("[Redis] No REDIS_URL configured, using in-memory mode")
        return None
    
    if _redis_client is not None:
        return _redis_client
    
    try:
        import redis.asyncio as redis
        
        _redis_client = redis.from_url(
            redis_url,
            encoding="utf-8",
            decode_responses=True,
            socket_timeout=5.0,
            socket_connect_timeout=5.0,
        )
        
        # Test connection
        await _redis_client.ping()
        _is_connected = True
        logger.info(f"[Redis] Connected successfully to Redis")
        return _redis_client
        
    except ImportError:
        logger.warning("[Redis] redis package not installed, using in-memory mode")
        return None
    except Exception as e:
        logger.warning(f"[Redis] Failed to connect: {e}, using in-memory mode")
        _is_connected = False
        return None


async def publish_notification(user_id: str, notification_data: Dict[str, Any]) -> bool:
    """
    Publish a notification to Redis for multi-instance broadcast.
    
    Args:
        user_id: The recipient user ID
        notification_data: The notification payload
        
    Returns:
        True if published to Redis, False if using local mode
    """
    client = await get_redis_client()
    
    if client is None:
        # Redis not available, will use local queue
        return False
    
    try:
        channel = f"notifications:{user_id}"
        message = json.dumps({
            "user_id": user_id,
            "data": notification_data
        })
        
        await client.publish(channel, message)
        logger.debug(f"[Redis] Published notification to channel {channel}")
        return True
        
    except Exception as e:
        logger.error(f"[Redis] Failed to publish: {e}")
        return False


async def subscribe_to_user(user_id: str, handler: Callable[[Dict[str, Any]], None]):
    """
    Subscribe to notifications for a specific user.
    
    Args:
        user_id: The user ID to subscribe to
        handler: Callback function when notification is received
    """
    global _pubsub, _subscriber_task
    
    client = await get_redis_client()
    
    if client is None:
        return
    
    channel = f"notifications:{user_id}"
    _message_handlers[channel] = handler
    
    try:
        if _pubsub is None:
            _pubsub = client.pubsub()
        
        await _pubsub.subscribe(channel)
        logger.info(f"[Redis] Subscribed to channel {channel}")
        
        # Start subscriber task if not running
        if _subscriber_task is None or _subscriber_task.done():
            _subscriber_task = asyncio.create_task(_subscriber_loop())
            
    except Exception as e:
        logger.error(f"[Redis] Failed to subscribe: {e}")


async def unsubscribe_from_user(user_id: str):
    """Unsubscribe from a user's notification channel."""
    global _pubsub
    
    if _pubsub is None:
        return
    
    channel = f"notifications:{user_id}"
    
    try:
        await _pubsub.unsubscribe(channel)
        _message_handlers.pop(channel, None)
        logger.info(f"[Redis] Unsubscribed from channel {channel}")
        
    except Exception as e:
        logger.error(f"[Redis] Failed to unsubscribe: {e}")


async def _subscriber_loop():
    """Background task that listens for Redis pub/sub messages."""
    global _pubsub
    
    logger.info("[Redis] Starting subscriber loop")
    
    try:
        while _pubsub is not None:
            try:
                message = await _pubsub.get_message(
                    ignore_subscribe_messages=True,
                    timeout=1.0
                )
                
                if message is not None and message["type"] == "message":
                    channel = message["channel"]
                    data = json.loads(message["data"])
                    
                    handler = _message_handlers.get(channel)
                    if handler:
                        try:
                            await handler(data["data"])
                        except Exception as e:
                            logger.error(f"[Redis] Handler error: {e}")
                            
            except asyncio.TimeoutError:
                continue
            except Exception as e:
                logger.error(f"[Redis] Subscriber error: {e}")
                await asyncio.sleep(1)  # Brief pause on error
                
    except asyncio.CancelledError:
        logger.info("[Redis] Subscriber loop cancelled")
    except Exception as e:
        logger.error(f"[Redis] Subscriber loop error: {e}")


async def close_redis():
    """Clean up Redis connections on shutdown."""
    global _redis_client, _pubsub, _subscriber_task
    
    if _subscriber_task and not _subscriber_task.done():
        _subscriber_task.cancel()
        try:
            await _subscriber_task
        except asyncio.CancelledError:
            pass
    
    if _pubsub:
        await _pubsub.close()
        _pubsub = None
    
    if _redis_client:
        await _redis_client.close()
        _redis_client = None
    
    logger.info("[Redis] Connections closed")


def is_redis_enabled() -> bool:
    """Check if Redis is configured and connected."""
    return _is_connected


# Analytics storage in Redis
async def track_notification_event(
    event_type: str,
    user_id: str,
    notification_type: str,
    metadata: Optional[Dict[str, Any]] = None
) -> bool:
    """
    Track notification analytics events in Redis.
    
    Event types: 'permission_granted', 'permission_denied', 'delivered', 
                 'clicked', 'dismissed', 'failed'
    """
    client = await get_redis_client()
    
    if client is None:
        # Fall back to logging for analytics
        logger.info(f"[Analytics] {event_type}: user={user_id}, type={notification_type}, meta={metadata}")
        return False
    
    try:
        from datetime import datetime
        
        # Store in daily buckets
        today = datetime.utcnow().strftime("%Y-%m-%d")
        
        # Increment counters
        counter_key = f"analytics:notifications:{today}:{event_type}"
        await client.hincrby(counter_key, notification_type, 1)
        await client.expire(counter_key, 90 * 24 * 60 * 60)  # 90 days TTL
        
        # Store detailed event (last 1000 per type)
        event_key = f"analytics:events:{event_type}"
        event_data = {
            "user_id": user_id,
            "notification_type": notification_type,
            "timestamp": datetime.utcnow().isoformat(),
            "metadata": metadata or {}
        }
        await client.lpush(event_key, json.dumps(event_data))
        await client.ltrim(event_key, 0, 999)  # Keep last 1000
        
        return True
        
    except Exception as e:
        logger.error(f"[Analytics] Failed to track event: {e}")
        return False


async def get_notification_analytics(days: int = 7) -> Dict[str, Any]:
    """
    Get notification analytics for the last N days.
    
    Returns aggregated counts by event type and notification type.
    """
    client = await get_redis_client()
    
    if client is None:
        return {"error": "Redis not available", "data": {}}
    
    try:
        from datetime import datetime, timedelta
        
        analytics = {
            "period_days": days,
            "events": {}
        }
        
        event_types = [
            "permission_granted", "permission_denied",
            "delivered", "clicked", "dismissed", "failed"
        ]
        
        for event_type in event_types:
            totals = {}
            
            for i in range(days):
                date = (datetime.utcnow() - timedelta(days=i)).strftime("%Y-%m-%d")
                key = f"analytics:notifications:{date}:{event_type}"
                
                data = await client.hgetall(key)
                for notification_type, count in data.items():
                    totals[notification_type] = totals.get(notification_type, 0) + int(count)
            
            analytics["events"][event_type] = totals
        
        return analytics
        
    except Exception as e:
        logger.error(f"[Analytics] Failed to get analytics: {e}")
        return {"error": str(e), "data": {}}
