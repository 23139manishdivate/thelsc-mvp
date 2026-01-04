"""
Real-time Notification Router

Provides Server-Sent Events (SSE) for real-time notification delivery.
SSE is chosen over WebSocket for better compatibility and simpler implementation.
Falls back gracefully when SSE is not available.

Multi-Instance Support:
    When REDIS_URL is configured, notifications are published to Redis channels
    enabling cross-instance delivery for scalable deployments.
"""

from fastapi import APIRouter, Depends, Request, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from ..database import get_db
from ..utils.auth import get_current_user
from ..models import User, Notification
import asyncio
import json
import logging
from typing import AsyncGenerator, Dict, Set, Optional
from datetime import datetime
import uuid

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/realtime",
    tags=["realtime"]
)


async def get_current_user_from_token(
    token: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db)
) -> User:
    """
    Get current user from token query parameter.
    
    EventSource/SSE doesn't support custom headers, so we need to
    pass the auth token via query parameter for SSE connections.
    """
    if not token:
        raise HTTPException(status_code=401, detail="Token required")
    
    # Import here to avoid circular imports
    from ..utils.auth import is_clerk_token
    from ..utils.clerk_auth import verify_clerk_token
    from ..config import SECRET_KEY, ALGORITHM
    import jwt
    
    try:
        # Detect token type and verify accordingly
        if is_clerk_token(token):
            # Use Clerk verification (verify_clerk_token is synchronous!)
            try:
                payload = verify_clerk_token(token)
            except HTTPException:
                raise
            except Exception as e:
                logger.error(f"Clerk token verification failed: {e}")
                raise HTTPException(status_code=401, detail="Invalid Clerk token")
            
            if not payload:
                raise HTTPException(status_code=401, detail="Invalid Clerk token")
            
            clerk_user_id = payload.get("sub")
            if not clerk_user_id:
                raise HTTPException(status_code=401, detail="Invalid token payload")
            
            result = await db.execute(
                select(User).where(User.clerk_id == clerk_user_id)
            )
            user = result.scalar_one_or_none()
            
            if not user:
                logger.warning(f"[SSE] User not found for clerk_id: {clerk_user_id}")
                raise HTTPException(status_code=401, detail="User not found")
            
            logger.debug(f"[SSE] Authenticated user: {user.id} via Clerk token")
            return user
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
            
            logger.debug(f"[SSE] Authenticated user: {user.id} via legacy token")
            return user
            
    except HTTPException:
        raise
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.PyJWTError as e:
        logger.error(f"JWT verification failed for SSE: {e}")
        raise HTTPException(status_code=401, detail="Invalid token")
    except Exception as e:
        logger.error(f"SSE Authentication failed: {type(e).__name__}: {e}")
        raise HTTPException(status_code=401, detail="Authentication failed")

# Store active connections per user
# In production with Redis, this is still used for local SSE connections
active_connections: Dict[str, Set[str]] = {}

# Event queue for each user (local instance)
event_queues: Dict[str, asyncio.Queue] = {}


async def get_user_event_queue(user_id: str) -> asyncio.Queue:
    """Get or create an event queue for a user."""
    if user_id not in event_queues:
        event_queues[user_id] = asyncio.Queue(maxsize=100)
    return event_queues[user_id]


async def notify_user(user_id: str, event_type: str, data: dict):
    """
    Send a real-time event to a specific user.
    
    With Redis enabled: Publishes to Redis for cross-instance delivery,
    then also queues locally for this instance's SSE connections.
    
    Without Redis: Only queues locally (single instance mode).
    """
    # Try to publish to Redis for multi-instance support
    try:
        from ..services.redis_pubsub import publish_notification, is_redis_enabled
        
        if is_redis_enabled():
            event_data = {
                "type": event_type,
                "data": data,
                "timestamp": datetime.utcnow().isoformat()
            }
            published = await publish_notification(user_id, event_data)
            if published:
                logger.debug(f"[Realtime] Published to Redis for user {user_id}")
                # Redis subscriber will handle local queue
                return
    except ImportError:
        pass
    except Exception as e:
        logger.warning(f"[Realtime] Redis publish failed, using local: {e}")
    
    # Fallback to local queue (or when Redis is not enabled)
    await _queue_local_event(user_id, event_type, data)


async def _queue_local_event(user_id: str, event_type: str, data: dict):
    """Queue an event to local SSE connections."""
    if user_id in event_queues:
        try:
            queue = event_queues[user_id]
            event = {
                "type": event_type,
                "data": data,
                "timestamp": datetime.utcnow().isoformat()
            }
            queue.put_nowait(event)
            logger.info(f"[Realtime] Queued event for user {user_id}: {event_type}")
        except asyncio.QueueFull:
            logger.warning(f"[Realtime] Event queue full for user {user_id}")
    else:
        logger.debug(f"[Realtime] No active local connection for user {user_id}")


