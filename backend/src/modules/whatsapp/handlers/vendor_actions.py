from __future__ import annotations

from decimal import Decimal
from typing import Dict

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.modules.vendor.services.order_status_service import update_vendor_order_status_service
from src.modules.whatsapp.models import (
    WhatsAppConversation,
    WhatsAppCustomerMapping,
    WhatsAppVendorProfile,
)
from src.modules.whatsapp.schemas import CanonicalInboundMessage, OutboundMessageIntent
from src.modules.whatsapp.services.routing_engine import detect_vendor_intent
from src.shared.models import Order, User, Vendor
from src.shared.schemas import OrderStatusUpdate
from src.shared.timezone import get_ist_now


# ── Status label mapping for customer notifications ──

_STATUS_CUSTOMER_MESSAGES = {
    "accepted": "Your order has been accepted and will be prepared soon!",
    "preparing": "Your order is now being prepared.",
    "dispatched": "Your order is on the way!",
    "delivered": "Your order has been delivered. Enjoy your meal!",
    "cancelled_by_vendor": "Your order has been cancelled by the vendor.",
    "failed_delivery": "Delivery for your order could not be completed.",
}


async def _customer_display_name(db: AsyncSession, order: Order) -> str:
    user_result = await db.execute(select(User).where(User.id == order.customer_id))
    customer = user_result.scalar_one_or_none()
    if customer and customer.name:
        return customer.name

    mapping_result = await db.execute(
        select(WhatsAppCustomerMapping).where(WhatsAppCustomerMapping.user_id == order.customer_id)
    )
    mapping = mapping_result.scalar_one_or_none()
    if mapping and mapping.phone_number:
        return f"Customer ...{mapping.phone_number[-4:]}"

    return str(order.customer_id)[:8]


async def _build_vendor_status_summary(db: AsyncSession, vendor_id: str) -> str:
    today = get_ist_now().date()
    result = await db.execute(
        select(Order.status, func.count(Order.id))
        .where(
            Order.vendor_id == vendor_id,
            func.date(Order.order_date) == today,
        )
        .group_by(Order.status)
    )
    counts = {row[0]: row[1] for row in result.all()}
    total = sum(counts.values())
    return (
        f"📋 Today's queue ({total} orders):\n"
        f"⏳ Pending: {counts.get('pending', 0)}\n"
        f"✅ Accepted: {counts.get('accepted', 0)}\n"
        f"✅ Delivered: {counts.get('delivered', 0)}\n"
        f"❌ Cancelled: {counts.get('cancelled_by_customer', 0) + counts.get('cancelled_by_vendor', 0) + counts.get('rejected', 0)}"
    )


async def _bulk_load_customer_labels(
    db: AsyncSession,
    customer_ids: list,
) -> Dict[str, tuple[str, str]]:
    """
    Pre-load customer display names and phone labels for a batch of customer IDs.
    Returns a dict of {str(customer_id): (display_name, phone_label)}.
    This replaces the per-order N+1 queries with 2 bulk queries total.
    """
    if not customer_ids:
        return {}

    # Bulk load users
    user_result = await db.execute(
        select(User).where(User.id.in_(customer_ids))
    )
    users_by_id = {str(u.id): u for u in user_result.scalars().all()}

    # Bulk load WA mappings
    mapping_result = await db.execute(
        select(WhatsAppCustomerMapping).where(
            WhatsAppCustomerMapping.user_id.in_(customer_ids)
        )
    )
    mappings_by_uid = {str(m.user_id): m for m in mapping_result.scalars().all()}

    labels: Dict[str, tuple[str, str]] = {}
    for cid_raw in customer_ids:
        cid = str(cid_raw)
        user = users_by_id.get(cid)
        mapping = mappings_by_uid.get(cid)
        phone_label = f"...{mapping.phone_number[-4:]}" if mapping else ""

        if user and user.name:
            display_name = user.name
        elif mapping:
            display_name = f"Customer {phone_label}"
        else:
            display_name = cid[:8]

        labels[cid] = (display_name, phone_label)

    return labels


