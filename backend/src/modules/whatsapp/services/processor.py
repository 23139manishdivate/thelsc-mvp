from __future__ import annotations

import logging

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.whatsapp.handlers.customer_onboarding import handle_customer_message
from src.modules.whatsapp.handlers.vendor_actions import handle_vendor_message
from src.modules.whatsapp.models import WhatsAppMessage, WhatsAppWebhookEvent
from src.modules.whatsapp.schemas import ProcessedWebhookSummary
from src.modules.whatsapp.services.dispatcher import deliver_outbound_message, queue_outbound_messages
from src.modules.whatsapp.services.event_store import mark_webhook_event_processed
from src.modules.whatsapp.services.parser import parse_inbound_messages
from src.modules.whatsapp.services.state_manager import (
    apply_inbound_state_transition,
    get_or_create_conversation,
)
from src.shared.timezone import get_ist_now

logger = logging.getLogger(__name__)


async def process_webhook_event(
    db: AsyncSession,
    *,
    event: WhatsAppWebhookEvent,
) -> ProcessedWebhookSummary:
    canonical_messages = parse_inbound_messages(event.payload)
    summary = ProcessedWebhookSummary()

    if not canonical_messages:
        await mark_webhook_event_processed(db, event=event, status="ignored")
        summary.ignored = 1
        return summary

    try:
        for inbound in canonical_messages:
            if inbound.message_type == "status":
                updated_existing = await _apply_status_update(db, inbound=inbound)
                if updated_existing:
                    summary.processed += 1
                    summary.message_ids.append(str(updated_existing.id))
                    continue

                # _apply_status_update found no matching outbound message.
                # Before inserting a new row, guard against duplicate inserts
                # (Meta commonly retries the same status event multiple times).
                result = await db.execute(
                    select(WhatsAppMessage).where(WhatsAppMessage.meta_message_id == inbound.meta_message_id)
                )
                existing_status_message = result.scalar_one_or_none()
                if existing_status_message:
                    summary.ignored += 1
                    if str(existing_status_message.id) not in summary.message_ids:
                        summary.message_ids.append(str(existing_status_message.id))
                    continue
                # Fall through to create a new inbound status record below.

            else:
                # Non-status messages: dedup by meta_message_id before inserting.
                result = await db.execute(
                    select(WhatsAppMessage).where(WhatsAppMessage.meta_message_id == inbound.meta_message_id)
                )
                existing_message = result.scalar_one_or_none()
                if existing_message:
                    summary.ignored += 1
                    if str(existing_message.id) not in summary.message_ids:
                        summary.message_ids.append(str(existing_message.id))
                    continue

            conversation, customer_mapping, vendor_profile = await get_or_create_conversation(
                db,
                inbound=inbound,
            )
            apply_inbound_state_transition(conversation, inbound, customer_mapping, vendor_profile)

            message = WhatsAppMessage(
                conversation_id=conversation.id,
                direction="inbound",
                status="received" if inbound.message_type != "status" else "delivered",
                meta_message_id=inbound.meta_message_id,
                order_id=conversation.active_order_id,
                vendor_id=conversation.vendor_id,
                user_id=conversation.user_id,
                message_type=inbound.message_type,
                text_body=inbound.text_body,
                interactive_payload={
                    "interactive_id": inbound.interactive_id,
                    "interactive_title": inbound.interactive_title,
                    "status_value": inbound.status_value,
                } if inbound.interactive_id or inbound.status_value else None,
                raw_payload=inbound.raw_payload,
                received_at=inbound.timestamp or get_ist_now(),
                sent_at=inbound.timestamp if inbound.message_type == "status" else None,
                delivered_at=inbound.timestamp if inbound.message_type == "status" and inbound.status_value == "delivered" else None,
                read_at=inbound.timestamp if inbound.message_type == "status" and inbound.status_value == "read" else None,
            )
            db.add(message)
            try:
                # Use a savepoint so that a concurrent-duplicate IntegrityError
                # only rolls back this single INSERT, not the entire transaction.
                async with db.begin_nested():
                    await db.flush()
            except IntegrityError:
                # A concurrent webhook invocation already inserted a row with
                # this meta_message_id.  The savepoint is automatically rolled
                # back; the outer transaction is still healthy.
                logger.warning(
                    "Duplicate meta_message_id ignored (concurrent insert race): %s",
                    inbound.meta_message_id,
                )
                summary.ignored += 1
                continue

            outbound_intents = []
            if inbound.message_type == "status":
                outbound_intents = []
            elif conversation.role == "customer" and customer_mapping:
                outbound_intents = await handle_customer_message(
                    db,
                    inbound=inbound,
                    conversation=conversation,
                    customer_mapping=customer_mapping,
                )
            elif conversation.role == "vendor" and vendor_profile:
                outbound_intents = await handle_vendor_message(
                    db,
                    inbound=inbound,
                    conversation=conversation,
                    vendor_profile=vendor_profile,
                )

            queued_messages = await queue_outbound_messages(
                db,
                conversation=conversation,
                intents=outbound_intents,
            )
            for queued in queued_messages:
                try:
                    await deliver_outbound_message(
                        db,
                        conversation=conversation,
                        message=queued,
                    )
                except Exception as exc:
                    queued.status = "failed"
                    queued.error_message = str(exc)
                    queued.retry_count = (queued.retry_count or 0)
                    await db.flush()

            summary.processed += 1
            summary.conversation_ids.append(str(conversation.id))
            summary.message_ids.append(str(message.id))
            summary.message_ids.extend(str(queued.id) for queued in queued_messages)

        # Single commit for all processing + event status update
        status = "processed" if summary.processed > 0 else "ignored"
        await mark_webhook_event_processed(db, event=event, status=status)
        await db.commit()
    except Exception:
        await db.rollback()
        raise

    summary.conversation_ids = list(dict.fromkeys(summary.conversation_ids))
    summary.message_ids = list(dict.fromkeys(summary.message_ids))
    return summary


async def _apply_status_update(
    db: AsyncSession,
    *,
    inbound,
) -> WhatsAppMessage | None:
    result = await db.execute(
        select(WhatsAppMessage).where(WhatsAppMessage.meta_message_id == inbound.meta_message_id)
    )
    message = result.scalar_one_or_none()
    if not message:
        return None

    status_value = inbound.status_value or "delivered"
    message.status = status_value if status_value in {"sent", "delivered", "read", "failed"} else message.status
    message.raw_payload = inbound.raw_payload

    if status_value == "sent":
        message.sent_at = inbound.timestamp or get_ist_now()
    elif status_value == "delivered":
        message.delivered_at = inbound.timestamp or get_ist_now()
    elif status_value == "read":
        message.read_at = inbound.timestamp or get_ist_now()
    elif status_value == "failed":
        message.error_message = str((inbound.raw_payload or {}).get("errors") or "Meta delivery failed")

    await db.flush()
    return message
