from datetime import datetime
from typing import Any, Dict, Literal, Optional

from pydantic import BaseModel


class WhatsAppWebhookAck(BaseModel):
    status: str
    event_id: Optional[str] = None
    duplicate: bool = False
    processed_messages: int = 0
    ignored_messages: int = 0


class WhatsAppWebhookHealth(BaseModel):
    configured: bool
    verify_token_present: bool
    app_secret_present: bool
    phone_number_id_present: bool
    access_token_present: bool
    api_version: str
    timestamp: datetime


class WhatsAppOutboundTestRequest(BaseModel):
    to_phone: str
    text_body: str


class WhatsAppOutboundTestResponse(BaseModel):
    status: str
    detail: str
    meta_message_id: Optional[str] = None


class CanonicalInboundMessage(BaseModel):
    provider: Literal["meta"] = "meta"
    role: Literal["customer", "vendor"]
    from_phone: str
    to_phone_number_id: Optional[str] = None
    meta_message_id: str
    message_type: Literal["text", "interactive_button", "interactive_list", "status", "unsupported"]
    text_body: Optional[str] = None
    interactive_id: Optional[str] = None
    interactive_title: Optional[str] = None
    status_value: Optional[str] = None
    timestamp: Optional[datetime] = None
    raw_payload: Dict[str, Any]


class ProcessedWebhookSummary(BaseModel):
    processed: int = 0
    ignored: int = 0
    conversation_ids: list[str] = []
    message_ids: list[str] = []


class OutboundMessageIntent(BaseModel):
    text_body: str
    message_type: Literal["text", "interactive_list", "interactive_button"] = "text"
    interactive_payload: Optional[Dict[str, Any]] = None
