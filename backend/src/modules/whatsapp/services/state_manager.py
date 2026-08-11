from datetime import timedelta
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.whatsapp.models import (
    WhatsAppConversation,
    WhatsAppCustomerMapping,
    WhatsAppVendorProfile,
)
from src.modules.whatsapp.schemas import CanonicalInboundMessage
from src.shared.timezone import get_ist_now


async def get_or_create_customer_mapping(
    db: AsyncSession,
    *,
    phone_number: str,
) -> WhatsAppCustomerMapping:
    result = await db.execute(
        select(WhatsAppCustomerMapping).where(WhatsAppCustomerMapping.phone_number == phone_number)
    )
    mapping = result.scalar_one_or_none()
    if mapping:
        return mapping

    mapping = WhatsAppCustomerMapping(
        phone_number=phone_number,
        onboarding_completed=False,
        opt_in_status="unknown",
    )
    db.add(mapping)
    await db.flush()
    return mapping


async def find_vendor_profile_by_phone(
    db: AsyncSession,
    *,
    phone_number: str,
) -> Optional[WhatsAppVendorProfile]:
    result = await db.execute(
        select(WhatsAppVendorProfile).where(WhatsAppVendorProfile.phone_number == phone_number)
    )
    return result.scalar_one_or_none()


async def get_or_create_conversation(
    db: AsyncSession,
    *,
    inbound: CanonicalInboundMessage,
) -> tuple[WhatsAppConversation, Optional[WhatsAppCustomerMapping], Optional[WhatsAppVendorProfile]]:
    customer_mapping: Optional[WhatsAppCustomerMapping] = None
    vendor_profile: Optional[WhatsAppVendorProfile] = None
    now = get_ist_now()

    vendor_profile = await find_vendor_profile_by_phone(db, phone_number=inbound.from_phone)
    if vendor_profile is not None:
        inbound.role = "vendor"
    else:
        inbound.role = "customer"

    if inbound.role == "customer":
        customer_mapping = await get_or_create_customer_mapping(db, phone_number=inbound.from_phone)

    result = await db.execute(
        select(WhatsAppConversation).where(
            WhatsAppConversation.phone_number == inbound.from_phone,
            WhatsAppConversation.role == inbound.role,
        )
    )
    conversation = result.scalar_one_or_none()

    if not conversation:
        conversation = WhatsAppConversation(
            phone_number=inbound.from_phone,
            role=inbound.role,
            customer_mapping_id=customer_mapping.id if customer_mapping else None,
            vendor_profile_id=vendor_profile.id if vendor_profile else None,
            vendor_id=vendor_profile.vendor_id if vendor_profile else (customer_mapping.default_vendor_id if customer_mapping else None),
            user_id=customer_mapping.user_id if customer_mapping else None,
            customer_state="unknown" if inbound.role == "customer" else None,
            vendor_state=vendor_profile.current_state if vendor_profile else ("idle" if inbound.role == "vendor" else None),
            last_message_at=inbound.timestamp or now,
            last_inbound_message_id=inbound.meta_message_id,
        )
        db.add(conversation)
        await db.flush()
    else:
        conversation.last_message_at = inbound.timestamp or now
        conversation.last_inbound_message_id = inbound.meta_message_id
        if customer_mapping and not conversation.customer_mapping_id:
            conversation.customer_mapping_id = customer_mapping.id
            conversation.user_id = customer_mapping.user_id
        if vendor_profile and not conversation.vendor_profile_id:
            conversation.vendor_profile_id = vendor_profile.id
            conversation.vendor_id = vendor_profile.vendor_id

    if customer_mapping:
        customer_mapping.last_inbound_at = inbound.timestamp or now
        customer_mapping.updated_at = now
    if vendor_profile:
        vendor_profile.last_inbound_at = inbound.timestamp or now
        vendor_profile.updated_at = now

    # Track the 24-hour Meta service window for customer conversations.
    # Free-form messages can only be sent within this window; after expiry,
    # only pre-approved templates are allowed.
    if inbound.role == "customer" and inbound.message_type != "status":
        conversation.service_window_open_until = now + timedelta(hours=24)

    return conversation, customer_mapping, vendor_profile


