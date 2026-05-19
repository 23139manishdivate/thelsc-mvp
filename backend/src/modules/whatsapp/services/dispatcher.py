from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.whatsapp.models import WhatsAppConversation, WhatsAppMessage
from src.modules.whatsapp.schemas import OutboundMessageIntent
from src.modules.whatsapp.services.gateway import (
    build_interactive_button_message_payload,
    build_interactive_list_message_payload,
    send_meta_payload,
    send_meta_text_message,
)
from src.shared.timezone import get_ist_now

import logging

logger = logging.getLogger(__name__)


async def queue_outbound_messages(
    db: AsyncSession,
    *,
    conversation: WhatsAppConversation,
    intents: list[OutboundMessageIntent],
) -> list[WhatsAppMessage]:
    queued_messages: list[WhatsAppMessage] = []

    for intent in intents:
        message = WhatsAppMessage(
            conversation_id=conversation.id,
            direction="outbound",
            status="queued",
            order_id=conversation.active_order_id,
            vendor_id=conversation.vendor_id,
            user_id=conversation.user_id,
            message_type=intent.message_type,
            text_body=intent.text_body,
            interactive_payload=intent.interactive_payload,
        )
        db.add(message)
        await db.flush()
        queued_messages.append(message)

    return queued_messages


async def deliver_outbound_message(
    db: AsyncSession,
    *,
    conversation: WhatsAppConversation,
    message: WhatsAppMessage,
) -> WhatsAppMessage:
    # Check the 24-hour Meta service window for customer conversations.
    # If expired, we cannot send free-form messages — only templates.
    # Since template sending is not yet implemented, mark as failed with a
    # clear reason so the retry mechanism can attempt later or escalate.
    if conversation.role == "customer" and conversation.service_window_open_until:
        now = get_ist_now()
        if now > conversation.service_window_open_until:
            message.status = "failed"
            message.error_message = (
                "Service window expired — customer last messaged more than 24h ago. "
                "Free-form messages cannot be sent outside the window."
            )
            logger.warning(
                f"Service window expired for conversation {conversation.id} "
                f"(phone: ...{conversation.phone_number[-4:]}). "
                f"Window closed at {conversation.service_window_open_until}."
            )
            await db.flush()
            return message

    if message.message_type == "text":
        response = await send_meta_text_message(
            to_phone=conversation.phone_number,
            text_body=message.text_body or "",
        )
    elif message.message_type == "interactive_button":
        response = await send_meta_payload(
            build_interactive_button_message_payload(
                to_phone=conversation.phone_number,
                text_body=message.text_body or "",
                interactive_payload=message.interactive_payload or {},
            )
        )
    elif message.message_type == "interactive_list":
        response = await send_meta_payload(
            build_interactive_list_message_payload(
                to_phone=conversation.phone_number,
                text_body=message.text_body or "",
                interactive_payload=message.interactive_payload or {},
            )
        )
    else:
        message.status = "failed"
        message.error_message = f"Unsupported outbound message type: {message.message_type}"
        await db.flush()
        return message

    messages = response.get("messages") or []
    if messages:
        message.meta_message_id = messages[0].get("id")
    message.status = "sent"
    message.sent_at = get_ist_now()
    await db.flush()
    return message


MAX_RETRY_ATTEMPTS = 3


async def retry_failed_outbound_messages(
    db: AsyncSession,
    *,
    max_age_hours: int = 2,
) -> dict:
    """
    Retry recently failed outbound messages (vendor notifications, customer
    confirmations, etc.).  This is the critical safety net that prevents
    orders from being silently swallowed when the initial Meta API call fails.

    Returns a summary dict: {"retried": N, "succeeded": N, "still_failed": N}
    """
    from datetime import timedelta
    from sqlalchemy import select, and_

    cutoff = get_ist_now() - timedelta(hours=max_age_hours)

    result = await db.execute(
        select(WhatsAppMessage).where(
            and_(
                WhatsAppMessage.direction == "outbound",
                WhatsAppMessage.status == "failed",
                WhatsAppMessage.retry_count < MAX_RETRY_ATTEMPTS,
                WhatsAppMessage.created_at >= cutoff,
                # Only retry messages whose failure is NOT a window expiry
                # (those cannot be retried without a template)
                ~WhatsAppMessage.error_message.contains("Service window expired"),
            )
        ).order_by(WhatsAppMessage.created_at.asc())
        .limit(50)  # Process in manageable batches
    )
    failed_messages = result.scalars().all()

    summary = {"retried": 0, "succeeded": 0, "still_failed": 0}

    for msg in failed_messages:
        # Load the conversation for this message
        conv_result = await db.execute(
            select(WhatsAppConversation).where(WhatsAppConversation.id == msg.conversation_id)
        )
        conversation = conv_result.scalar_one_or_none()
        if not conversation:
            logger.warning(f"Retry: conversation {msg.conversation_id} not found for message {msg.id}")
            continue

        msg.retry_count = (msg.retry_count or 0) + 1
        msg.status = "queued"  # Reset status for re-delivery
        msg.error_message = None
        summary["retried"] += 1

        try:
            await deliver_outbound_message(db, conversation=conversation, message=msg)
            if msg.status == "sent":
                summary["succeeded"] += 1
                logger.info(
                    f"Retry succeeded for message {msg.id} "
                    f"(attempt {msg.retry_count}/{MAX_RETRY_ATTEMPTS})"
                )
            else:
                summary["still_failed"] += 1
        except Exception as exc:
            msg.status = "failed"
            msg.error_message = f"Retry attempt {msg.retry_count} failed: {exc}"
            summary["still_failed"] += 1
            logger.warning(
                f"Retry failed for message {msg.id} "
                f"(attempt {msg.retry_count}/{MAX_RETRY_ATTEMPTS}): {exc}"
            )

        await db.flush()

    if summary["retried"] > 0:
        await db.commit()
        logger.info(
            f"Outbound retry sweep: {summary['retried']} retried, "
            f"{summary['succeeded']} succeeded, {summary['still_failed']} still failed"
        )

    return summary