async def _build_vendor_detailed_orders(db: AsyncSession, vendor_id: str) -> str:
    """Build a detailed list of all active (non-delivered, non-cancelled) orders for today."""
    today = get_ist_now().date()
    result = await db.execute(
        select(Order)
        .where(
            Order.vendor_id == vendor_id,
            func.date(Order.order_date) == today,
            Order.status.in_(["pending", "accepted"]),
        )
        .order_by(Order.status, Order.order_date.asc())
    )
    orders = result.scalars().all()

    if not orders:
        return "No active orders right now. 🎉"

    # Bulk-load all customer labels in 2 queries instead of 2 per order
    customer_ids = list({order.customer_id for order in orders})
    labels = await _bulk_load_customer_labels(db, customer_ids)

    status_emoji = {
        "pending": "⏳",
        "accepted": "✅",
    }

    lines = [f"📦 Active orders for today ({len(orders)}):"]
    for order in orders:
        customer_label, phone_label = labels.get(str(order.customer_id), (str(order.customer_id)[:8], ""))
        emoji = status_emoji.get(order.status, "❓")
        lines.append(
            f"{emoji} #{str(order.id)[:8]} | {customer_label} ({phone_label}) | "
            f"{order.meal_type.title()} | Rs {order.total_amount} | {order.status.title()}"
        )

    return "\n".join(lines)


async def _build_vendor_greeting(db: AsyncSession, vendor_id: str) -> str:
    """Build a smart daily greeting for the vendor."""
    today = get_ist_now().date()

    # Count today's orders by status
    result = await db.execute(
        select(Order.status, func.count(Order.id))
        .where(
            Order.vendor_id == vendor_id,
            func.date(Order.order_date) == today,
        )
        .group_by(Order.status)
    )
    counts = {row[0]: row[1] for row in result.all()}
    pending = counts.get("pending", 0)
    total = sum(counts.values())

    greeting = "Good morning! 👨‍🍳\n"
    if total == 0:
        greeting += "No orders yet today. Your WhatsApp queue is ready.\n"
    else:
        greeting += f"You have {total} order(s) today"
        if pending > 0:
            greeting += f" ({pending} pending)"
        greeting += ".\n"

    greeting += (
        "\nQuick commands:\n"
        "• STATUS — live order snapshot\n"
        "• ORDERS — detailed active order list\n"
        "• ACCEPT ALL — accept all pending\n"
        "• DELIVER ALL — mark all accepted as delivered\n"
        "• BILL — today's revenue summary\n"
        "• HELP — see all commands"
    )
    return greeting


async def _vendor_bill_summary(db: AsyncSession, vendor_id: str) -> str:
    """Build a running bill summary for the vendor for today with per-customer breakdown."""
    today = get_ist_now().date()

    # Today's delivered orders with customer details
    today_orders_result = await db.execute(
        select(Order)
        .where(
            Order.vendor_id == vendor_id,
            Order.status == "delivered",
            func.date(Order.order_date) == today,
        )
        .order_by(Order.order_date.asc())
    )
    today_orders = today_orders_result.scalars().all()
    today_total = sum(order.total_amount or Decimal("0") for order in today_orders)
    today_count = len(today_orders)

    # Pre-load all customer labels in 2 bulk queries (eliminates N+1)
    customer_ids = list({order.customer_id for order in today_orders})
    labels = await _bulk_load_customer_labels(db, customer_ids)

    # Per-customer breakdown for today
    customer_totals: dict[str, dict] = {}
    for order in today_orders:
        cid = str(order.customer_id)
        if cid not in customer_totals:
            name_label, phone_label = labels.get(cid, (cid[:8], cid[:8]))
            customer_totals[cid] = {"name": name_label, "phone": phone_label, "total": Decimal("0"), "count": 0}
        customer_totals[cid]["total"] += order.total_amount or Decimal("0")
        customer_totals[cid]["count"] += 1

    # All-time delivered total
    all_result = await db.execute(
        select(func.coalesce(func.sum(Order.total_amount), 0), func.count(Order.id)).where(
            Order.vendor_id == vendor_id,
            Order.status == "delivered",
        )
    )
    all_row = all_result.one()
    all_total = all_row[0] or Decimal("0")
    all_count = all_row[1] or 0

    # Build per-customer lines
    customer_lines = []
    for cid, data in customer_totals.items():
        customer_lines.append(f"  {data['name']} (...{data['phone']}): {data['count']} orders, Rs {data['total']}")

    breakdown = "\n".join(customer_lines) if customer_lines else "  No delivered orders today."

    return (
        f"📊 Bill summary for today:\n"
        f"Delivered: {today_count} orders\n"
        f"Today's revenue: Rs {today_total}\n\n"
        f"Customer breakdown:\n{breakdown}\n\n"
        f"All time:\n"
        f"Total delivered: {all_count} orders\n"
        f"Total revenue: Rs {all_total}"
    )


