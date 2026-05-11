"""
WhatsApp Notification Bridge

Cross-channel notification utility that sends WhatsApp messages when
order status changes happen through the website (non-WhatsApp channels).

This bridges the gap between web-based actions and WhatsApp notifications,
ensuring both parties stay informed regardless of which channel was used.
"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.whatsapp.models import (
    WhatsAppConversation,
    WhatsAppCustomerMapping,
    WhatsAppVendorProfile,
)
from src.modules.whatsapp.schemas import OutboundMessageIntent
from src.modules.whatsapp.services.dispatcher import deliver_outbound_message, queue_outbound_messages
from src.shared.models import Order, User, Vendor
from src.shared.timezone import get_ist_now

import logging

logger = logging.getLogger(__name__)


async def notify_vendor_via_whatsapp(
    db: AsyncSession,
    *,
    order: Order,
    event_type: str,
    reason: str = "",
) -> None:
    """
    Send a WhatsApp notification to the vendor when a web-based event occurs.
    
    event_type: 'cancelled_by_customer', 'new_order', etc.
    """
    try:
        # Find vendor's WhatsApp profile
        vendor_wa_result = await db.execute(
            select(WhatsAppVendorProfile).where(WhatsAppVendorProfile.vendor_id == order.vendor_id)
        )
        vendor_wa = vendor_wa_result.scalar_one_or_none()
        if not vendor_wa:
            return

        # Find vendor conversation
        vendor_conv_result = await db.execute(
            select(WhatsAppConversation).where(
                WhatsAppConversation.phone_number == vendor_wa.phone_number,
                WhatsAppConversation.role == "vendor",
            )
        )
        vendor_conv = vendor_conv_result.scalar_one_or_none()
        if not vendor_conv:
            return

        # Build customer info
        customer_name = "Unknown"
        if order.customer_id:
            cust_result = await db.execute(select(User).where(User.id == order.customer_id))
            cust = cust_result.scalar_one_or_none()
            if cust:
                customer_name = cust.name or str(order.customer_id)[:8]

        # Build message based on event type
        if event_type == "cancelled_by_customer":
            text = (
                f"❌ Order cancelled by customer (via website)\n"
                f"Order ID: {str(order.id)[:8]}\n"
                f"Customer: {customer_name}\n"
                f"Meal: {order.meal_type.title()}\n"
                f"Total: Rs {order.total_amount}"
            )
            if reason:
                text += f"\nReason: {reason}"
        else:
            text = (
                f"📢 Order update (via website)\n"
                f"Order ID: {str(order.id)[:8]}\n"
                f"Customer: {customer_name}\n"
                f"Status: {event_type.replace('_', ' ').title()}\n"
                f"Meal: {order.meal_type.title()}\n"
                f"Total: Rs {order.total_amount}"
            )

        intent = OutboundMessageIntent(text_body=text)
        queued = await queue_outbound_messages(db, conversation=vendor_conv, intents=[intent])
        for msg in queued:
            try:
                await deliver_outbound_message(db, conversation=vendor_conv, message=msg)
            except Exception:
                msg.status = "failed"
                await db.flush()

    except Exception as exc:
        logger.warning(f"WhatsApp vendor notification failed (non-critical): {exc}")


async def notify_customer_via_whatsapp(
    db: AsyncSession,
    *,
    order: Order,
    event_type: str,
    reason: str = "",
) -> None:
    """
    Send a WhatsApp notification to the customer when a web-based event occurs.
    
    event_type: 'cancelled_by_vendor', 'accepted', 'rejected', 'delivered', etc.
    """
    try:
        # Find customer's WhatsApp mapping
        customer_mapping_result = await db.execute(
            select(WhatsAppCustomerMapping).where(
                WhatsAppCustomerMapping.user_id == order.customer_id
            )
        )
        customer_mapping = customer_mapping_result.scalar_one_or_none()
        if not customer_mapping:
            return

        # Find customer conversation
        customer_conv_result = await db.execute(
            select(WhatsAppConversation).where(
                WhatsAppConversation.phone_number == customer_mapping.phone_number,
                WhatsAppConversation.role == "customer",
            )
        )
        customer_conv = customer_conv_result.scalar_one_or_none()
        if not customer_conv:
            return

        # Build vendor info
        vendor_name = "your vendor"
        if order.vendor_id:
            vendor_result = await db.execute(select(Vendor).where(Vendor.id == order.vendor_id))
            vendor_obj = vendor_result.scalar_one_or_none()
            if vendor_obj:
                vendor_name = vendor_obj.business_name

        # Build message based on event type
        _STATUS_MESSAGES = {
            "accepted": "Your order has been accepted and will be prepared soon! ✅",
            "preparing": "Your order is now being prepared. 👨‍🍳",
            "dispatched": "Your order is on the way! 🚗",
            "delivered": "Your order has been delivered. Enjoy your meal! 🍽️",
            "rejected": "Unfortunately, your order has been rejected by the vendor.",
            "cancelled_by_vendor": "Your order has been cancelled by the vendor.",
            "failed_delivery": "Delivery for your order could not be completed.",
        }

        base_msg = _STATUS_MESSAGES.get(
            event_type,
            f"Your order status has been updated to: {event_type.replace('_', ' ').title()}"
        )
        text = f"Order {str(order.id)[:8]} ({vendor_name}): {base_msg}"

        if reason and event_type in {"rejected", "failed_delivery", "cancelled_by_vendor"}:
            text += f"\nReason: {reason}"
        if event_type == "delivered":
            text += "\n\nType 'bill' to see your running total."

        # Mark as sent via website
        text += "\n(Updated via website)"

        intent = OutboundMessageIntent(text_body=text)
        queued = await queue_outbound_messages(db, conversation=customer_conv, intents=[intent])
        for msg in queued:
            try:
                await deliver_outbound_message(db, conversation=customer_conv, message=msg)
            except Exception:
                msg.status = "failed"
                await db.flush()

    except Exception as exc:
        logger.warning(f"WhatsApp customer notification failed (non-critical): {exc}")
