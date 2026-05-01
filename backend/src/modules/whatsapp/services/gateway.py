import hashlib
import hmac
import json
from typing import Any, Dict, Optional

from src.core.config import META_APP_SECRET
from src.core.config import META_ACCESS_TOKEN, META_API_VERSION, META_PHONE_NUMBER_ID


def verify_meta_signature(body: bytes, signature_header: Optional[str]) -> Optional[bool]:
    """
    Verify Meta's X-Hub-Signature-256 header.

    Returns:
        True/False when verification is possible, or None when app secret is not configured.
    """
    if not META_APP_SECRET:
        return None

    if not signature_header or not signature_header.startswith("sha256="):
        return False

    expected = hmac.new(
        META_APP_SECRET.encode("utf-8"),
        body,
        hashlib.sha256,
    ).hexdigest()
    provided = signature_header.split("=", 1)[1]
    return hmac.compare_digest(expected, provided)


def classify_webhook_payload(payload: Dict[str, Any]) -> str:
    entries = payload.get("entry") or []
    if not entries:
        return "unknown"

    for entry in entries:
        for change in entry.get("changes") or []:
            value = change.get("value") or {}
            if value.get("messages"):
                return "messages"
            if value.get("statuses"):
                return "statuses"
    return "unknown"


def extract_meta_message_id(payload: Dict[str, Any]) -> Optional[str]:
    entries = payload.get("entry") or []
    for entry in entries:
        for change in entry.get("changes") or []:
            value = change.get("value") or {}
            messages = value.get("messages") or []
            if messages and messages[0].get("id"):
                return messages[0]["id"]
            statuses = value.get("statuses") or []
            if statuses and statuses[0].get("id"):
                return statuses[0]["id"]
    return None


def build_dedupe_key(payload: Dict[str, Any]) -> str:
    entries = payload.get("entry") or []
    for entry in entries:
        for change in entry.get("changes") or []:
            value = change.get("value") or {}
            messages = value.get("messages") or []
            if messages and messages[0].get("id"):
                return f"meta:message:{messages[0]['id']}"

            statuses = value.get("statuses") or []
            if statuses:
                status = statuses[0]
                message_id = status.get("id")
                status_value = status.get("status") or "unknown"
                timestamp = status.get("timestamp") or "unknown"
                if message_id:
                    return f"meta:status:{message_id}:{status_value}:{timestamp}"

    canonical_payload = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    fingerprint = hashlib.sha256(canonical_payload.encode("utf-8")).hexdigest()
    return f"meta:fingerprint:{fingerprint}"


def meta_send_configured() -> bool:
    return bool(META_ACCESS_TOKEN and META_PHONE_NUMBER_ID)


def build_text_message_payload(*, to_phone: str, text_body: str) -> Dict[str, Any]:
    return {
        "messaging_product": "whatsapp",
        "to": to_phone,
        "type": "text",
        "text": {
            "preview_url": False,
            "body": text_body,
        },
    }


def build_interactive_button_message_payload(
    *,
    to_phone: str,
    text_body: str,
    interactive_payload: Dict[str, Any],
) -> Dict[str, Any]:
    buttons = interactive_payload.get("buttons") or []
    if not buttons:
        raise ValueError("interactive button payload requires at least one button")

    return {
        "messaging_product": "whatsapp",
        "to": to_phone,
        "type": "interactive",
        "interactive": {
            "type": "button",
            "body": {"text": text_body},
            "action": {
                "buttons": [
                    {
                        "type": "reply",
                        "reply": {
                            "id": button["id"],
                            "title": button["title"],
                        },
                    }
                    for button in buttons[:3]
                ]
            },
        },
    }


def build_interactive_list_message_payload(
    *,
    to_phone: str,
    text_body: str,
    interactive_payload: Dict[str, Any],
) -> Dict[str, Any]:
    button_text = interactive_payload.get("button_text") or "View options"
    sections = interactive_payload.get("sections") or []
    if not sections:
        raise ValueError("interactive list payload requires at least one section")

    return {
        "messaging_product": "whatsapp",
        "to": to_phone,
        "type": "interactive",
        "interactive": {
            "type": "list",
            "body": {"text": text_body},
            "action": {
                "button": button_text,
                "sections": sections,
            },
        },
    }


async def send_meta_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    if not meta_send_configured():
        raise RuntimeError("Meta outbound messaging is not configured")

    import httpx

    url = f"https://graph.facebook.com/{META_API_VERSION}/{META_PHONE_NUMBER_ID}/messages"
    headers = {
        "Authorization": f"Bearer {META_ACCESS_TOKEN}",
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.post(url, headers=headers, json=payload)
        response.raise_for_status()
        return response.json()


async def send_meta_text_message(*, to_phone: str, text_body: str) -> Dict[str, Any]:
    payload = build_text_message_payload(to_phone=to_phone, text_body=text_body)
    return await send_meta_payload(payload)