def apply_inbound_state_transition(
    conversation: WhatsAppConversation,
    inbound: CanonicalInboundMessage,
    customer_mapping: Optional[WhatsAppCustomerMapping],
    vendor_profile: Optional[WhatsAppVendorProfile],
) -> None:
    normalized_text = (inbound.text_body or "").strip().lower()
    interactive_message = inbound.message_type in {"interactive_button", "interactive_list"}

    if conversation.role == "customer":
        if not customer_mapping or not customer_mapping.onboarding_completed:
            # During onboarding, the handler manages state transitions.
            # Only set initial state if none exists yet.
            if not conversation.customer_state or conversation.customer_state == "unknown":
                if normalized_text and any(ch.isdigit() for ch in normalized_text) and len("".join(ch for ch in normalized_text if ch.isdigit())) in {6, 7}:
                    conversation.customer_state = "awaiting_vendor_selection"
                    if customer_mapping:
                        customer_mapping.current_pincode = "".join(ch for ch in normalized_text if ch.isdigit())[:6]
                else:
                    conversation.customer_state = "awaiting_pincode"
            return

        # Don't override active flow states — let the handler manage them
        active_flow_states = {
            "awaiting_address",
            "confirming_order",
            "awaiting_pincode",
            "awaiting_vendor_selection",
            "awaiting_vendor_email",
            "awaiting_vendor_password",
        }
        if conversation.customer_state in active_flow_states:
            return

        if interactive_message:
            conversation.customer_state = conversation.customer_state or "ready"
        elif normalized_text in {"show menu", "menu", "start", "hi", "hello"}:
            conversation.customer_state = "browsing_menu"
        elif normalized_text in {"my bill", "bill"}:
            conversation.customer_state = "pending_payment"
        elif normalized_text in {"change vendor", "switch vendor"}:
            conversation.customer_state = "switching_vendor"
        elif normalized_text in {"cancel", "cancel order", "cancel my order"}:
            conversation.customer_state = "ready"  # Handler will manage the cancel flow
        else:
            conversation.customer_state = conversation.customer_state or "ready"
    else:
        if inbound.message_type == "status":
            conversation.vendor_state = conversation.vendor_state or "idle"
        elif normalized_text in {"ready", "status", "hi", "hello", "hey", "start"}:
            conversation.vendor_state = "ready_for_orders"
        elif normalized_text in {"pause", "pause orders", "pause today"}:
            conversation.vendor_state = "paused"
        elif normalized_text in {"dispatch all", "dispatch", "deliver all", "deliver", "mark delivered"}:
            conversation.vendor_state = "dispatching"
        else:
            conversation.vendor_state = conversation.vendor_state or (vendor_profile.current_state if vendor_profile else "idle")

async def promote_conversation_to_vendor(
    db: AsyncSession,
    *,
    conversation: WhatsAppConversation,
    vendor_profile: WhatsAppVendorProfile,
) -> WhatsAppConversation:
    """
    After a customer successfully links as a vendor:
    1. Delete the old customer conversation
    2. Create a new vendor conversation for the same phone
    """
    phone = conversation.phone_number
    
    # Delete old customer conversation
    await db.delete(conversation)
    await db.flush()
    
    # Create new vendor conversation
    vendor_conv = WhatsAppConversation(
        phone_number=phone,
        role="vendor",
        vendor_profile_id=vendor_profile.id,
        vendor_id=vendor_profile.vendor_id,
        vendor_state="idle",
        last_message_at=get_ist_now(),
    )
    db.add(vendor_conv)
    await db.flush()
    return vendor_conv
