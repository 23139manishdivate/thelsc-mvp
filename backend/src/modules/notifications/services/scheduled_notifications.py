"""
Scheduled Notifications Service

Handles scheduled/delayed notifications such as:
- Cutoff time reminders (30 minutes before lunch/dinner cutoff)
- Order delivery ETA reminders
- Daily order summaries
- System maintenance alerts

Uses background tasks to schedule and send notifications at appropriate times.
"""

import os
import asyncio
import logging
from datetime import datetime, timedelta, time
from typing import List, Optional, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy import select, and_, or_

logger = logging.getLogger(__name__)

# Scheduler configuration
REMINDER_MINUTES_BEFORE_CUTOFF = 30  # Send reminder 30 minutes before cutoff
DELIVERY_ETA_REMINDER_MINUTES = 30   # Send ETA reminder 30 minutes before expected delivery


class ScheduledNotificationService:
    """
    Service for scheduling and sending time-based notifications.
    
    Runs as a background task that checks for pending notifications
    and sends them at the appropriate time.
    """
    
    def __init__(self, db_url: str):
        self.db_url = db_url
        self.engine = None
        self.async_session = None
        self.running = False
        self._task = None
    
    async def start(self):
        """Start the scheduler background task."""
        if self.running:
            logger.warning("[Scheduler] Already running")
            return
        
        # Import the shared engine and session from database module
        # This ensures we use the same connection config (including PGBouncer settings)
        from src.core.database import engine, AsyncSessionLocal
        
        self.engine = engine
        self.async_session = AsyncSessionLocal
        
        self.running = True
        self._task = asyncio.create_task(self._scheduler_loop())
        logger.info("[Scheduler] Started scheduled notification service")
    
    async def stop(self):
        """Stop the scheduler."""
        self.running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        # Note: We don't dispose the engine since we're using the shared one from database module
        logger.info("[Scheduler] Stopped scheduled notification service")
    
    async def _scheduler_loop(self):
        """Main scheduler loop - runs every minute."""
        while self.running:
            try:
                await self._check_and_send_scheduled_notifications()
            except Exception as e:
                logger.error(f"[Scheduler] Error in scheduler loop: {e}")
            
            # Wait 1 minute before next check
            await asyncio.sleep(60)
    
    async def _check_and_send_scheduled_notifications(self):
        """Check and send all pending scheduled notifications with retry logic."""
        max_retries = 3
        
        for attempt in range(max_retries):
            async with self.async_session() as db:
                try:
                    # Check cutoff time reminders
                    await self._send_cutoff_reminders(db)
                    
                    # Check delivery ETA reminders
                    await self._send_delivery_eta_reminders(db)
                    
                    # Run cleanup once per hour (at minute 0)
                    from src.shared.timezone import get_ist_now
                    now = get_ist_now()
                    if now.minute == 0:
                        await self._run_notification_cleanup(db)
                    
                    await db.commit()
                    return  # Success, exit retry loop
                    
                except Exception as e:
                    error_name = type(e).__name__
                    error_str = str(e)
                    
                    # Check for prepared statement error (PgBouncer issue)
                    is_prepared_stmt_error = (
                        "InvalidSQLStatementNameError" in error_name or
                        "prepared statement" in error_str.lower() or
                        "__asyncpg_stmt_" in error_str
                    )
                    
                    if is_prepared_stmt_error and attempt < max_retries - 1:
                        logger.warning(
                            f"[Scheduler] PreparedStatement error (attempt {attempt + 1}/{max_retries}), retrying..."
                        )
                        await db.rollback()
                        await asyncio.sleep(0.5 * (attempt + 1))  # Backoff: 0.5s, 1s, 1.5s
                        continue
                    else:
                        logger.error(f"[Scheduler] Error checking notifications: {e}")
                        await db.rollback()
                        return  # Don't retry other errors or final attempt
    
    async def _run_notification_cleanup(self, db: AsyncSession):
        """
        Periodic cleanup of old notifications.
        
        - Deletes read notifications older than 30 days
        - Deletes all notifications older than 90 days
        """
        try:
            from .notification_service import NotificationService
            
            notification_service = NotificationService(db)
            deleted_count = await notification_service.cleanup_old_notifications(days=30)
            
            if deleted_count > 0:
                logger.info(f"[Scheduler] Cleaned up {deleted_count} old notifications")
        except Exception as e:
            logger.warning(f"[Scheduler] Notification cleanup failed: {e}")
    
    async def _send_cutoff_reminders(self, db: AsyncSession):
        """
        Send reminders to customers before lunch/dinner cutoff times.
        
        Checks each vendor's cutoff times and sends reminders to customers
        who have that vendor as their default (and haven't ordered yet for that meal).
        """
        from src.shared.models import Vendor, CustomerProfile, Order, User
        from .notification_service import NotificationService
        from src.shared.timezone import get_ist_now
        
        now = get_ist_now()
        today = now.date()
        current_time_str = now.strftime("%H:%M")
        
        # Parse current time
        current_hour, current_minute = map(int, current_time_str.split(":"))
        current_minutes = current_hour * 60 + current_minute
        
        # Get all vendors with cutoff times
        result = await db.execute(
            select(Vendor).where(
                or_(
                    Vendor.lunch_cutoff_time.isnot(None),
                    Vendor.dinner_cutoff_time.isnot(None)
                )
            )
        )
        vendors = result.scalars().all()
        
        notification_service = NotificationService(db)
        
        for vendor in vendors:
            # Check lunch cutoff
            if vendor.lunch_cutoff_time:
                await self._check_meal_cutoff_reminder(
                    db, vendor, "lunch", vendor.lunch_cutoff_time,
                    current_minutes, today, notification_service
                )
            
            # Check dinner cutoff
            if vendor.dinner_cutoff_time:
                await self._check_meal_cutoff_reminder(
                    db, vendor, "dinner", vendor.dinner_cutoff_time,
                    current_minutes, today, notification_service
                )
    
    async def _check_meal_cutoff_reminder(
        self,
        db: AsyncSession,
        vendor,
        meal_type: str,
        cutoff_time_str: str,
        current_minutes: int,
        today,
        notification_service
    ):
        """Check if we should send a cutoff reminder for a specific meal."""
        from src.shared.models import CustomerProfile, Order, User
        
        try:
            # Parse cutoff time
            cutoff_hour, cutoff_minute = map(int, cutoff_time_str.split(":"))
            cutoff_minutes = cutoff_hour * 60 + cutoff_minute
            
            # Calculate reminder time (30 minutes before cutoff)
            reminder_minutes = cutoff_minutes - REMINDER_MINUTES_BEFORE_CUTOFF
            
            # Check if we're in the reminder window (within 1 minute to avoid duplicates)
            if abs(current_minutes - reminder_minutes) > 1:
                return
            
            logger.info(f"[Scheduler] Sending {meal_type} cutoff reminder for {vendor.business_name}")
            
            # Get customers who have this vendor as default
            result = await db.execute(
                select(CustomerProfile).where(
                    CustomerProfile.default_vendor_id == vendor.id
                )
            )
            customer_profiles = result.scalars().all()
            
            for profile in customer_profiles:
                # Check if customer already has an order for this meal today
                order_result = await db.execute(
                    select(Order).where(
                        and_(
                            Order.customer_id == profile.user_id,
                            Order.vendor_id == vendor.id,
                            Order.meal_type == meal_type,
                            Order.order_date == today
                        )
                    )
                )
                existing_order = order_result.scalar_one_or_none()
                
                if existing_order:
                    continue  # Already ordered, skip
                
                # Get user
                user_result = await db.execute(
                    select(User).where(User.id == profile.user_id)
                )
                user = user_result.scalar_one_or_none()
                
                if not user:
                    continue
                
                # Send reminder
                meal_display = "Lunch" if meal_type == "lunch" else "Dinner"
                await notification_service.create_notification(
                    user_id=str(user.id),
                    notification_type="order_update",
                    title=f"⏰ {meal_display} Order Reminder",
                    message=f"Last chance to order {meal_type} from {vendor.business_name}! Cutoff is at {cutoff_time_str}.",
                    data={
                        "vendor_id": str(vendor.id),
                        "vendor_name": vendor.business_name,
                        "meal_type": meal_type,
                        "cutoff_time": cutoff_time_str,
                        "reminder_type": "cutoff_reminder",
                        "url": "/customer"
                    }
                )
                
                logger.info(f"[Scheduler] Sent cutoff reminder to user {user.id}")
                
        except Exception as e:
            logger.error(f"[Scheduler] Error sending cutoff reminder: {e}")
    
    async def _send_delivery_eta_reminders(self, db: AsyncSession):
        """
        Send reminders to customers about upcoming deliveries.
        
        For accepted orders, sends reminder based on typical delivery times.
        """
        from src.shared.models import Order, Vendor, User
        from .notification_service import NotificationService
        from src.shared.timezone import get_ist_now
        
        now = get_ist_now()
        current_time_str = now.strftime("%H:%M")
        
        # Typical delivery times (could be vendor-specific in the future)
        LUNCH_DELIVERY_TIME = "12:30"
        DINNER_DELIVERY_TIME = "20:00"
        
        current_hour, current_minute = map(int, current_time_str.split(":"))
        current_minutes = current_hour * 60 + current_minute
        
        notification_service = NotificationService(db)
        
        # Get accepted orders for today
        result = await db.execute(
            select(Order).where(
                and_(
                    Order.order_date == now.date(),
                    Order.status == "accepted"
                )
            )
        )
        orders = result.scalars().all()
        
        for order in orders:
            # Determine expected delivery time
            if order.meal_type == "lunch":
                delivery_time_str = LUNCH_DELIVERY_TIME
            else:
                delivery_time_str = DINNER_DELIVERY_TIME
            
            try:
                delivery_hour, delivery_minute = map(int, delivery_time_str.split(":"))
                delivery_minutes = delivery_hour * 60 + delivery_minute
                
                # Check if we're 30 minutes before delivery
                reminder_minutes = delivery_minutes - DELIVERY_ETA_REMINDER_MINUTES
                
                if abs(current_minutes - reminder_minutes) > 1:
                    continue
                
                # Get vendor
                vendor_result = await db.execute(
                    select(Vendor).where(Vendor.id == order.vendor_id)
                )
                vendor = vendor_result.scalar_one_or_none()
                
                if not vendor:
                    continue
                
                # Send ETA reminder
                meal_display = "Lunch" if order.meal_type == "lunch" else "Dinner"
                await notification_service.create_notification(
                    user_id=str(order.customer_id),
                    notification_type="order_update",
                    title=f"🍽️ {meal_display} Arriving Soon!",
                    message=f"Your {order.meal_type} order from {vendor.business_name} will arrive in about 30 minutes.",
                    data={
                        "order_id": str(order.id),
                        "vendor_id": str(vendor.id),
                        "vendor_name": vendor.business_name,
                        "meal_type": order.meal_type,
                        "expected_delivery": delivery_time_str,
                        "reminder_type": "delivery_eta",
                        "url": "/customer/orders"
                    }
                )
                
                logger.info(f"[Scheduler] Sent delivery ETA reminder for order {order.id}")
                
            except Exception as e:
                logger.error(f"[Scheduler] Error sending delivery ETA reminder: {e}")


# Singleton instance
_scheduler: Optional[ScheduledNotificationService] = None


async def start_scheduler():
    """Start the global scheduler instance."""
    global _scheduler
    
    if _scheduler is not None:
        return
    
    from src.core.database import DATABASE_URL
    
    _scheduler = ScheduledNotificationService(DATABASE_URL)
    await _scheduler.start()


async def stop_scheduler():
    """Stop the global scheduler instance."""
    global _scheduler
    
    if _scheduler is not None:
        await _scheduler.stop()
        _scheduler = None


def get_scheduler() -> Optional[ScheduledNotificationService]:
    """Get the global scheduler instance."""
    return _scheduler