async def broadcast_to_user(user_id: str, notification: Notification):
    """
    Broadcast a notification to user's active connections.
    """
    event_data = {
        "id": str(notification.id),
        "type": notification.type,
        "title": notification.title,
        "message": notification.message,
        "data": notification.data,
        "is_critical": notification.is_critical,
        "is_read": notification.is_read,
        "created_at": notification.created_at.isoformat() if notification.created_at else None
    }
    await notify_user(user_id, "notification", event_data)


async def event_generator(user_id: str, request: Request) -> AsyncGenerator[str, None]:
    """
    Generator that yields SSE events for a user.
    Keeps connection alive with heartbeats.
    """
    connection_id = str(uuid.uuid4())
    
    # Register connection
    if user_id not in active_connections:
        active_connections[user_id] = set()
    active_connections[user_id].add(connection_id)
    
    logger.info(f"[Realtime] User {user_id} connected (connection: {connection_id})")
    
    queue = await get_user_event_queue(user_id)
    
    try:
        # Send initial connection event
        yield f"event: connected\ndata: {json.dumps({'connection_id': connection_id})}\n\n"
        
        heartbeat_interval = 30  # seconds
        last_heartbeat = asyncio.get_event_loop().time()
        
        while True:
            # Check if client disconnected
            if await request.is_disconnected():
                logger.info(f"[Realtime] Client disconnected: {user_id}")
                break
            
            try:
                # Wait for event with timeout for heartbeat
                event = await asyncio.wait_for(queue.get(), timeout=heartbeat_interval)
                
                # Send the event
                event_type = event.get("type", "message")
                event_data = json.dumps(event.get("data", event))
                yield f"event: {event_type}\ndata: {event_data}\n\n"
                
            except asyncio.TimeoutError:
                # Send heartbeat to keep connection alive
                current_time = asyncio.get_event_loop().time()
                if current_time - last_heartbeat >= heartbeat_interval:
                    yield f"event: heartbeat\ndata: {json.dumps({'timestamp': datetime.utcnow().isoformat()})}\n\n"
                    last_heartbeat = current_time
                    
    except asyncio.CancelledError:
        logger.info(f"[Realtime] Connection cancelled for user {user_id}")
    except Exception as e:
        logger.error(f"[Realtime] Error in event generator for user {user_id}: {e}")
    finally:
        # Cleanup connection
        if user_id in active_connections:
            active_connections[user_id].discard(connection_id)
            if not active_connections[user_id]:
                del active_connections[user_id]
                # Also cleanup queue if no more connections
                if user_id in event_queues:
                    del event_queues[user_id]
        logger.info(f"[Realtime] User {user_id} disconnected (connection: {connection_id})")


@router.get("/events")
async def notification_stream(
    request: Request,
    current_user: User = Depends(get_current_user_from_token),
):
    """
    Server-Sent Events endpoint for real-time notifications.
    
    Note: EventSource doesn't support custom headers, so auth token
    is passed via query parameter.
    
    Usage from frontend:
    ```javascript
    const token = await getToken();
    const eventSource = new EventSource(`/realtime/events?token=${token}`);
    eventSource.addEventListener('notification', (e) => {
        const notification = JSON.parse(e.data);
        // Handle notification
    });
    eventSource.addEventListener('heartbeat', () => {
        // Connection is alive
    });
    ```
    """
    user_id = str(current_user.id)
    
    return StreamingResponse(
        event_generator(user_id, request),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",  # Disable buffering in nginx
        }
    )


@router.get("/status")
async def realtime_status(
    current_user: User = Depends(get_current_user),
):
    """Check if user has active real-time connections."""
    user_id = str(current_user.id)
    connection_count = len(active_connections.get(user_id, set()))
    
    return {
        "user_id": user_id,
        "connected": connection_count > 0,
        "connection_count": connection_count
    }


@router.post("/test")
async def send_test_notification(
    current_user: User = Depends(get_current_user),
):
    """Send a test notification to the current user's real-time connections."""
    user_id = str(current_user.id)
    
    test_data = {
        "id": str(uuid.uuid4()),
        "type": "system",
        "title": "Test Notification",
        "message": "This is a test real-time notification!",
        "is_critical": False,
        "created_at": datetime.utcnow().isoformat()
    }
    
    await notify_user(user_id, "notification", test_data)
    
    return {
        "message": "Test notification sent",
        "has_active_connections": user_id in active_connections
    }


# ==================== ANALYTICS ENDPOINTS ====================

@router.post("/analytics/permission")
async def track_permission_event(
    event_type: str = Query(..., description="Event type: granted, denied, dismissed"),
    current_user: User = Depends(get_current_user),
):
    """
    Track notification permission events from frontend.
    
    Called when user grants, denies, or dismisses the notification permission prompt.
    """
    user_id = str(current_user.id)
    
    try:
        from ..services.redis_pubsub import track_notification_event
        
        valid_events = ["granted", "denied", "dismissed"]
        if event_type not in valid_events:
            raise HTTPException(status_code=400, detail=f"Invalid event_type. Must be one of: {valid_events}")
        
        await track_notification_event(
            event_type=f"permission_{event_type}",
            user_id=user_id,
            notification_type="push_permission",
            metadata={"role": current_user.role}
        )
        
        return {"success": True, "message": f"Permission event '{event_type}' tracked"}
        
    except HTTPException:
        raise
    except Exception as e:
        logger.warning(f"[Analytics] Failed to track permission event: {e}")
        # Don't fail the request - analytics is best effort
        return {"success": False, "message": "Failed to track event"}


