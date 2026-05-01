from typing import Any, Dict, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.whatsapp.models import WhatsAppWebhookEvent
from src.modules.whatsapp.services.gateway import (
    build_dedupe_key,
    classify_webhook_payload,
    extract_meta_message_id,
)
from src.shared.timezone import get_ist_now


async def persist_webhook_event(
    db: AsyncSession,
    *,
    payload: Dict[str, Any],
    headers: Dict[str, str],
    signature_valid: Optional[bool],
) -> tuple[WhatsAppWebhookEvent, bool]:
    dedupe_key = build_dedupe_key(payload)

    existing = await db.execute(
        select(WhatsAppWebhookEvent).where(WhatsAppWebhookEvent.dedupe_key == dedupe_key)
    )
    existing_event = existing.scalar_one_or_none()
    if existing_event:
        # Allow retries for events that never completed successfully.
        if existing_event.status in {"pending", "failed"}:
            return existing_event, False
        return existing_event, True

    event = WhatsAppWebhookEvent(
        meta_object=payload.get("object"),
        event_type=classify_webhook_payload(payload),
        dedupe_key=dedupe_key,
        meta_message_id=extract_meta_message_id(payload),
        payload=payload,
        headers=headers,
        signature_valid=signature_valid,
        status="pending",
    )
    db.add(event)
    await db.commit()
    await db.refresh(event)
    return event, False


async def mark_webhook_event_processed(
    db: AsyncSession,
    *,
    event: WhatsAppWebhookEvent,
    status: str,
    error_message: Optional[str] = None,
) -> WhatsAppWebhookEvent:
    event.status = status
    event.error_message = error_message
    event.processed_at = get_ist_now()
    await db.commit()
    await db.refresh(event)
    return event