def _vendor_order_buttons(order: Order) -> list[dict]:
    if order.status == "pending":
        return [
            {"id": f"vendor_order:accepted:{order.id}", "title": "Accept"},
            {"id": f"vendor_order_prompt:cancelled_by_vendor:{order.id}", "title": "Cancel"},
        ]
    if order.status == "accepted":
        return [
            {"id": f"vendor_order:delivered:{order.id}", "title": "Deliver"},
            {"id": f"vendor_order_prompt:cancelled_by_vendor:{order.id}", "title": "Cancel"},
        ]
    return []


async def _build_next_vendor_action(db: AsyncSession, vendor_id: str) -> list[OutboundMessageIntent]:
    today = get_ist_now().date()
    result = await db.execute(
        select(Order)
        .where(
            Order.vendor_id == vendor_id,
            func.date(Order.order_date) == today,
            Order.status.in_(["pending", "accepted"]),
        )
        .order_by(Order.order_date.asc())
    )
    order = result.scalars().first()
    if not order:
        return []

    buttons = _vendor_order_buttons(order)
    if not buttons:
        return []

    customer_name = await _customer_display_name(db, order)
    return [
        OutboundMessageIntent(
            text_body=(
                f"Next actionable order: {str(order.id)[:8]} | "
                f"{customer_name} | {order.meal_type.title()} | "
                f"Rs {order.total_amount} | {order.status}"
            ),
            message_type="interactive_button",
            interactive_payload={"buttons": buttons},
        )
    ]


async def _accept_all_pending_orders(
    db: AsyncSession,
    *,
    vendor: Vendor,
    vendor_profile: WhatsAppVendorProfile,
) -> list[OutboundMessageIntent]:
    """Accept all pending orders for today, notify each customer."""
    today = get_ist_now().date()
    result = await db.execute(
        select(Order).where(
            Order.vendor_id == vendor.id,
            func.date(Order.order_date) == today,
            Order.status == "pending",
        )
    )
    pending_orders = result.scalars().all()

    if not pending_orders:
        return [OutboundMessageIntent(text_body="No pending orders to accept right now.")]

    accepted_count = 0
    for order in pending_orders:
        try:
            await update_vendor_order_status_service(
                db,
                vendor=vendor,
                order_id=str(order.id),
                update=OrderStatusUpdate(status="accepted"),
                background_tasks=None,
            )
            await _notify_customer_status_change(db, order=order, new_status="accepted")
            accepted_count += 1
        except Exception:
            pass  # Skip orders that fail transition (e.g., already accepted)

    follow_up = await _build_next_vendor_action(db, str(vendor.id))
    return [
        OutboundMessageIntent(
            text_body=f"✅ Accepted {accepted_count} pending order(s). All customers have been notified."
        ),
        *follow_up,
    ]


async def _dispatch_all_preparing_orders(
    db: AsyncSession,
    *,
    vendor: Vendor,
    vendor_profile: WhatsAppVendorProfile,
) -> list[OutboundMessageIntent]:
    """Dispatch all orders in 'preparing' status for today, notify each customer."""
    today = get_ist_now().date()
    result = await db.execute(
        select(Order).where(
            Order.vendor_id == vendor.id,
            func.date(Order.order_date) == today,
            Order.status == "preparing",
        )
    )
    preparing_orders = result.scalars().all()

    if not preparing_orders:
        return [OutboundMessageIntent(text_body="No orders in preparing status to dispatch right now.")]

    dispatched_count = 0
    for order in preparing_orders:
        try:
            await update_vendor_order_status_service(
                db,
                vendor=vendor,
                order_id=str(order.id),
                update=OrderStatusUpdate(status="dispatched"),
                background_tasks=None,
            )
            await _notify_customer_status_change(db, order=order, new_status="dispatched")
            dispatched_count += 1
        except Exception:
            pass

    follow_up = await _build_next_vendor_action(db, str(vendor.id))
    return [
        OutboundMessageIntent(
            text_body=f"🚗 Dispatched {dispatched_count} order(s). All customers notified: 'Food on the way!'"
        ),
        *follow_up,
    ]