@router.get("/analytics/notifications")
async def get_analytics(
    days: int = Query(7, ge=1, le=90, description="Number of days to aggregate"),
    current_user: User = Depends(get_current_user),
):
    """
    Get notification analytics for the last N days.
    
    Only accessible by vendors (or could be admin-only in production).
    Returns aggregated counts by event type and notification type.
    """
    if current_user.role != "vendor":
        raise HTTPException(status_code=403, detail="Analytics only available to vendors")
    
    try:
        from ..services.redis_pubsub import get_notification_analytics, is_redis_enabled
        
        if not is_redis_enabled():
            return {
                "message": "Analytics requires Redis. Currently in single-instance mode.",
                "redis_enabled": False,
                "data": {}
            }
        
        analytics = await get_notification_analytics(days)
        analytics["redis_enabled"] = True
        return analytics
        
    except Exception as e:
        logger.error(f"[Analytics] Failed to get analytics: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve analytics")


@router.get("/analytics/push-delivery")
async def get_push_delivery_stats(
    days: int = Query(7, ge=1, le=90, description="Number of days to aggregate"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Get push notification delivery statistics.
    
    Returns:
    - Total sent, delivered, failed counts
    - Delivery success rate percentage
    - Click-through rate percentage
    - Breakdown by notification type
    - Daily trend data
    """
    if current_user.role != "vendor":
        raise HTTPException(status_code=403, detail="Analytics only available to vendors")
    
    try:
        from ..services.notification_analytics import NotificationAnalytics
        
        analytics = NotificationAnalytics(db)
        stats = await analytics.get_delivery_stats(days)
        return stats
        
    except Exception as e:
        logger.error(f"[Analytics] Failed to get push delivery stats: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve push delivery statistics")


@router.get("/analytics/failed-deliveries")
async def get_failed_deliveries(
    limit: int = Query(50, ge=1, le=200, description="Number of failures to retrieve"),
    notification_type: Optional[str] = Query(None, description="Filter by notification type"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Get recent failed push notification deliveries.
    
    Returns detailed information about failures for debugging.
    """
    if current_user.role != "vendor":
        raise HTTPException(status_code=403, detail="Analytics only available to vendors")
    
    try:
        from ..services.notification_analytics import NotificationAnalytics
        
        analytics = NotificationAnalytics(db)
        failures = await analytics.get_failed_deliveries(limit, notification_type)
        return {"failures": failures, "count": len(failures)}
        
    except Exception as e:
        logger.error(f"[Analytics] Failed to get failed deliveries: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve failed deliveries")


@router.get("/analytics/permission-stats")
async def get_permission_stats(
    days: int = Query(30, ge=1, le=90, description="Number of days to aggregate"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Get notification permission statistics.
    
    Returns:
    - Total granted vs denied counts
    - Opt-in rate percentage
    - Breakdown by user role
    - Daily trend data
    """
    if current_user.role != "vendor":
        raise HTTPException(status_code=403, detail="Analytics only available to vendors")
    
    try:
        from ..services.notification_analytics import NotificationAnalytics
        
        analytics = NotificationAnalytics(db)
        stats = await analytics.get_permission_stats(days)
        return stats
        
    except Exception as e:
        logger.error(f"[Analytics] Failed to get permission stats: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve permission statistics")


@router.post("/analytics/notification-click")
async def track_notification_click(
    notification_id: str = Query(..., description="ID of the clicked notification"),
    notification_type: str = Query(..., description="Type of the notification"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Track when a user clicks on a push notification.
    
    Called from the frontend/service worker when a notification is clicked.
    """
    try:
        from ..services.notification_analytics import track_push_clicked
        
        await track_push_clicked(
            db, str(current_user.id), notification_type, notification_id
        )
        
        return {"success": True, "message": "Click tracked"}
        
    except Exception as e:
        logger.warning(f"[Analytics] Failed to track click: {e}")
        return {"success": False, "message": "Failed to track click"}


@router.post("/analytics/notification-dismiss")
async def track_notification_dismiss(
    notification_id: str = Query(..., description="ID of the dismissed notification"),
    notification_type: str = Query(..., description="Type of the notification"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Track when a user dismisses a push notification.
    
    Called from the service worker when a notification is closed without clicking.
    """
    try:
        from ..services.notification_analytics import track_push_dismissed
        
        await track_push_dismissed(
            db, str(current_user.id), notification_type, notification_id
        )
        
        return {"success": True, "message": "Dismissal tracked"}
        
    except Exception as e:
        logger.warning(f"[Analytics] Failed to track dismissal: {e}")
        return {"success": False, "message": "Failed to track dismissal"}

