"""Centralized Notification Service

All notification creation flows through this service to ensure consistency,
proper preference checking, real-time delivery, and push notification support.

Moved from backend/app/services/notification_service.py to backend/src/modules/notifications/services/notification_service.py
"""

from typing import Optional, List, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete, and_, func
from datetime import datetime, timedelta
import json
import os
import asyncio
import logging
import hashlib
from fastapi import BackgroundTasks

logger = logging.getLogger(__name__)

from src.shared.models import (
    Notification, 
    NotificationPreference, 
    PushSubscription,
    User,
    Vendor,
    Order,
    CRITICAL_NOTIFICATION_TYPES
)
from src.shared.timezone import get_ist_now
from src.modules.realtime.router import broadcast_to_user

# VAPID Configuration
_vapid_private_key_raw = os.getenv("VAPID_PRIVATE_KEY", "")
_vapid_public_key_raw = os.getenv("VAPID_PUBLIC_KEY", "")
VAPID_CLAIMS_EMAIL = os.getenv("VAPID_CLAIMS_EMAIL", "mailto:support@thelsc.in")

def _prepare_vapid_private_key(raw_key: str) -> str:
    """Convert VAPID private key to the raw base64url format pywebpush needs.
    
    pywebpush expects EITHER:
    - A file path to a PEM file
    - A raw base64url-encoded 32-byte EC private key string
    
    It does NOT accept PEM strings directly. Azure stores our key in PEM
    format with literal \\n characters, so we must convert it.
    """
    if not raw_key:
        return ""
    
    key = raw_key.strip()
    
    # Handle escaped newlines from Azure (literal \\n -> actual newlines)
    key = key.replace("\\n", "\n")
    
    # Remove surrounding quotes Azure might add
    key = key.strip('"').strip("'")
    
    # If it's a PEM key, parse it and extract the raw 32-byte private scalar
    if "-----BEGIN" in key:
        try:
            from cryptography.hazmat.primitives.serialization import load_pem_private_key
            import base64
            
            pem_bytes = key.encode('utf-8')
            private_key = load_pem_private_key(pem_bytes, password=None)
            
            # Extract the raw 32-byte private number
            private_numbers = private_key.private_numbers()
            raw_bytes = private_numbers.private_value.to_bytes(32, byteorder='big')
            
            # Convert to base64url (no padding) — this is what pywebpush expects
            raw_b64url = base64.urlsafe_b64encode(raw_bytes).rstrip(b'=').decode('ascii')
            
            logger.info(f"[VAPID] Converted PEM private key to raw base64url ({len(raw_b64url)} chars)")
            return raw_b64url
            
        except Exception as e:
            logger.error(f"[VAPID] Failed to parse PEM private key: {e}")
            return key
    
    # For raw base64url keys, just clean up whitespace
    key = key.replace("\n", "").replace("\r", "").replace(" ", "")
    return key

def _clean_vapid_public_key(raw_key: str) -> str:
    """Clean VAPID public key from environment variable."""
    if not raw_key:
        return ""
    key = raw_key.strip()
    key = key.replace("\\n", "\n")
    key = key.strip('"').strip("'")
    key = key.replace("\n", "").replace("\r", "").replace(" ", "")
    return key

VAPID_PRIVATE_KEY = _prepare_vapid_private_key(_vapid_private_key_raw) or None
VAPID_PUBLIC_KEY = _clean_vapid_public_key(_vapid_public_key_raw) or None