async def _deliver_all_dispatched_orders(
    db: AsyncSession,
    *,
    vendor: Vendor,
    vendor_profile: WhatsAppVendorProfile,
) -> list[OutboundMessageIntent]:
    """Mark all accepted orders as delivered for today, notify each customer."""
    today = get_ist_now().date()
    result = await db.execute(
        select(Order).where(
            Order.vendor_id == vendor.id,
            func.date(Order.order_date) == today,
            Order.status == "accepted",
        )
    )
    dispatched_orders = result.scalars().all()

    if not dispatched_orders:
        return [OutboundMessageIntent(text_body="No accepted orders to mark as delivered right now.")]

    delivered_count = 0
    for order in dispatched_orders:
        try:
            await update_vendor_order_status_service(
                db,
                vendor=vendor,
                order_id=str(order.id),
                update=OrderStatusUpdate(status="delivered"),
                background_tasks=None,
            )
            await _notify_customer_status_change(db, order=order, new_status="delivered")
            delivered_count += 1
        except Exception:
            pass

    follow_up = await _build_next_vendor_action(db, str(vendor.id))
    return [
        OutboundMessageIntent(
            text_body=f"✅ Marked {delivered_count} order(s) as delivered. Customers notified.\n\nType BILL for today's revenue summary."
        ),
        *follow_up,
    ]


def _parse_vendor_order_action(inbound: CanonicalInboundMessage) -> tuple[str, str] | None:
    action = inbound.interactive_id or ""
    if not action.startswith("vendor_order:"):
        return None
    parts = action.split(":", 2)
    if len(parts) != 3:
        return None
    return parts[1], parts[2]


def _parse_vendor_reason_prompt(inbound: CanonicalInboundMessage) -> tuple[str, str] | None:
    action = inbound.interactive_id or ""
    if not action.startswith("vendor_order_prompt:"):
        return None
    parts = action.split(":", 2)
    if len(parts) != 3:
        return None
    return parts[1], parts[2]


async def _notify_customer_status_change(
    db: AsyncSession,
    *,
    order: Order,
    new_status: str,
    reason: str = "",
) -> None:
    """Send a WhatsApp message to the customer about their order status change."""
    from src.modules.whatsapp.services.dispatcher import deliver_outbound_message, queue_outbound_messages

    # Find the customer's phone via their user_id in wa_customer_mapping
    customer_mapping_result = await db.execute(
        select(WhatsAppCustomerMapping).where(
            WhatsAppCustomerMapping.user_id == order.customer_id
        )
    )
    customer_mapping = customer_mapping_result.scalar_one_or_none()
    if not customer_mapping:
        return

    # Find or create the customer conversation
    customer_conv_result = await db.execute(
        select(WhatsAppConversation).where(
            WhatsAppConversation.phone_number == customer_mapping.phone_number,
            WhatsAppConversation.role == "customer",
        )
    )
    customer_conv = customer_conv_result.scalar_one_or_none()
    if not customer_conv:
        return

    # Look up vendor name for the notification
    vendor_name = "your vendor"
    if order.vendor_id:
        vendor_result = await db.execute(select(Vendor).where(Vendor.id == order.vendor_id))
        vendor_obj = vendor_result.scalar_one_or_none()
        if vendor_obj:
            vendor_name = vendor_obj.business_name

    # Build the status message
    base_msg = _STATUS_CUSTOMER_MESSAGES.get(new_status, f"Your order status has been updated to: {new_status}")
    text = f"Order {str(order.id)[:8]} ({vendor_name}): {base_msg}"
    if reason and new_status in {"failed_delivery", "cancelled_by_vendor"}:
        text += f"\nReason: {reason}"
    if new_status == "delivered":
        text += "\n\nType 'bill' to see your running total."

    intent = OutboundMessageIntent(text_body=text)
    queued = await queue_outbound_messages(db, conversation=customer_conv, intents=[intent])
    for msg in queued:
        try:
            await deliver_outbound_message(db, conversation=customer_conv, message=msg)
        except Exception:
            msg.status = "failed"
            await db.flush()


