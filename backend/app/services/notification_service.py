"""
Centralized Notification Service

All notification creation flows through this service to ensure consistency,
proper preference checking, and future push notification support.
"""

from typing import Optional, List, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import datetime
import json
import os
import asyncio
import logging

logger = logging.getLogger(__name__)

from ..models import (
    Notification, 
    NotificationPreference, 
    PushSubscription,
    User,
    Vendor,
    Order,
    CRITICAL_NOTIFICATION_TYPES
)
from ..utils.timezone import get_ist_now

# VAPID Configuration
# Handle escaped newlines in private key from .env file
_vapid_private_key_raw = os.getenv("VAPID_PRIVATE_KEY", "")
VAPID_PRIVATE_KEY = _vapid_private_key_raw.replace("\\n", "\n") if _vapid_private_key_raw else None
VAPID_PUBLIC_KEY = os.getenv("VAPID_PUBLIC_KEY")
VAPID_CLAIMS_EMAIL = os.getenv("VAPID_CLAIMS_EMAIL", "mailto:support@thelsc.in")


class NotificationService:
    """
    Centralized service for creating and managing notifications.
    
    All notification creation should go through this service to ensure:
    - Consistent notification format
    - Proper preference checking
    - Push notification delivery (when implemented)
    - Audit logging
    """
    
    def __init__(self, db: AsyncSession):
        self.db = db
    
    async def create_notification(
        self,
        user_id: str,
        notification_type: str,
        title: str,
        message: str,
        data: Optional[Dict[str, Any]] = None,
        is_critical: Optional[bool] = None
    ) -> Optional[Notification]:
        """
        Create a single notification for a user.
        
        Args:
            user_id: The recipient's user ID
            notification_type: Type from NOTIFICATION_TYPE_ENUM
            title: Notification title
            message: Notification body
            data: Structured payload for context
            is_critical: Override critical status (auto-detected if None)
        
        Returns:
            The created Notification or None if user opted out
        """
        # Determine if notification is critical
        if is_critical is None:
            is_critical = notification_type in CRITICAL_NOTIFICATION_TYPES
        
        # Check user preferences (skip for critical notifications)
        if not is_critical:
            should_send = await self._check_in_app_preference(user_id, notification_type)
            if not should_send:
                return None
        
        # Create the notification
        notification = Notification(
            user_id=user_id,
            type=notification_type,
            title=title,
            message=message,
            data=data,
            is_critical=is_critical,
            is_read=False
        )
        
        self.db.add(notification)
        await self.db.flush()
        await self.db.refresh(notification)
        
        # Queue push notification if enabled (to be implemented in Phase 4)
        if is_critical or await self._check_push_preference(user_id, notification_type):
            await self._queue_push_notification(user_id, notification)
        
        return notification
    
    async def create_bulk_notifications(
        self,
        notifications_data: List[Dict[str, Any]]
    ) -> List[Notification]:
        """
        Create multiple notifications efficiently.
        
        Args:
            notifications_data: List of dicts with keys:
                - user_id, notification_type, title, message, data, is_critical
        
        Returns:
            List of created Notifications
        """
        created = []
        
        for data in notifications_data:
            notification = await self.create_notification(
                user_id=data['user_id'],
                notification_type=data['notification_type'],
                title=data['title'],
                message=data['message'],
                data=data.get('data'),
                is_critical=data.get('is_critical')
            )
            if notification:
                created.append(notification)
        
        return created
    
    async def _check_in_app_preference(
        self, 
        user_id: str, 
        notification_type: str
    ) -> bool:
        """Check if user has in-app notifications enabled for this type."""
        result = await self.db.execute(
            select(NotificationPreference).where(
                NotificationPreference.user_id == user_id
            )
        )
        pref = result.scalar_one_or_none()
        
        # Default to enabled if no preferences exist
        if not pref:
            return True
        
        # Check global toggle
        if not pref.in_app_enabled:
            return False
        
        # Check type-specific preference
        if pref.preferences and notification_type in pref.preferences:
            type_pref = pref.preferences[notification_type]
            return type_pref.get('in_app', True)
        
        return True
    
    async def _check_push_preference(
        self, 
        user_id: str, 
        notification_type: str
    ) -> bool:
        """Check if user has push notifications enabled for this type."""
        result = await self.db.execute(
            select(NotificationPreference).where(
                NotificationPreference.user_id == user_id
            )
        )
        pref = result.scalar_one_or_none()
        
        # Default to enabled if no preferences exist
        if not pref:
            return True
        
        # Check global toggle
        if not pref.push_enabled:
            return False
        
        # Check type-specific preference
        if pref.preferences and notification_type in pref.preferences:
            type_pref = pref.preferences[notification_type]
            return type_pref.get('push', True)
        
        return True
    
    async def _queue_push_notification(
        self, 
        user_id: str, 
        notification: Notification
    ) -> None:
        """
        Send push notification to all user's subscribed devices.
        
        Uses Web Push protocol via pywebpush library.
        """
        # Check if VAPID keys are configured
        if not VAPID_PRIVATE_KEY or not VAPID_PUBLIC_KEY:
            logger.debug(f"[Push] VAPID keys not configured, skipping push for user {user_id}")
            return
        
        # Get user's push subscriptions
        result = await self.db.execute(
            select(PushSubscription).where(
                PushSubscription.user_id == user_id
            )
        )
        subscriptions = result.scalars().all()
        
        if not subscriptions:
            logger.debug(f"[Push] No subscriptions found for user {user_id}")
            return
        
        logger.info(f"[Push] Sending push to {len(subscriptions)} subscription(s) for user {user_id}, type: {notification.type}")
        
        # Prepare push payload
        # Extract URL from notification data if available
        url = '/'
        if notification.data:
            if 'url' in notification.data:
                url = notification.data['url']
            elif 'order_id' in notification.data:
                # Default URL based on notification type
                order_id = notification.data['order_id']
                if notification.type == 'new_order':
                    url = f'/vendor?tab=orders'
                elif notification.type in ['order_accepted', 'order_delivered', 'order_cancelled_by_vendor']:
                    url = '/customer/orders'
                elif notification.type == 'order_cancelled_by_customer':
                    url = f'/vendor?tab=orders'
        
        push_data = {
            'title': notification.title or 'The LSC',
            'body': notification.message,
            'message': notification.message,
            'type': notification.type,
            'notification_id': str(notification.id),
            'is_critical': notification.is_critical,
            'tag': notification.type,
            'url': url,
            'data': notification.data,
        }
        
        # Send to each subscription
        for subscription in subscriptions:
            await self._send_single_push(subscription, push_data)
    
    async def _send_single_push(
        self,
        subscription: PushSubscription,
        data: Dict[str, Any]
    ) -> bool:
        """
        Send push notification to a single subscription.
        
        Returns True if successful, False otherwise.
        """
        try:
            # Import pywebpush here to allow graceful degradation if not installed
            from pywebpush import webpush, WebPushException
            
            subscription_info = {
                'endpoint': subscription.endpoint,
                'keys': {
                    'p256dh': subscription.p256dh_key,
                    'auth': subscription.auth_key,
                }
            }
            
            # Run in thread pool to avoid blocking
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(
                None,
                lambda: webpush(
                    subscription_info=subscription_info,
                    data=json.dumps(data),
                    vapid_private_key=VAPID_PRIVATE_KEY,
                    vapid_claims={'sub': VAPID_CLAIMS_EMAIL}
                )
            )
            
            # Update last_used_at timestamp
            subscription.last_used_at = get_ist_now()
            logger.info(f"[Push] Successfully sent push to endpoint: {subscription.endpoint[:50]}...")
            
            return True
            
        except ImportError:
            # pywebpush not installed - skip silently
            return False
        except Exception as e:
            # Log the error but don't raise - push is best-effort
            error_str = str(e)
            logger.warning(f"[Push] Failed to send push: {error_str[:100]}")
            
            # Check if subscription is invalid (410 Gone or 404)
            if '410' in error_str or '404' in error_str:
                # Subscription is no longer valid - delete it
                logger.info(f"[Push] Removing stale subscription (410/404): {subscription.endpoint[:50]}...")
                try:
                    await self.db.delete(subscription)
                except:
                    pass
            
            return False
    
    # ==================== ORDER EVENT HELPERS ====================
    
    async def notify_new_order(
    self,
    order: Order,
    vendor: Vendor,
    customer: User
) -> Optional[Notification]:
    """Notify vendor of a new order from customer."""

    logger.warning("🔥 notify_new_order() CALLED for vendor=%s", vendor.user_id)

    notification = await self.create_notification(
        user_id=str(vendor.user_id),
        notification_type='new_order',
        title='New Order',
        message=f"New {order.meal_type} order from {customer.name} - ₹{order.total_amount}",
        data={
            'order_id': str(order.id),
            'customer_name': customer.name,
            'meal_type': order.meal_type,
            'total_amount': float(order.total_amount),
            'item_count': len(order.items) if order.items else 0
        },
        is_critical=True
    )

    logger.warning("🔥 Notification CREATED in DB for vendor=%s", vendor.user_id)

    # 🔥 TEMPORARY PUSH TEST (even if push logic exists elsewhere)
    try:
        logger.warning("🔥 ATTEMPTING WEB PUSH for vendor=%s", vendor.user_id)

        # ⬇️ IMPORTANT:
        # Replace `send_web_push_notification` ONLY IF your function name is different
        await self.send_web_push_notification(
            user_id=str(vendor.user_id),
            title=notification.title,
            body=notification.message,
            url=f"/vendor/orders/{order.id}",
            is_critical=True
        )

        logger.warning("✅ WEB PUSH FUNCTION FINISHED for vendor=%s", vendor.user_id)

    except Exception as e:
        logger.error("❌ WEB PUSH FAILED for vendor=%s error=%s", vendor.user_id, str(e))

    return notification

    
    async def notify_order_accepted(
        self,
        order: Order,
        vendor: Vendor
    ) -> Optional[Notification]:
        """Notify customer that vendor accepted their order."""
        return await self.create_notification(
            user_id=str(order.customer_id),
            notification_type='order_accepted',
            title='Order Accepted',
            message=f"Your {order.meal_type} order from {vendor.business_name} has been accepted",
            data={
                'order_id': str(order.id),
                'vendor_name': vendor.business_name,
                'meal_type': order.meal_type,
                'order_date': order.order_date.isoformat() if order.order_date else None
            }
        )
    
    async def notify_order_delivered(
        self,
        order: Order,
        vendor: Vendor
    ) -> Optional[Notification]:
        """Notify customer that order has been delivered."""
        return await self.create_notification(
            user_id=str(order.customer_id),
            notification_type='order_delivered',
            title='Order Delivered',
            message=f"Your {order.meal_type} order from {vendor.business_name} has been delivered",
            data={
                'order_id': str(order.id),
                'vendor_name': vendor.business_name,
                'meal_type': order.meal_type,
                'order_date': order.order_date.isoformat() if order.order_date else None
            }
        )
    
    async def notify_order_cancelled_by_vendor(
        self,
        order: Order,
        vendor: Vendor,
        cancellation_reason: str
    ) -> Optional[Notification]:
        """Notify customer that vendor cancelled their order (critical)."""
        return await self.create_notification(
            user_id=str(order.customer_id),
            notification_type='order_cancelled_by_vendor',
            title='Order Cancelled',
            message=f"{vendor.business_name} cancelled your {order.meal_type} order. Reason: {cancellation_reason}",
            data={
                'order_id': str(order.id),
                'vendor_name': vendor.business_name,
                'meal_type': order.meal_type,
                'cancellation_reason': cancellation_reason
            },
            is_critical=True
        )
    
    async def notify_order_cancelled_by_customer(
        self,
        order: Order,
        customer: User,
        vendor: Vendor
    ) -> Optional[Notification]:
        """Notify vendor that customer cancelled their order."""
        return await self.create_notification(
            user_id=str(vendor.user_id),
            notification_type='order_cancelled_by_customer',
            title='Order Cancelled',
            message=f"{customer.name} cancelled their {order.meal_type} order",
            data={
                'order_id': str(order.id),
                'customer_name': customer.name,
                'meal_type': order.meal_type,
                'total_amount': float(order.total_amount)
            }
        )
    
    # ==================== AVAILABILITY EVENT HELPERS ====================
    
    async def notify_vendor_unavailable(
        self,
        customer_id: str,
        vendor: Vendor,
        affected_date: str,
        affected_meal: str,  # 'lunch', 'dinner', or 'full_day'
        affected_order_ids: List[str]
    ) -> Optional[Notification]:
        """Notify customer that vendor is unavailable for their orders."""
        # Determine notification type based on meal
        if affected_meal == 'lunch':
            notification_type = 'vendor_unavailable_lunch'
            meal_text = 'lunch'
        elif affected_meal == 'dinner':
            notification_type = 'vendor_unavailable_dinner'
            meal_text = 'dinner'
        else:
            notification_type = 'vendor_unavailable_full_day'
            meal_text = 'the day'
        
        return await self.create_notification(
            user_id=customer_id,
            notification_type=notification_type,
            title='Vendor Unavailable',
            message=f"{vendor.business_name} is unavailable for {meal_text} on {affected_date}. Your order may be affected.",
            data={
                'vendor_name': vendor.business_name,
                'affected_date': affected_date,
                'affected_meal': affected_meal,
                'affected_order_ids': affected_order_ids
            },
            is_critical=True
        )
    
    # ==================== SYSTEM NOTIFICATION HELPERS ====================
    
    async def send_welcome_notification(self, user: User) -> Optional[Notification]:
        """Send welcome notification to new user."""
        return await self.create_notification(
            user_id=str(user.id),
            notification_type='welcome',
            title='Welcome to The LSC!',
            message=f"Welcome {user.name}! Start exploring local tiffin vendors and order delicious home-cooked meals.",
            data={
                'user_name': user.name,
                'user_role': user.role
            }
        )
    
    async def send_system_announcement(
        self,
        user_ids: List[str],
        title: str,
        message: str,
        data: Optional[Dict[str, Any]] = None
    ) -> List[Notification]:
        """Send system announcement to multiple users."""
        notifications_data = [
            {
                'user_id': user_id,
                'notification_type': 'system_announcement',
                'title': title,
                'message': message,
                'data': data
            }
            for user_id in user_ids
        ]
        return await self.create_bulk_notifications(notifications_data)