class NotificationService:
    """
    Centralized service for creating and managing notifications.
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
        is_critical: Optional[bool] = None,
        background_tasks: Optional[BackgroundTasks] = None
    ) -> Optional[Notification]:
        
        if is_critical is None:
            is_critical = notification_type in CRITICAL_NOTIFICATION_TYPES
        
        if not is_critical:
            should_send = await self._check_in_app_preference(user_id, notification_type)
            if not should_send:
                return None
        
        if await self._is_duplicate_notification(user_id, notification_type, data):
            # logger.debug(f"[Notification] Skipping duplicate notification for user {user_id}, type {notification_type}")
            return None
        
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
        
        # Broadcast to real-time SSE connections (instant delivery)
        try:
            await broadcast_to_user(user_id, notification)
        except Exception as e:
            logger.warning(f"[Notification] Failed to broadcast real-time: {e}")
        
        # Send push notification if enabled
        # CRITICAL: We must collect subscriptions and prepare push data NOW,
        # while the DB session is still alive. FastAPI's BackgroundTasks run
        # AFTER the response is sent and AFTER get_db() closes the session.
        # If we defer DB access to a background task, it silently fails
        # because self.db is already closed.
        if is_critical or await self._check_push_preference(user_id, notification_type):
            try:
                # Collect all subscriptions while DB is alive
                push_tasks = await self._prepare_push_tasks(user_id, notification)
                
                if push_tasks:
                    # Send pushes synchronously — reliability over response time
                    # asyncio.create_task was unreliable (tasks could be GC'd)
                    await self._execute_push_tasks(push_tasks)
                    logger.info(f"[Push] Sent {len(push_tasks)} push notification(s) for user {user_id}")
                else:
                    logger.info(f"[Push] No push tasks prepared for user {user_id}")
            except Exception as e:
                logger.error(f"[Notification] Push notification failed: {e}", exc_info=True)
        
        return notification
    
    async def create_bulk_notifications(
        self,
        notifications_data: List[Dict[str, Any]]
    ) -> List[Notification]:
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
    
    async def _is_duplicate_notification(
        self,
        user_id: str,
        notification_type: str,
        data: Optional[Dict[str, Any]]
    ) -> bool:
        try:
            key_content = f"{user_id}:{notification_type}:{json.dumps(data, sort_keys=True) if data else ''}"
            idempotency_hash = hashlib.md5(key_content.encode()).hexdigest()[:16]
            
            cutoff_time = get_ist_now() - timedelta(minutes=5)
            
            result = await self.db.execute(
                select(Notification).where(
                    and_(
                        Notification.user_id == user_id,
                        Notification.type == notification_type,
                        Notification.created_at >= cutoff_time
                    )
                ).limit(10)
            )
            recent_notifications = result.scalars().all()
            
            for notif in recent_notifications:
                existing_key = f"{notif.user_id}:{notif.type}:{json.dumps(notif.data, sort_keys=True) if notif.data else ''}"
                existing_hash = hashlib.md5(existing_key.encode()).hexdigest()[:16]
                if existing_hash == idempotency_hash:
                    return True
            
            return False
        except Exception as e:
            logger.warning(f"[Notification] Duplicate check failed: {e}")
            return False
    
    async def cleanup_old_notifications(
        self,
        days: int = 30,
        user_id: Optional[str] = None
    ) -> int:
        try:
            cutoff_time = get_ist_now() - timedelta(days=days)
            
            query = delete(Notification).where(
                and_(
                    Notification.created_at < cutoff_time,
                    Notification.is_read == True
                )
            )
            
            if user_id:
                query = query.where(Notification.user_id == user_id)
            
            result = await self.db.execute(query)
            
            very_old_cutoff = get_ist_now() - timedelta(days=90)
            old_unread_query = delete(Notification).where(
                Notification.created_at < very_old_cutoff
            )
            if user_id:
                old_unread_query = old_unread_query.where(Notification.user_id == user_id)
            
            old_result = await self.db.execute(old_unread_query)
            
            total_deleted = result.rowcount + old_result.rowcount
            await self.db.commit()
            
            logger.info(f"[Notification] Cleaned up {total_deleted} old notifications")
            return total_deleted
            
        except Exception as e:
            logger.error(f"[Notification] Cleanup failed: {e}")
            return 0
    
    async def _check_in_app_preference(
        self, 
        user_id: str, 
        notification_type: str
    ) -> bool:
        result = await self.db.execute(
            select(NotificationPreference).where(
                NotificationPreference.user_id == user_id
            )
        )
        pref = result.scalar_one_or_none()
        
        if not pref:
            return True
        
        if not pref.in_app_enabled:
            return False
        
        if pref.preferences and notification_type in pref.preferences:
            type_pref = pref.preferences[notification_type]
            return type_pref.get('in_app', True)
        
        return True
    
    async def _check_push_preference(
        self, 
        user_id: str, 
        notification_type: str
    ) -> bool:
        result = await self.db.execute(
            select(NotificationPreference).where(
                NotificationPreference.user_id == user_id
            )
        )
        pref = result.scalar_one_or_none()
        
        if not pref:
            return True
        
        if not pref.push_enabled:
            return False
        
        if pref.preferences and notification_type in pref.preferences:
            type_pref = pref.preferences[notification_type]
            return type_pref.get('push', True)
        
        return True
    
    async def _prepare_push_tasks(
        self,
        user_id: str,
        notification: Notification
    ) -> List[Dict[str, Any]]:
        """
        Collect push subscriptions and build push payloads while DB session is alive.
        Returns a list of ready-to-send push tasks that don't need DB access.
        
        This MUST be called within the request lifecycle (while self.db is open).
        """
        result = await self.db.execute(
            select(PushSubscription).where(
                PushSubscription.user_id == user_id
            )
        )
        subscriptions = result.scalars().all()
        
        if not subscriptions:
            logger.debug(f"[Push] No subscriptions found for user {user_id}")
            return []
        
        logger.info(f"[Push] Found {len(subscriptions)} subscription(s) for user {user_id}")
        
        # Separate Expo (mobile) and Web Push (browser) subscriptions
        from src.modules.notifications.services.expo_push import is_expo_token
        
        tasks = []
        
        # Build URL for notification
        url = '/'
        if notification.data:
            if 'url' in notification.data:
                url = notification.data['url']
            elif 'order_id' in notification.data:
                if notification.type == 'new_order':
                    url = '/vendor?tab=orders'
                elif notification.type in ['order_accepted', 'order_preparing', 'order_dispatched', 'order_delivered', 'order_rejected', 'order_failed_delivery', 'order_cancelled_by_vendor']:
                    url = '/customer/orders'
                elif notification.type == 'order_cancelled_by_customer':
                    url = '/vendor?tab=orders'
        
        image_url = None
        badge_url = '/icons/badge-72x72.png'
        if notification.data:
            image_url = notification.data.get('image_url')
        
        actions = self._get_notification_actions(notification.type, notification.data)
        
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
            'image': image_url,
            'badge': badge_url,
            'icon': '/icons/icon-192x192.png',
            'actions': actions,
            'vibrate': [200, 100, 200, 100, 200] if notification.is_critical else [200, 100, 200],
            'requireInteraction': notification.is_critical,
            'timestamp': get_ist_now().isoformat(),
        }
        
        for sub in subscriptions:
            if is_expo_token(sub.endpoint):
                # Expo (mobile) task
                from src.modules.notifications.services.expo_push import extract_expo_token
                tasks.append({
                    'type': 'expo',
                    'token': extract_expo_token(sub.endpoint),
                    'title': notification.title or 'The LSC',
                    'body': notification.message,
                    'data': {
                        'type': notification.type,
                        'notification_id': str(notification.id),
                        **(
                            {'order_id': notification.data['order_id'], 'action': 'view_order'}
                            if notification.data and 'order_id' in notification.data
                            else {'action': 'view_notifications'}
                        ),
                    },
                    'is_critical': notification.is_critical,
                })
            elif VAPID_PRIVATE_KEY and VAPID_PUBLIC_KEY:
                # Web Push (VAPID) task — extract data NOW while DB is alive
                tasks.append({
                    'type': 'web',
                    'subscription_info': {
                        'endpoint': sub.endpoint,
                        'keys': {
                            'p256dh': sub.p256dh_key,
                            'auth': sub.auth_key,
                        }
                    },
                    'push_data': push_data,
                    'user_id': str(sub.user_id),
                })
        
        return tasks
    
    async def _execute_push_tasks(self, tasks: List[Dict[str, Any]]) -> None:
        """
        Execute push notification tasks without needing DB access.
        This can safely run after the request is complete.
        Also cleans up expired (410) subscriptions from the database.
        """
        expired_endpoints = []
        
        for task in tasks:
            try:
                if task['type'] == 'web':
                    success = await self._send_web_push_standalone(
                        task['subscription_info'],
                        task['push_data'],
                        task['user_id'],
                    )
                    if not success:
                        # Check if it was a 410 by looking at the endpoint
                        expired_endpoints.append(task['subscription_info']['endpoint'])
                elif task['type'] == 'expo':
                    from src.modules.notifications.services.expo_push import send_expo_push
                    result = await send_expo_push(
                        token=task['token'],
                        title=task['title'],
                        body=task['body'],
                        data=task['data'],
                        is_critical=task.get('is_critical', False),
                    )
                    if result.get('success'):
                        logger.info(f"[Expo Push] ✅ Sent successfully")
                    else:
                        logger.warning(f"[Expo Push] ❌ Failed: {result.get('error', 'unknown')}")
            except Exception as e:
                logger.error(f"[Push] Task execution failed: {e}")
        
        # Clean up expired subscriptions from database
        if expired_endpoints:
            try:
                from src.core.database import AsyncSessionLocal
                async with AsyncSessionLocal() as cleanup_session:
                    for endpoint in expired_endpoints:
                        try:
                            result = await cleanup_session.execute(
                                select(PushSubscription).where(
                                    PushSubscription.endpoint == endpoint
                                )
                            )
                            expired_sub = result.scalar_one_or_none()
                            if expired_sub:
                                await cleanup_session.delete(expired_sub)
                                logger.info(f"[Push Cleanup] Deleted expired subscription: {endpoint[:50]}...")
                        except Exception as e:
                            logger.warning(f"[Push Cleanup] Failed to delete: {e}")
                    await cleanup_session.commit()
                    logger.info(f"[Push Cleanup] Cleaned up {len(expired_endpoints)} expired subscription(s)")
            except Exception as e:
                logger.warning(f"[Push Cleanup] Bulk cleanup failed: {e}")
    
    async def _send_web_push_standalone(
        self,
        subscription_info: Dict[str, Any],
        push_data: Dict[str, Any],
        user_id: str,
        retry_count: int = 0,
        max_retries: int = 3
    ) -> bool:
        """
        Send a Web Push (VAPID) notification without needing DB access.
        All subscription data is passed in directly.
        """
        try:
            from pywebpush import webpush, WebPushException
            
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: webpush(
                    subscription_info=subscription_info,
                    data=json.dumps(push_data),
                    vapid_private_key=VAPID_PRIVATE_KEY,
                    vapid_claims={'sub': VAPID_CLAIMS_EMAIL}
                )
            )
            
            logger.info(f"[Web Push] ✅ Sent successfully to user {user_id} (HTTP {response.status_code})")
            return True
            
        except ImportError:
            logger.error("[Web Push] ❌ pywebpush not installed!")
            return False
        except Exception as e:
            error_str = str(e)
            logger.warning(f"[Web Push] ❌ Failed (attempt {retry_count + 1}): {error_str[:200]}")
            
            if '410' in error_str or '404' in error_str:
                logger.warning(f"[Web Push] Subscription expired for user {user_id}")
                return False
            
            if retry_count < max_retries:
                delay = (2 ** retry_count) + 0.5
                await asyncio.sleep(delay)
                return await self._send_web_push_standalone(
                    subscription_info, push_data, user_id,
                    retry_count + 1, max_retries
                )
            
            return False
    
    async def _queue_push_notification(
        self, 
        user_id: str, 
        notification: Notification
    ) -> None:
        """DEPRECATED: Use _prepare_push_tasks + _execute_push_tasks instead.
        
        This method required DB access and would silently fail when called
        from a BackgroundTask because FastAPI closes the DB session before
        background tasks run.
        """
        result = await self.db.execute(
            select(PushSubscription).where(
                PushSubscription.user_id == user_id
            )
        )
        subscriptions = result.scalars().all()
        
        if not subscriptions:
            return
        
        # Separate Expo (mobile) and Web Push (browser) subscriptions
        from src.modules.notifications.services.expo_push import is_expo_token
        
        expo_subscriptions = []
        web_subscriptions = []
        for sub in subscriptions:
            if is_expo_token(sub.endpoint):
                expo_subscriptions.append(sub)
            else:
                web_subscriptions.append(sub)
        
        # --- Send to Expo (mobile) subscriptions ---
        if expo_subscriptions:
            await self._send_expo_push_to_subscriptions(
                expo_subscriptions, notification
            )
        
        # --- Send to Web Push (VAPID) subscriptions ---
        if web_subscriptions and VAPID_PRIVATE_KEY and VAPID_PUBLIC_KEY:
            url = '/'
            if notification.data:
                if 'url' in notification.data:
                    url = notification.data['url']
                elif 'order_id' in notification.data:
                    order_id = notification.data['order_id']
                    if notification.type == 'new_order':
                        url = f'/vendor?tab=orders'
                    elif notification.type in ['order_accepted', 'order_preparing', 'order_dispatched', 'order_delivered', 'order_rejected', 'order_failed_delivery', 'order_cancelled_by_vendor']:
                        url = '/customer/orders'
                    elif notification.type == 'order_cancelled_by_customer':
                        url = f'/vendor?tab=orders'
            
            image_url = None
            badge_url = '/icons/badge-72x72.png'
            if notification.data:
                image_url = notification.data.get('image_url')
            
            actions = self._get_notification_actions(notification.type, notification.data)
            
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
                'image': image_url,
                'badge': badge_url,
                'icon': '/icons/icon-192x192.png',
                'actions': actions,
                'vibrate': [200, 100, 200, 100, 200] if notification.is_critical else [200, 100, 200],
                'requireInteraction': notification.is_critical,
                'timestamp': get_ist_now().isoformat(),
            }
            
            for subscription in web_subscriptions:
                await self._send_single_web_push(subscription, push_data)
    
    async def _send_expo_push_to_subscriptions(
        self,
        subscriptions: list,
        notification: Notification
    ) -> None:
        """
        Send push notification to all Expo (mobile) subscriptions for a user.
        Handles token extraction, sending, analytics, and cleanup of stale tokens.
        """
        from src.modules.notifications.services.expo_push import (
            send_expo_push,
            extract_expo_token,
        )
        
        # Build the data payload that the mobile app expects
        expo_data = {
            'type': notification.type,
            'notification_id': str(notification.id),
        }
        if notification.data:
            # Pass order_id for tap-to-navigate
            if 'order_id' in notification.data:
                expo_data['order_id'] = notification.data['order_id']
            # Pass any extra data the mobile app might need
            expo_data['action'] = 'view_order' if 'order_id' in notification.data else 'view_notifications'
        
        user_id = str(subscriptions[0].user_id) if subscriptions else None
        
        for subscription in subscriptions:
            token = extract_expo_token(subscription.endpoint)
            
            # Track analytics
            try:
                from src.modules.notifications.services.notification_analytics import track_push_sent
                await track_push_sent(
                    self.db, str(subscription.user_id),
                    notification.type, str(notification.id)
                )
            except Exception:
                pass
            
            result = await send_expo_push(
                token=token,
                title=notification.title or 'The LSC',
                body=notification.message,
                data=expo_data,
                is_critical=notification.is_critical,
            )
            
            if result.get('success'):
                # Update last_used_at
                subscription.last_used_at = get_ist_now()
                
                try:
                    from src.modules.notifications.services.notification_analytics import track_push_delivered
                    await track_push_delivered(
                        self.db, str(subscription.user_id),
                        notification.type, str(notification.id)
                    )
                except Exception:
                    pass
            
            elif result.get('should_remove'):
                # Device unregistered — remove stale subscription
                logger.info(
                    f"[Expo Push] Removing stale subscription for user "
                    f"{subscription.user_id}: {subscription.endpoint[:50]}..."
                )
                try:
                    await self.db.delete(subscription)
                except Exception as e:
                    logger.warning(f"[Expo Push] Failed to remove stale subscription: {e}")
                
                try:
                    from src.modules.notifications.services.notification_analytics import track_push_failed
                    await track_push_failed(
                        self.db, str(subscription.user_id),
                        notification.type, str(notification.id),
                        "Device not registered (Expo)"
                    )
                except Exception:
                    pass
            
            else:
                # Other failure
                try:
                    from src.modules.notifications.services.notification_analytics import track_push_failed
                    await track_push_failed(
                        self.db, str(subscription.user_id),
                        notification.type, str(notification.id),
                        result.get('error', 'Unknown Expo push error')
                    )
                except Exception:
                    pass
    
    def _get_notification_actions(
        self, 
        notification_type: str, 
        data: Optional[Dict[str, Any]]
    ) -> List[Dict[str, str]]:
        actions = []
        
        if notification_type == 'new_order':
            actions = [
                {'action': 'view', 'title': '📋 View Order'},
                {'action': 'accept', 'title': '✅ Quick Accept'},
            ]
        elif notification_type in ['order_accepted', 'order_preparing', 'order_dispatched', 'order_delivered']:
            actions = [
                {'action': 'view', 'title': '📋 View Details'},
            ]
        elif notification_type.startswith('order_cancelled') or notification_type in ['order_rejected', 'order_failed_delivery']:
            actions = [
                {'action': 'view', 'title': '📋 View Details'},
                {'action': 'contact', 'title': '📞 Contact'},
            ]
        elif notification_type.startswith('vendor_unavailable'):
            actions = [
                {'action': 'reorder', 'title': '🔄 Find Alternative'},
            ]
        else:
            actions = [
                {'action': 'view', 'title': 'View'},
                {'action': 'dismiss', 'title': 'Dismiss'},
            ]
        
        return actions
    
    async def _send_single_web_push(
        self,
        subscription: PushSubscription,
        data: Dict[str, Any],
        retry_count: int = 0,
        max_retries: int = 3
    ) -> bool:
        """Send a Web Push (VAPID) notification to a browser subscription."""
        notification_id = data.get('notification_id')
        notification_type = data.get('type', 'unknown')
        user_id = str(subscription.user_id)
        
        try:
            from src.modules.notifications.services.notification_analytics import track_push_sent
            await track_push_sent(self.db, user_id, notification_type, notification_id)
        except Exception:
            pass
        
        try:
            from pywebpush import webpush, WebPushException
            
            subscription_info = {
                'endpoint': subscription.endpoint,
                'keys': {
                    'p256dh': subscription.p256dh_key,
                    'auth': subscription.auth_key,
                }
            }
            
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
            
            subscription.last_used_at = get_ist_now()
            
            try:
                from src.modules.notifications.services.notification_analytics import track_push_delivered
                await track_push_delivered(self.db, user_id, notification_type, notification_id)
            except Exception:
                pass
            
            return True
            
        except ImportError:
            return False
        except Exception as e:
            error_str = str(e)
            logger.warning(f"[Web Push] Failed to send (attempt {retry_count + 1}): {error_str[:100]}")
            
            if '410' in error_str or '404' in error_str:
                try:
                    await self.db.delete(subscription)
                except:
                    pass
                
                try:
                    from src.modules.notifications.services.notification_analytics import track_push_failed
                    await track_push_failed(
                        self.db, user_id, notification_type, notification_id,
                        "Subscription expired (410/404)"
                    )
                except Exception:
                    pass
                
                return False
            
            if '429' in error_str:
                logger.warning(f"[Web Push] Rate limited, will retry with backoff")
            
            if retry_count < max_retries:
                delay = (2 ** retry_count) + (asyncio.get_event_loop().time() % 1)
                await asyncio.sleep(delay)
                return await self._send_single_web_push(
                    subscription, data, retry_count + 1, max_retries
                )
            
            try:
                from src.modules.notifications.services.notification_analytics import track_push_failed
                await track_push_failed(
                    self.db, user_id, notification_type, notification_id,
                    f"Max retries exceeded: {error_str[:100]}"
                )
            except Exception:
                pass
            
            return False
    
    async def notify_new_order(
        self,
        order: Order,
        vendor: Vendor,
        customer: User,
        background_tasks: Optional[BackgroundTasks] = None
    ) -> Optional[Notification]:
        return await self.create_notification(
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
            is_critical=True,
            background_tasks=background_tasks
        )
    
    async def notify_order_accepted(
        self,
        order: Order,
        vendor: Vendor,
        background_tasks: Optional[BackgroundTasks] = None
    ) -> Optional[Notification]:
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
            },
            background_tasks=background_tasks
        )

    async def notify_order_preparing(
        self,
        order: Order,
        vendor: Vendor,
        background_tasks: Optional[BackgroundTasks] = None
    ) -> Optional[Notification]:
        return await self.create_notification(
            user_id=str(order.customer_id),
            notification_type='order_preparing',
            title='Order Being Prepared',
            message=f"Your {order.meal_type} order from {vendor.business_name} is being prepared",
            data={
                'order_id': str(order.id),
                'vendor_name': vendor.business_name,
                'meal_type': order.meal_type,
                'order_date': order.order_date.isoformat() if order.order_date else None
            },
            background_tasks=background_tasks
        )

    async def notify_order_dispatched(
        self,
        order: Order,
        vendor: Vendor,
        background_tasks: Optional[BackgroundTasks] = None
    ) -> Optional[Notification]:
        return await self.create_notification(
            user_id=str(order.customer_id),
            notification_type='order_dispatched',
            title='Order Dispatched',
            message=f"Your {order.meal_type} order from {vendor.business_name} is on the way",
            data={
                'order_id': str(order.id),
                'vendor_name': vendor.business_name,
                'meal_type': order.meal_type,
                'order_date': order.order_date.isoformat() if order.order_date else None
            },
            background_tasks=background_tasks
        )
    
    async def notify_order_delivered(
        self,
        order: Order,
        vendor: Vendor,
        background_tasks: Optional[BackgroundTasks] = None
    ) -> Optional[Notification]:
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
            },
            background_tasks=background_tasks
        )

    async def notify_order_rejected(
        self,
        order: Order,
        vendor: Vendor,
        rejection_reason: str,
        background_tasks: Optional[BackgroundTasks] = None
    ) -> Optional[Notification]:
        return await self.create_notification(
            user_id=str(order.customer_id),
            notification_type='order_rejected',
            title='Order Rejected',
            message=f"{vendor.business_name} could not accept your {order.meal_type} order. Reason: {rejection_reason}",
            data={
                'order_id': str(order.id),
                'vendor_name': vendor.business_name,
                'meal_type': order.meal_type,
                'rejection_reason': rejection_reason
            },
            is_critical=True,
            background_tasks=background_tasks
        )

    async def notify_order_failed_delivery(
        self,
        order: Order,
        vendor: Vendor,
        failure_reason: str,
        background_tasks: Optional[BackgroundTasks] = None
    ) -> Optional[Notification]:
        return await self.create_notification(
            user_id=str(order.customer_id),
            notification_type='order_failed_delivery',
            title='Delivery Update',
            message=f"There was an issue delivering your {order.meal_type} order from {vendor.business_name}. Reason: {failure_reason}",
            data={
                'order_id': str(order.id),
                'vendor_name': vendor.business_name,
                'meal_type': order.meal_type,
                'failure_reason': failure_reason
            },
            is_critical=True,
            background_tasks=background_tasks
        )
    
    async def notify_order_cancelled_by_vendor(
        self,
        order: Order,
        vendor: Vendor,
        cancellation_reason: str,
        background_tasks: Optional[BackgroundTasks] = None
    ) -> Optional[Notification]:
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
            is_critical=True,
            background_tasks=background_tasks
        )
    
    async def notify_order_cancelled_by_customer(
        self,
        order: Order,
        customer: User,
        vendor: Vendor,
        background_tasks: Optional[BackgroundTasks] = None
    ) -> Optional[Notification]:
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
            },
            background_tasks=background_tasks
        )
    
    async def notify_vendor_unavailable(
        self,
        customer_id: str,
        vendor: Vendor,
        affected_date: str,
        affected_meal: str,
        affected_order_ids: List[str]
    ) -> Optional[Notification]:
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
    
    async def send_welcome_notification(self, user: User) -> Optional[Notification]:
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