async def handle_vendor_message(
    db: AsyncSession,
    *,
    inbound: CanonicalInboundMessage,
    conversation: WhatsAppConversation,
    vendor_profile: WhatsAppVendorProfile,
) -> list[OutboundMessageIntent]:

    # ── Handle pending reason collection (cancellation/failed delivery) ──
    if conversation.pending_action and (inbound.text_body or "").strip():
        try:
            pending_type, order_id = conversation.pending_action.split(":", 1)
        except ValueError:
            pending_type, order_id = "", ""

        # Remap legacy 'rejected' to 'cancelled_by_vendor' for unified flow
        if pending_type == "rejected":
            pending_type = "cancelled_by_vendor"

        if pending_type in {"failed_delivery", "cancelled_by_vendor"} and order_id:
            vendor_result = await db.execute(select(Vendor).where(Vendor.id == vendor_profile.vendor_id))
            vendor = vendor_result.scalar_one_or_none()
            if vendor is None:
                conversation.pending_action = None
                return [OutboundMessageIntent(text_body="I could not load your vendor account right now. Please try again.")]

            reason = (inbound.text_body or "").strip()
            try:
                order = await update_vendor_order_status_service(
                    db,
                    vendor=vendor,
                    order_id=order_id,
                    update=OrderStatusUpdate(status=pending_type, cancellation_reason=reason),
                    background_tasks=None,
                )
            except Exception as exc:
                conversation.pending_action = None
                error_msg = str(exc.detail) if hasattr(exc, 'detail') else str(exc)
                return [
                    OutboundMessageIntent(
                        text_body=f"Could not update order {order_id[:8]}: {error_msg}\n\nType STATUS to see your current orders."
                    )
                ]
            conversation.pending_action = None

            # Notify customer (wrapped to ensure vendor always gets a response)
            try:
                await _notify_customer_status_change(db, order=order, new_status=pending_type, reason=reason)
            except Exception:
                pass  # Customer notification is best-effort; vendor still sees confirmation

            follow_up = await _build_next_vendor_action(db, str(vendor_profile.vendor_id))
            status_label = "marked failed delivery" if pending_type == "failed_delivery" else "cancelled"
            return [
                OutboundMessageIntent(
                    text_body=f"✅ Order {str(order.id)[:8]} {status_label}. Reason saved: {reason}\n\nCustomer has been notified."
                ),
                *follow_up,
            ]

    # ── Handle interactive order action buttons (accept, preparing, etc.) ──
    vendor_action = _parse_vendor_order_action(inbound)
    if vendor_action:
        next_status, order_id = vendor_action
        vendor_result = await db.execute(select(Vendor).where(Vendor.id == vendor_profile.vendor_id))
        vendor = vendor_result.scalar_one_or_none()
        if vendor is None:
            return [OutboundMessageIntent(text_body="I could not load your vendor account right now. Please try again.")]

        try:
            order = await update_vendor_order_status_service(
                db,
                vendor=vendor,
                order_id=order_id,
                update=OrderStatusUpdate(status=next_status),
                background_tasks=None,
            )
        except Exception as exc:
            error_msg = str(exc.detail) if hasattr(exc, 'detail') else str(exc)
            return [
                OutboundMessageIntent(
                    text_body=f"Could not update order {order_id[:8]}: {error_msg}\n\nType STATUS to see your current orders."
                )
            ]

        # Notify customer about the status change (best-effort)
        try:
            await _notify_customer_status_change(db, order=order, new_status=next_status)
        except Exception:
            pass  # Customer notification is best-effort; vendor still sees confirmation

        follow_up = await _build_next_vendor_action(db, str(vendor_profile.vendor_id))
        return [
            OutboundMessageIntent(
                text_body=f"✅ Order {str(order.id)[:8]} updated to {order.status}. Customer notified."
            ),
            *follow_up,
        ]

    # ── Handle cancellation/failed delivery reason prompt ──
    vendor_reason_prompt = _parse_vendor_reason_prompt(inbound)
    if vendor_reason_prompt:
        next_status, order_id = vendor_reason_prompt
        # Remap legacy 'rejected' to 'cancelled_by_vendor'
        if next_status == "rejected":
            next_status = "cancelled_by_vendor"
        conversation.pending_action = f"{next_status}:{order_id}"
        if next_status == "cancelled_by_vendor":
            prompt_text = f"Send the cancellation reason for order {order_id[:8]}."
        else:
            prompt_text = f"Send the failed delivery reason for order {order_id[:8]}."
        return [OutboundMessageIntent(text_body=prompt_text)]

    # ── Handle text commands ──
    intent = detect_vendor_intent(inbound.text_body or inbound.interactive_title or inbound.interactive_id)
    today = get_ist_now().date()

    if intent == "greeting":
        vendor_profile.current_state = "ready_for_orders"
        vendor_profile.day_opened_on = today
        conversation.vendor_state = "ready_for_orders"
        return [
            OutboundMessageIntent(
                text_body=await _build_vendor_greeting(db, str(vendor_profile.vendor_id))
            )
        ]

    if intent == "help":
        return [
            OutboundMessageIntent(
                text_body=(
                    "📖 Available commands:\n\n"
                    "• HI — daily greeting + summary\n"
                    "• READY — open your queue for the day\n"
                    "• STATUS — live order counts\n"
                    "• ORDERS — detailed active order list\n"
                    "• ACCEPT ALL — accept all pending orders\n"
                    "• DELIVER ALL — mark all accepted as delivered\n"
                    "• CANCEL #id — cancel a specific order\n"
                    "• BILL — today's revenue + customer breakdown\n"
                    "• PAUSE — pause new order intake\n"
                    "• RESUME — resume order intake\n\n"
                    "You can also tap the buttons sent with each order to manage them individually."
                )
            )
        ]

    if intent == "ready":
        vendor_profile.current_state = "ready_for_orders"
        vendor_profile.day_opened_on = today
        conversation.vendor_state = "ready_for_orders"
        return [
            OutboundMessageIntent(
                text_body="✅ Your WhatsApp operations queue is open for today. Reply STATUS any time for a live snapshot."
            )
        ]

    if intent == "status":
        conversation.vendor_state = "ready_for_orders"
        return [
            OutboundMessageIntent(text_body=await _build_vendor_status_summary(db, str(vendor_profile.vendor_id))),
            *(await _build_next_vendor_action(db, str(vendor_profile.vendor_id))),
        ]

    if intent == "orders":
        conversation.vendor_state = "ready_for_orders"
        return [
            OutboundMessageIntent(text_body=await _build_vendor_detailed_orders(db, str(vendor_profile.vendor_id))),
            *(await _build_next_vendor_action(db, str(vendor_profile.vendor_id))),
        ]

    if intent == "bill":
        return [
            OutboundMessageIntent(text_body=await _vendor_bill_summary(db, str(vendor_profile.vendor_id)))
        ]

    if intent == "unlink":
        # Get the wa_vendor_profiles record
        wa_prof_res = await db.execute(
            select(WhatsAppVendorProfile).where(WhatsAppVendorProfile.phone_number == conversation.phone_number)
        )
        wa_prof = wa_prof_res.scalar_one_or_none()
        
        if wa_prof:
            await db.delete(wa_prof)
            
        # Delete vendor conversation so the customer flow recreates it
        await db.delete(conversation)
        await db.flush()
        
        return [
            OutboundMessageIntent(
                text_body="✅ Your phone has been unlinked from the kitchen.\n\n"
                          "You are now in Customer Mode. To browse menus or order food, type 'Hi'.\n"
                          "To link a kitchen again, type 'Link Vendor'."
            )
        ]

    if intent == "pause":
        vendor_profile.current_state = "paused"
        conversation.vendor_state = "paused"
        return [
            OutboundMessageIntent(
                text_body="⏸ New order intake is paused for today. Existing active orders remain unchanged.\nType RESUME to re-open."
            )
        ]

    if intent == "resume":
        vendor_profile.current_state = "ready_for_orders"
        conversation.vendor_state = "ready_for_orders"
        return [
            OutboundMessageIntent(
                text_body="▶️ Order intake is active again. Reply STATUS for the current queue."
            )
        ]

    if intent == "dispatch":
        conversation.vendor_state = "dispatching"
        vendor_result = await db.execute(select(Vendor).where(Vendor.id == vendor_profile.vendor_id))
        vendor = vendor_result.scalar_one_or_none()
        if vendor is None:
            return [OutboundMessageIntent(text_body="Could not load your vendor account.")]
        return await _dispatch_all_preparing_orders(db, vendor=vendor, vendor_profile=vendor_profile)

    if intent == "deliver_all":
        conversation.vendor_state = "ready_for_orders"
        vendor_result = await db.execute(select(Vendor).where(Vendor.id == vendor_profile.vendor_id))
        vendor = vendor_result.scalar_one_or_none()
        if vendor is None:
            return [OutboundMessageIntent(text_body="Could not load your vendor account.")]
        return await _deliver_all_dispatched_orders(db, vendor=vendor, vendor_profile=vendor_profile)

    if intent == "accept_all":
        vendor_result = await db.execute(select(Vendor).where(Vendor.id == vendor_profile.vendor_id))
        vendor = vendor_result.scalar_one_or_none()
        if vendor is None:
            return [OutboundMessageIntent(text_body="Could not load your vendor account.")]
        return await _accept_all_pending_orders(db, vendor=vendor, vendor_profile=vendor_profile)

    if intent == "cancel_order":
        return await _handle_vendor_cancel_command(
            db,
            text=inbound.text_body or "",
            vendor_profile=vendor_profile,
            conversation=conversation,
        )

    return [
        OutboundMessageIntent(
            text_body="I didn't understand that. Type HELP for a list of commands, or tap the action buttons below any order."
        )
    ]


