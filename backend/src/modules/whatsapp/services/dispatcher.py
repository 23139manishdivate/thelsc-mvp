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
