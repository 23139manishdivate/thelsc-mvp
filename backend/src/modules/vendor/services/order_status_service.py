from typing import Optional

from fastapi import BackgroundTasks, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.shared.models import Order, OrderItem, User, Vendor
from src.shared.schemas import OrderStatusUpdate
from src.shared.timezone import get_ist_now


VENDOR_VALID_TRANSITIONS = {
    "pending": {"accepted", "rejected", "cancelled_by_vendor"},
    "accepted": {"preparing", "dispatched", "delivered", "cancelled_by_vendor"},
    "preparing": {"dispatched", "delivered", "cancelled_by_vendor"},
    "dispatched": {"delivered", "failed_delivery"},
}


async def update_vendor_order_status_service(
    db: AsyncSession,
    *,
    vendor: Vendor,
    order_id: str,
    update: OrderStatusUpdate,
    background_tasks: Optional[BackgroundTasks] = None,
) -> Order:
    result = await db.execute(
        select(Order)
        .where(
            Order.id == order_id,
            Order.vendor_id == vendor.id,
        )
        .options(
            selectinload(Order.items).selectinload(OrderItem.menu_item),
            selectinload(Order.customer).selectinload(User.customer_profile),
        )
    )
    order = result.scalar_one_or_none()

    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if order.status in ("cancelled_by_customer", "cancelled_by_vendor", "cancelled", "rejected", "failed_delivery"):
        raise HTTPException(status_code=400, detail="Cannot update status of a terminal order")

    if order.status == "delivered":
        raise HTTPException(status_code=400, detail="Cannot update status of a delivered order")

    current_status = order.status
    new_status = update.status
    if new_status == "cancelled":
        new_status = "cancelled_by_vendor"

    valid_next_states = VENDOR_VALID_TRANSITIONS.get(current_status, set())
    if new_status not in valid_next_states:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid status transition from '{current_status}' to '{new_status}'. Valid transitions: {valid_next_states}",
        )

    if new_status in ("cancelled_by_vendor", "rejected", "failed_delivery") and not update.cancellation_reason:
        raise HTTPException(
            status_code=400,
            detail="cancellation_reason is required when cancelling, rejecting, or marking a failed delivery",
        )

    order.status = new_status
    if new_status in ("cancelled_by_vendor", "rejected", "failed_delivery"):
        order.cancellation_reason = update.cancellation_reason
        order.cancelled_by = vendor.user_id
        order.cancelled_at = get_ist_now()

    try:
        from src.modules.notifications.services.notification_service import NotificationService

        notification_service = NotificationService(db)
        if new_status == "accepted":
            await notification_service.notify_order_accepted(order, vendor, background_tasks)
        elif new_status == "preparing":
            await notification_service.notify_order_preparing(order, vendor, background_tasks)
        elif new_status == "dispatched":
            await notification_service.notify_order_dispatched(order, vendor, background_tasks)
        elif new_status == "delivered":
            await notification_service.notify_order_delivered(order, vendor, background_tasks)
        elif new_status == "failed_delivery":
            await notification_service.notify_order_failed_delivery(
                order, vendor, update.cancellation_reason or "", background_tasks
            )
        elif new_status == "rejected":
            await notification_service.notify_order_rejected(order, vendor, update.cancellation_reason or "", background_tasks)
        elif new_status == "cancelled_by_vendor":
            await notification_service.notify_order_cancelled_by_vendor(
                order, vendor, update.cancellation_reason or "", background_tasks
            )
    except ModuleNotFoundError:
        pass

    # Cross-channel: notify customer via WhatsApp when vendor changes status via website
    try:
        from src.modules.whatsapp.services.notification_bridge import notify_customer_via_whatsapp
        await notify_customer_via_whatsapp(
            db,
            order=order,
            event_type=new_status,
            reason=update.cancellation_reason or "",
        )
    except Exception:
        pass  # WhatsApp notification is best-effort

    await db.flush()
    await db.refresh(order)
    return order