async def _handle_vendor_cancel_command(
    db: AsyncSession,
    *,
    text: str,
    vendor_profile: WhatsAppVendorProfile,
    conversation: WhatsAppConversation,
) -> list[OutboundMessageIntent]:
    """Handle 'CANCEL #order_id' text command from vendor."""
    # Extract order ID fragment from text (e.g., 'cancel abc12345' or 'cancel #abc12345')
    parts = text.strip().lower().split(None, 1)
    order_fragment = parts[1].lstrip("#").strip() if len(parts) > 1 else ""

    today = get_ist_now().date()
    vendor_result = await db.execute(select(Vendor).where(Vendor.id == vendor_profile.vendor_id))
    vendor = vendor_result.scalar_one_or_none()
    if vendor is None:
        return [OutboundMessageIntent(text_body="Could not load your vendor account.")]

    if order_fragment:
        # Try to find order matching the fragment
        result = await db.execute(
            select(Order)
            .where(
                Order.vendor_id == vendor.id,
                Order.status.in_(["pending", "accepted"]),
                func.date(Order.order_date) == today,
            )
            .order_by(Order.order_date.asc())
        )
        all_orders = result.scalars().all()
        matched = [o for o in all_orders if str(o.id).startswith(order_fragment)]

        if not matched:
            return [OutboundMessageIntent(text_body=f"No active order found matching '#{order_fragment}'. Type ORDERS to see your active orders.")]

        if len(matched) > 1:
            return [OutboundMessageIntent(text_body=f"Multiple orders match '#{order_fragment}'. Please use a longer ID prefix, or use the Cancel button on a specific order.")]

        order = matched[0]
        # Set pending action to collect reason
        conversation.pending_action = f"cancelled_by_vendor:{order.id}"
        customer_name = await _customer_display_name(db, order)
        return [
            OutboundMessageIntent(
                text_body=(
                    f"Cancelling order {str(order.id)[:8]} | {customer_name} | "
                    f"{order.meal_type.title()} | Rs {order.total_amount}\n\n"
                    f"Please send the cancellation reason:"
                )
            )
        ]

    # No order ID given — show the next cancellable order with buttons
    result = await db.execute(
        select(Order)
        .where(
            Order.vendor_id == vendor.id,
            func.date(Order.order_date) == today,
            Order.status.in_(["pending", "accepted"]),
        )
        .order_by(Order.order_date.asc())
    )
    orders = result.scalars().all()

    if not orders:
        return [OutboundMessageIntent(text_body="No active orders to cancel right now. 🎉")]

    order = orders[0]
    customer_name = await _customer_display_name(db, order)
    buttons = [
        {"id": f"vendor_order_prompt:cancelled_by_vendor:{order.id}", "title": "Cancel This"},
    ]
    if order.status == "pending":
        buttons.insert(0, {"id": f"vendor_order:accepted:{order.id}", "title": "Accept Instead"})

    return [
        OutboundMessageIntent(
            text_body=(
                f"Next cancellable order: {str(order.id)[:8]} | "
                f"{customer_name} | {order.meal_type.title()} | "
                f"Rs {order.total_amount} | {order.status.title()}"
            ),
            message_type="interactive_button",
            interactive_payload={"buttons": buttons},
        )
    ]
