from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Header, status
from fastapi.responses import PlainTextResponse
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.config import (
    META_API_VERSION,
    META_APP_SECRET,
    META_ACCESS_TOKEN,
    META_PHONE_NUMBER_ID,
    META_VERIFY_TOKEN,
    WHATSAPP_TEST_SEND_SECRET,
)
from src.core.database import get_db
from src.modules.whatsapp import models as whatsapp_models  # noqa: F401
from src.modules.whatsapp.schemas import (
    WhatsAppOutboundTestRequest,
    WhatsAppOutboundTestResponse,
    WhatsAppWebhookAck,
    WhatsAppWebhookHealth,
)
from src.modules.whatsapp.services.gateway import meta_send_configured, send_meta_text_message
from src.modules.whatsapp.services.event_store import mark_webhook_event_processed, persist_webhook_event
from src.modules.whatsapp.services.processor import process_webhook_event
from src.modules.whatsapp.services.gateway import verify_meta_signature

router = APIRouter(prefix="/whatsapp", tags=["WhatsApp"])


@router.get("/webhook", response_class=PlainTextResponse, include_in_schema=False)
async def verify_whatsapp_webhook(
    hub_mode: Optional[str] = Query(default=None, alias="hub.mode"),
    hub_verify_token: Optional[str] = Query(default=None, alias="hub.verify_token"),
    hub_challenge: Optional[str] = Query(default=None, alias="hub.challenge"),
):
    if hub_mode != "subscribe" or not hub_challenge:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid webhook verification request")

    if not META_VERIFY_TOKEN:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="META_VERIFY_TOKEN is not configured")

    if hub_verify_token != META_VERIFY_TOKEN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Webhook verification token mismatch")

    return hub_challenge


@router.get("/health", response_model=WhatsAppWebhookHealth)
async def whatsapp_health() -> WhatsAppWebhookHealth:
    return WhatsAppWebhookHealth(
        configured=bool(META_VERIFY_TOKEN and META_PHONE_NUMBER_ID),
        verify_token_present=bool(META_VERIFY_TOKEN),
        app_secret_present=bool(META_APP_SECRET),
        phone_number_id_present=bool(META_PHONE_NUMBER_ID),
        access_token_present=bool(META_ACCESS_TOKEN),
        api_version=META_API_VERSION,
        timestamp=datetime.utcnow(),
    )


@router.post("/test-send", response_model=WhatsAppOutboundTestResponse, include_in_schema=False)
async def whatsapp_test_send(
    request: WhatsAppOutboundTestRequest,
    x_whatsapp_test_secret: Optional[str] = Header(default=None, alias="X-WhatsApp-Test-Secret"),
) -> WhatsAppOutboundTestResponse:
    if not WHATSAPP_TEST_SEND_SECRET:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Test send endpoint is not enabled",
        )

    if x_whatsapp_test_secret != WHATSAPP_TEST_SEND_SECRET:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid test send secret",
        )

    if not meta_send_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Meta outbound messaging is not configured yet",
        )

    try:
        response = await send_meta_text_message(
            to_phone=request.to_phone,
            text_body=request.text_body,
        )
        meta_messages = response.get("messages") or []
        return WhatsAppOutboundTestResponse(
            status="sent",
            detail="Test message accepted by Meta",
            meta_message_id=meta_messages[0].get("id") if meta_messages else None,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Meta send failed: {exc}",
        ) from exc


@router.post("/webhook", response_model=WhatsAppWebhookAck)
async def receive_whatsapp_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
    x_hub_signature_256: Optional[str] = Header(default=None, alias="X-Hub-Signature-256"),
):
    raw_body = await request.body()
    signature_valid = verify_meta_signature(raw_body, x_hub_signature_256)

    if signature_valid is False:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid webhook signature")

    payload = await request.json()
    headers = {key: value for key, value in request.headers.items()}
    event, duplicate = await persist_webhook_event(
        db,
        payload=payload,
        headers=headers,
        signature_valid=signature_valid,
    )

    processed_messages = 0
    ignored_messages = 0
    if not duplicate:
        try:
            summary = await process_webhook_event(db, event=event)
            processed_messages = summary.processed
            ignored_messages = summary.ignored
        except Exception as exc:
            await mark_webhook_event_processed(
                db,
                event=event,
                status="failed",
                error_message=str(exc),
            )
            raise

    return WhatsAppWebhookAck(
        status="accepted",
        event_id=str(event.id),
        duplicate=duplicate,
        processed_messages=processed_messages,
        ignored_messages=ignored_messages,
    )
