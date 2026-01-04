"""
Push Notification Analytics Service

Tracks delivery rates, click rates, and failures for push notifications.
Provides comprehensive analytics for understanding notification effectiveness.
"""

import os
import json
import logging
from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, cast, Date

logger = logging.getLogger(__name__)


class NotificationAnalytics:
    """
    Comprehensive analytics for push notifications.
    
    Tracks:
    - Delivery attempts and success rates
    - Click-through rates
    - Dismissal rates
    - Failure reasons
    - Performance by notification type
    """
    
    def __init__(self, db: AsyncSession):
        self.db = db
    
    async def track_event(
        self,
        event_type: str,
        user_id: str,
        notification_type: str,
        notification_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None
    ) -> bool:
        """
        Track a notification analytics event.
        
        Event types:
        - 'sent': Push notification was sent to provider
        - 'delivered': Push notification delivered successfully
        - 'failed': Push notification delivery failed
        - 'clicked': User clicked the notification
        - 'dismissed': User dismissed without clicking
        - 'expired': Notification expired without interaction
        """
        try:
            from .redis_pubsub import track_notification_event
            
            await track_notification_event(
                event_type=event_type,
                user_id=user_id,
                notification_type=notification_type,
                metadata={
                    "notification_id": notification_id,
                    **(metadata or {})
                }
            )
            return True
        except Exception as e:
            logger.warning(f"[Analytics] Failed to track event: {e}")
            return False
    
    async def get_delivery_stats(self, days: int = 7) -> Dict[str, Any]:
        """
        Get push notification delivery statistics.
        
        Returns:
        - Total sent, delivered, failed counts
        - Delivery success rate percentage
        - Breakdown by notification type
        """
        try:
            from .redis_pubsub import get_redis_client
            
            client = await get_redis_client()
            if client is None:
                return self._empty_stats("Redis not available")
            
            stats = {
                "period_days": days,
                "totals": {
                    "sent": 0,
                    "delivered": 0,
                    "failed": 0,
                    "clicked": 0,
                    "dismissed": 0
                },
                "by_type": {},
                "delivery_rate": 0.0,
                "click_rate": 0.0,
                "daily_breakdown": []
            }
            
            event_types = ["sent", "delivered", "failed", "clicked", "dismissed"]
            
            # Aggregate over the period
            for i in range(days):
                date = (datetime.utcnow() - timedelta(days=i)).strftime("%Y-%m-%d")
                daily = {"date": date, "sent": 0, "delivered": 0, "failed": 0}
                
                for event_type in event_types:
                    key = f"analytics:notifications:{date}:{event_type}"
                    data = await client.hgetall(key)
                    
                    for notification_type, count in data.items():
                        count = int(count)
                        stats["totals"][event_type] += count
                        
                        if notification_type not in stats["by_type"]:
                            stats["by_type"][notification_type] = {
                                "sent": 0, "delivered": 0, "failed": 0,
                                "clicked": 0, "dismissed": 0
                            }
                        stats["by_type"][notification_type][event_type] += count
                        
                        if event_type in ["sent", "delivered", "failed"]:
                            daily[event_type] += count
                
                stats["daily_breakdown"].append(daily)
            
            # Calculate rates
            if stats["totals"]["sent"] > 0:
                stats["delivery_rate"] = round(
                    stats["totals"]["delivered"] / stats["totals"]["sent"] * 100, 2
                )
            
            if stats["totals"]["delivered"] > 0:
                stats["click_rate"] = round(
                    stats["totals"]["clicked"] / stats["totals"]["delivered"] * 100, 2
                )
            
            # Calculate per-type rates
            for notification_type, type_stats in stats["by_type"].items():
                if type_stats["sent"] > 0:
                    type_stats["delivery_rate"] = round(
                        type_stats["delivered"] / type_stats["sent"] * 100, 2
                    )
                else:
                    type_stats["delivery_rate"] = 0.0
                
                if type_stats["delivered"] > 0:
                    type_stats["click_rate"] = round(
                        type_stats["clicked"] / type_stats["delivered"] * 100, 2
                    )
                else:
                    type_stats["click_rate"] = 0.0
            
            return stats
            
        except Exception as e:
            logger.error(f"[Analytics] Failed to get delivery stats: {e}")
            return self._empty_stats(str(e))
    
    async def get_failed_deliveries(
        self, 
        limit: int = 50,
        notification_type: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """
        Get recent failed push notification deliveries.
        
        Returns detailed information about failures for debugging.
        """
        try:
            from .redis_pubsub import get_redis_client
            
            client = await get_redis_client()
            if client is None:
                return []
            
            key = "analytics:events:failed"
            events = await client.lrange(key, 0, limit * 2)  # Get more to filter
            
            failures = []
            for event_str in events:
                try:
                    event = json.loads(event_str)
                    if notification_type and event.get("notification_type") != notification_type:
                        continue
                    failures.append(event)
                    if len(failures) >= limit:
                        break
                except json.JSONDecodeError:
                    continue
            
            return failures
            
        except Exception as e:
            logger.error(f"[Analytics] Failed to get failed deliveries: {e}")
            return []
    
    async def get_permission_stats(self, days: int = 30) -> Dict[str, Any]:
        """
        Get notification permission statistics.
        
        Tracks how many users grant vs deny permissions.
        """
        try:
            from .redis_pubsub import get_redis_client
            
            client = await get_redis_client()
            if client is None:
                return {"error": "Redis not available"}
            
            stats = {
                "period_days": days,
                "granted": 0,
                "denied": 0,
                "dismissed": 0,
                "by_role": {
                    "customer": {"granted": 0, "denied": 0, "dismissed": 0},
                    "vendor": {"granted": 0, "denied": 0, "dismissed": 0}
                },
                "opt_in_rate": 0.0,
                "daily_breakdown": []
            }
            
            for i in range(days):
                date = (datetime.utcnow() - timedelta(days=i)).strftime("%Y-%m-%d")
                daily = {"date": date, "granted": 0, "denied": 0, "dismissed": 0}
                
                for event_type in ["permission_granted", "permission_denied", "permission_dismissed"]:
                    key = f"analytics:notifications:{date}:{event_type}"
                    data = await client.hgetall(key)
                    
                    for notification_type, count in data.items():
                        count = int(count)
                        simple_type = event_type.replace("permission_", "")
                        stats[simple_type] += count
                        daily[simple_type] += count
                
                stats["daily_breakdown"].append(daily)
            
            # Calculate opt-in rate
            total_interactions = stats["granted"] + stats["denied"]
            if total_interactions > 0:
                stats["opt_in_rate"] = round(
                    stats["granted"] / total_interactions * 100, 2
                )
            
            return stats
            
        except Exception as e:
            logger.error(f"[Analytics] Failed to get permission stats: {e}")
            return {"error": str(e)}
    
    def _empty_stats(self, error: str) -> Dict[str, Any]:
        return {
            "error": error,
            "period_days": 0,
            "totals": {"sent": 0, "delivered": 0, "failed": 0, "clicked": 0, "dismissed": 0},
            "by_type": {},
            "delivery_rate": 0.0,
            "click_rate": 0.0,
            "daily_breakdown": []
        }


# Track events from push delivery
async def track_push_sent(
    db: AsyncSession, 
    user_id: str, 
    notification_type: str,
    notification_id: str
):
    """Track a push notification being sent."""
    analytics = NotificationAnalytics(db)
    await analytics.track_event("sent", user_id, notification_type, notification_id)


async def track_push_delivered(
    db: AsyncSession,
    user_id: str,
    notification_type: str,
    notification_id: str
):
    """Track a push notification being successfully delivered."""
    analytics = NotificationAnalytics(db)
    await analytics.track_event("delivered", user_id, notification_type, notification_id)


async def track_push_failed(
    db: AsyncSession,
    user_id: str,
    notification_type: str,
    notification_id: str,
    error: str
):
    """Track a push notification delivery failure."""
    analytics = NotificationAnalytics(db)
    await analytics.track_event(
        "failed", user_id, notification_type, notification_id,
        metadata={"error": error}
    )


async def track_push_clicked(
    db: AsyncSession,
    user_id: str,
    notification_type: str,
    notification_id: str
):
    """Track a push notification being clicked."""
    analytics = NotificationAnalytics(db)
    await analytics.track_event("clicked", user_id, notification_type, notification_id)


async def track_push_dismissed(
    db: AsyncSession,
    user_id: str,
    notification_type: str,
    notification_id: str
):
    """Track a push notification being dismissed."""
    analytics = NotificationAnalytics(db)
    await analytics.track_event("dismissed", user_id, notification_type, notification_id)
