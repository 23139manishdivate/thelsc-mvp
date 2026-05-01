from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from src.modules.whatsapp.schemas import CanonicalInboundMessage


def _normalize_phone(phone: Optional[str]) -> str:
    if not phone:
        return ""
    digits = "".join(ch for ch in str(phone) if ch.isdigit())
    return digits


def _parse_timestamp(timestamp_value: Optional[str]) -> Optional[datetime]:
    if not timestamp_value:
        return None
    try:
        from src.shared.timezone import IST
        utc_dt = datetime.fromtimestamp(int(timestamp_value), tz=timezone.utc)
        return utc_dt.astimezone(IST).replace(tzinfo=None)
    except (TypeError, ValueError):
        return None


def _infer_role(from_phone: str, metadata_phone: Optional[str]) -> str:
    """
    Placeholder role inference:
    - unknown numbers default to customer
    - vendor profile mapping will override later in state management
    """
    if metadata_phone and _normalize_phone(from_phone) == _normalize_phone(metadata_phone):
        return "vendor"
    return "customer"


def parse_inbound_messages(payload: Dict[str, Any]) -> List[CanonicalInboundMessage]:
    messages: List[CanonicalInboundMessage] = []

    for entry in payload.get("entry") or []:
        for change in entry.get("changes") or []:
            value = change.get("value") or {}
            metadata = value.get("metadata") or {}
            display_phone_number = metadata.get("display_phone_number")
            phone_number_id = metadata.get("phone_number_id")

            for message in value.get("messages") or []:
                from_phone = _normalize_phone(message.get("from"))
                message_type = message.get("type") or "unsupported"
                role = _infer_role(from_phone, display_phone_number)
                text_body = None
                interactive_id = None
                interactive_title = None
                canonical_type = "unsupported"

                if message_type == "text":
                    canonical_type = "text"
                    text_body = (message.get("text") or {}).get("body")
                elif message_type == "interactive":
                    interactive = message.get("interactive") or {}
                    interactive_type = interactive.get("type")
                    if interactive_type == "button_reply":
                        canonical_type = "interactive_button"
                        reply = interactive.get("button_reply") or {}
                        interactive_id = reply.get("id")
                        interactive_title = reply.get("title")
                    elif interactive_type == "list_reply":
                        canonical_type = "interactive_list"
                        reply = interactive.get("list_reply") or {}
                        interactive_id = reply.get("id")
                        interactive_title = reply.get("title")

                messages.append(
                    CanonicalInboundMessage(
                        role=role,
                        from_phone=from_phone,
                        to_phone_number_id=phone_number_id,
                        meta_message_id=message["id"],
                        message_type=canonical_type,
                        text_body=text_body,
                        interactive_id=interactive_id,
                        interactive_title=interactive_title,
                        timestamp=_parse_timestamp(message.get("timestamp")),
                        raw_payload=message,
                    )
                )

            for status in value.get("statuses") or []:
                recipient_phone = _normalize_phone(status.get("recipient_id"))
                role = _infer_role(recipient_phone, display_phone_number)
                messages.append(
                    CanonicalInboundMessage(
                        role=role,
                        from_phone=recipient_phone,
                        to_phone_number_id=phone_number_id,
                        meta_message_id=status["id"],
                        message_type="status",
                        status_value=status.get("status"),
                        timestamp=_parse_timestamp(status.get("timestamp")),
                        raw_payload=status,
                    )
                )

    return messages
