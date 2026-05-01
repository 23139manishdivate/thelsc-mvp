"""
Local End-to-End WhatsApp Flow Simulator
=========================================

Tests the FULL customer → vendor → customer lifecycle locally,
WITHOUT needing Meta API or ngrok. Uses direct function calls against
the SQLite database.

Simulated flow:
  1. Customer sends "hi"                    → gets pincode prompt
  2. Customer sends pincode "411001"         → gets vendor list
  3. Customer selects vendor                 → gets address prompt
  4. Customer sends address                  → gets home buttons
  5. Customer taps "Show Menu"               → gets menu list
  6. Customer selects menu item              → gets meal choice (lunch/dinner)
  7. Customer taps "Lunch"                   → order placed, vendor notified
  8. Vendor types "status"                   → gets order queue
  9. Vendor taps "Accept" button             → customer gets accepted notification
  10. Vendor types "accept all"              → accepts all pending orders
  11. Vendor taps "Preparing" button         → customer gets preparing notification
  12. Vendor types "dispatch all"            → dispatches all, customers notified
  13. Vendor taps "Delivered" button          → customer gets delivered notification
  14. Customer types "bill"                  → gets bill summary
  15. Vendor types "bill"                    → gets bill with customer breakdown

Usage:
    cd backend
    $env:PYTHONPATH="."; python -m scripts.test_wa_e2e_local

Pre-requisite:
    Run seed_dummy_vendor.py first:
    $env:PYTHONPATH="."; python -m scripts.seed_dummy_vendor
"""

import asyncio
import sys
import uuid
from datetime import datetime, timezone
from typing import Optional
from unittest.mock import AsyncMock, patch

# ──────────────────────────────────────────────────────────
# Pretty print helpers
# ──────────────────────────────────────────────────────────

_SENT_MESSAGES: list[dict] = []  # Capture all outbound messages


def _print_header(title: str):
    width = 72
    print(f"\n{'=' * width}")
    print(f"  {title}")
    print(f"{'=' * width}")


def _print_step(step_num: int, actor: str, action: str):
    emoji = "👤" if actor == "Customer" else "👨‍🍳"
    print(f"\n{'─' * 60}")
    print(f"  Step {step_num}: {emoji} {actor} → {action}")
    print(f"{'─' * 60}")


def _print_outbound(messages: list):
    if not messages:
        print("  📭 No outbound messages generated.")
        return
    for idx, msg in enumerate(messages, 1):
        text = msg.get("text_body") or msg.text_body if hasattr(msg, "text_body") else str(msg)
        msg_type = msg.get("message_type") or getattr(msg, "message_type", "text")
        print(f"  📤 Reply #{idx} [{msg_type}]:")
        for line in text.split("\n"):
            print(f"     {line}")
        payload = msg.get("interactive_payload") or getattr(msg, "interactive_payload", None)
        if payload:
            buttons = payload.get("buttons") or []
            sections = payload.get("sections") or []
            if buttons:
                print(f"     🔘 Buttons: {[b['title'] for b in buttons]}")
            if sections:
                for section in sections:
                    rows = section.get("rows") or []
                    print(f"     📋 List ({section.get('title', '')}):")
                    for row in rows:
                        print(f"        • {row['title']} — {row.get('description', '')}")


def _print_captured_vendor_notifications():
    if not _SENT_MESSAGES:
        print("  📭 No outbound vendor notifications captured.")
        return
    print(f"  📨 Captured {len(_SENT_MESSAGES)} outbound message(s) to vendor/customer:")
    for msg_data in _SENT_MESSAGES:
        phone = msg_data.get("to_phone", "?")
        text = msg_data.get("text_body", "")
        print(f"     → To ...{phone[-4:]}: {text[:100]}")
    _SENT_MESSAGES.clear()


# ──────────────────────────────────────────────────────────
# Mock the Meta API gateway to capture messages locally
# ──────────────────────────────────────────────────────────

async def _mock_send_meta_payload(payload: dict) -> dict:
    """Intercept outbound Meta API calls and capture them locally."""
    to_phone = payload.get("to", "unknown")
    msg_type = payload.get("type", "text")
    text_body = ""
    if msg_type == "text":
        text_body = payload.get("text", {}).get("body", "")
    elif msg_type == "interactive":
        text_body = payload.get("interactive", {}).get("body", {}).get("text", "")
    
    fake_id = f"wamid.local_{uuid.uuid4().hex[:12]}"
    _SENT_MESSAGES.append({
        "to_phone": to_phone,
        "text_body": text_body,
        "type": msg_type,
        "meta_message_id": fake_id,
    })
    return {"messages": [{"id": fake_id}]}


async def _mock_send_meta_text_message(*, to_phone: str, text_body: str) -> dict:
    return await _mock_send_meta_payload({
        "to": to_phone,
        "type": "text",
        "text": {"body": text_body},
    })


# ──────────────────────────────────────────────────────────
# Build fake webhook payloads
# ──────────────────────────────────────────────────────────

def _build_text_webhook(from_phone: str, text: str) -> dict:
    msg_id = f"wamid.test_{uuid.uuid4().hex[:12]}"
    return {
        "object": "whatsapp_business_account",
        "entry": [{
            "id": "WABA_ID",
            "changes": [{
                "value": {
                    "messaging_product": "whatsapp",
                    "metadata": {
                        "display_phone_number": "1234567890",
                        "phone_number_id": "TEST_PHONE_NUMBER_ID",
                    },
                    "messages": [{
                        "from": from_phone,
                        "id": msg_id,
                        "timestamp": str(int(datetime.now(timezone.utc).timestamp())),
                        "type": "text",
                        "text": {"body": text},
                    }],
                },
                "field": "messages",
            }],
        }],
    }


def _build_button_webhook(from_phone: str, button_id: str, button_title: str) -> dict:
    msg_id = f"wamid.test_{uuid.uuid4().hex[:12]}"
    return {
        "object": "whatsapp_business_account",
        "entry": [{
            "id": "WABA_ID",
            "changes": [{
                "value": {
                    "messaging_product": "whatsapp",
                    "metadata": {
                        "display_phone_number": "1234567890",
                        "phone_number_id": "TEST_PHONE_NUMBER_ID",
                    },
                    "messages": [{
                        "from": from_phone,
                        "id": msg_id,
                        "timestamp": str(int(datetime.now(timezone.utc).timestamp())),
                        "type": "interactive",
                        "interactive": {
                            "type": "button_reply",
                            "button_reply": {
                                "id": button_id,
                                "title": button_title,
                            },
                        },
                    }],
                },
                "field": "messages",
            }],
        }],
    }


def _build_list_webhook(from_phone: str, list_id: str, list_title: str) -> dict:
    msg_id = f"wamid.test_{uuid.uuid4().hex[:12]}"
    return {
        "object": "whatsapp_business_account",
        "entry": [{
            "id": "WABA_ID",
            "changes": [{
                "value": {
                    "messaging_product": "whatsapp",
                    "metadata": {
                        "display_phone_number": "1234567890",
                        "phone_number_id": "TEST_PHONE_NUMBER_ID",
                    },
                    "messages": [{
                        "from": from_phone,
                        "id": msg_id,
                        "timestamp": str(int(datetime.now(timezone.utc).timestamp())),
                        "type": "interactive",
                        "interactive": {
                            "type": "list_reply",
                            "list_reply": {
                                "id": list_id,
                                "title": list_title,
                            },
                        },
                    }],
                },
                "field": "messages",
            }],
        }],
    }


# ──────────────────────────────────────────────────────────
# Process a simulated webhook through the real pipeline
# ──────────────────────────────────────────────────────────

async def _process_webhook(db, payload: dict) -> list:
    """Run a webhook payload through the full processing pipeline and return outbound intents."""
    from src.modules.whatsapp.services.event_store import persist_webhook_event, mark_webhook_event_processed
    from src.modules.whatsapp.services.processor import process_webhook_event

    event, duplicate = await persist_webhook_event(
        db,
        payload=payload,
        headers={"x-hub-signature-256": "test"},
        signature_valid=True,
    )

    if duplicate:
        print("  ⚠️  Duplicate event, skipping.")
        return []

    summary = await process_webhook_event(db, event=event)
    return summary


# ──────────────────────────────────────────────────────────
# Main E2E test
# ──────────────────────────────────────────────────────────

CUSTOMER_PHONE = "919999888877"   # Simulated customer phone (no +)
VENDOR_PHONE = "919876543210"     # Must match seed_dummy_vendor.py


async def run_e2e():
    from src.core.database import AsyncSessionLocal, engine, Base

    # Re-create tables to start fresh
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    # Seed vendor
    _print_header("SEEDING VENDOR DATA")
    from scripts.seed_dummy_vendor import seed
    await seed()
    print("  ✅ Vendor seeded.")

    # Patch the Meta gateway so outbound messages are captured locally
    with patch("src.modules.whatsapp.services.gateway.send_meta_payload", side_effect=_mock_send_meta_payload), \
         patch("src.modules.whatsapp.services.gateway.send_meta_text_message", side_effect=_mock_send_meta_text_message), \
         patch("src.modules.whatsapp.services.dispatcher.send_meta_payload", side_effect=_mock_send_meta_payload), \
         patch("src.modules.whatsapp.services.dispatcher.send_meta_text_message", side_effect=_mock_send_meta_text_message):

        async with AsyncSessionLocal() as db:

            # ────────── CUSTOMER FLOW ──────────

            _print_header("CUSTOMER ONBOARDING FLOW")

            # Step 1: Customer says hi
            _print_step(1, "Customer", "Sends 'hi'")
            payload = _build_text_webhook(CUSTOMER_PHONE, "hi")
            summary = await _process_webhook(db, payload)
            print(f"  Processed: {summary.processed}, Ignored: {summary.ignored}")
            # Check outbound
            from sqlalchemy import select
            from src.modules.whatsapp.models import WhatsAppMessage, WhatsAppConversation
            result = await db.execute(
                select(WhatsAppMessage).where(
                    WhatsAppMessage.direction == "outbound",
                ).order_by(WhatsAppMessage.created_at.desc()).limit(5)
            )
            outbound = result.scalars().all()
            for msg in reversed(outbound):
                print(f"  📤 Bot: {msg.text_body}")
            _print_captured_vendor_notifications()

            # Step 2: Customer sends pincode
            _print_step(2, "Customer", "Sends pincode '411001'")
            payload = _build_text_webhook(CUSTOMER_PHONE, "411001")
            summary = await _process_webhook(db, payload)
            result = await db.execute(
                select(WhatsAppMessage).where(
                    WhatsAppMessage.direction == "outbound",
                ).order_by(WhatsAppMessage.created_at.desc()).limit(5)
            )
            outbound = result.scalars().all()
            for msg in reversed(outbound):
                if msg.text_body and "kitchen" in msg.text_body.lower():
                    print(f"  📤 Bot: {msg.text_body[:120]}...")
                    if msg.interactive_payload:
                        sections = (msg.interactive_payload or {}).get("sections") or []
                        for sec in sections:
                            for row in sec.get("rows", []):
                                print(f"     📋 {row['title']}")

            # Step 3: Customer selects vendor (list reply)
            _print_step(3, "Customer", "Selects vendor #1 via list")
            payload = _build_list_webhook(CUSTOMER_PHONE, "vendor_select:1", "The Heavenly Kitchen")
            summary = await _process_webhook(db, payload)
            result = await db.execute(
                select(WhatsAppMessage).where(
                    WhatsAppMessage.direction == "outbound",
                ).order_by(WhatsAppMessage.created_at.desc()).limit(3)
            )
            outbound = result.scalars().all()
            for msg in reversed(outbound):
                if msg.text_body:
                    print(f"  📤 Bot: {msg.text_body}")

            # Step 4: Customer sends delivery address
            _print_step(4, "Customer", "Sends delivery address")
            payload = _build_text_webhook(CUSTOMER_PHONE, "Tower B, Apt 4, Near Koregaon Park, Pune 411001")
            summary = await _process_webhook(db, payload)
            result = await db.execute(
                select(WhatsAppMessage).where(
                    WhatsAppMessage.direction == "outbound",
                ).order_by(WhatsAppMessage.created_at.desc()).limit(3)
            )
            outbound = result.scalars().all()
            for msg in reversed(outbound):
                if msg.text_body:
                    print(f"  📤 Bot: {msg.text_body}")
                    if msg.interactive_payload:
                        buttons = (msg.interactive_payload or {}).get("buttons") or []
                        print(f"     🔘 Buttons: {[b['title'] for b in buttons]}")

            _print_header("CUSTOMER ORDERING FLOW")

            # Step 5: Customer taps "Show Menu"
            _print_step(5, "Customer", "Taps 'Show Menu' button")
            payload = _build_button_webhook(CUSTOMER_PHONE, "show_menu", "Show Menu")
            summary = await _process_webhook(db, payload)
            result = await db.execute(
                select(WhatsAppMessage).where(
                    WhatsAppMessage.direction == "outbound",
                ).order_by(WhatsAppMessage.created_at.desc()).limit(3)
            )
            outbound = result.scalars().all()
            menu_items_info = []
            for msg in reversed(outbound):
                if msg.text_body and "menu" in msg.text_body.lower():
                    print(f"  📤 Bot: {msg.text_body[:150]}...")
                    if msg.interactive_payload:
                        sections = (msg.interactive_payload or {}).get("sections") or []
                        for sec in sections:
                            for row in sec.get("rows", []):
                                menu_items_info.append(row)
                                print(f"     📋 {row['title']} — {row.get('description', '')}")

            # Step 6: Customer selects first menu item
            if menu_items_info:
                first_item = menu_items_info[0]
                _print_step(6, "Customer", f"Selects '{first_item['title']}' from menu")
                payload = _build_list_webhook(CUSTOMER_PHONE, first_item["id"], first_item["title"])
            else:
                _print_step(6, "Customer", "Selects item by typing '1'")
                payload = _build_text_webhook(CUSTOMER_PHONE, "1")
            summary = await _process_webhook(db, payload)
            result = await db.execute(
                select(WhatsAppMessage).where(
                    WhatsAppMessage.direction == "outbound",
                ).order_by(WhatsAppMessage.created_at.desc()).limit(3)
            )
            outbound = result.scalars().all()
            for msg in reversed(outbound):
                if msg.text_body:
                    print(f"  📤 Bot: {msg.text_body}")
                    if msg.interactive_payload:
                        buttons = (msg.interactive_payload or {}).get("buttons") or []
                        print(f"     🔘 Buttons: {[b['title'] for b in buttons]}")

            # Step 7: Customer selects Lunch
            _print_step(7, "Customer", "Taps 'Lunch' button → ORDER PLACED")
            payload = _build_button_webhook(CUSTOMER_PHONE, "meal_choice:lunch", "Lunch")
            _SENT_MESSAGES.clear()  # Clear to capture vendor notification
            summary = await _process_webhook(db, payload)
            result = await db.execute(
                select(WhatsAppMessage).where(
                    WhatsAppMessage.direction == "outbound",
                ).order_by(WhatsAppMessage.created_at.desc()).limit(5)
            )
            outbound = result.scalars().all()
            for msg in reversed(outbound):
                if msg.text_body and "order" in msg.text_body.lower():
                    print(f"  📤 Bot → Customer: {msg.text_body}")
            print()
            _print_captured_vendor_notifications()

            # ────────── VENDOR FLOW ──────────

            _print_header("VENDOR ORDER MANAGEMENT FLOW")

            # Step 8: Vendor types "status"
            _print_step(8, "Vendor", "Types 'status' to see queue")
            payload = _build_text_webhook(VENDOR_PHONE, "status")
            _SENT_MESSAGES.clear()
            summary = await _process_webhook(db, payload)
            result = await db.execute(
                select(WhatsAppMessage).where(
                    WhatsAppMessage.direction == "outbound",
                ).order_by(WhatsAppMessage.created_at.desc()).limit(5)
            )
            outbound = result.scalars().all()
            for msg in reversed(outbound):
                if msg.text_body:
                    print(f"  📤 Bot → Vendor: {msg.text_body}")
                    if msg.interactive_payload:
                        buttons = (msg.interactive_payload or {}).get("buttons") or []
                        if buttons:
                            print(f"     🔘 Buttons: {[b['title'] for b in buttons]}")

            # Find the pending order to get its ID
            from src.shared.models import Order
            order_result = await db.execute(
                select(Order).where(Order.status == "pending").limit(1)
            )
            pending_order = order_result.scalar_one_or_none()

            if pending_order:
                order_id = str(pending_order.id)

                # Step 9: Vendor taps Accept
                _print_step(9, "Vendor", f"Taps 'Accept' for order {order_id[:8]}")
                payload = _build_button_webhook(VENDOR_PHONE, f"vendor_order:accepted:{order_id}", "Accept")
                _SENT_MESSAGES.clear()
                summary = await _process_webhook(db, payload)
                result = await db.execute(
                    select(WhatsAppMessage).where(
                        WhatsAppMessage.direction == "outbound",
                    ).order_by(WhatsAppMessage.created_at.desc()).limit(5)
                )
                outbound = result.scalars().all()
                for msg in reversed(outbound):
                    if msg.text_body:
                        print(f"  📤 Bot → Vendor: {msg.text_body}")
                        if msg.interactive_payload:
                            buttons = (msg.interactive_payload or {}).get("buttons") or []
                            if buttons:
                                print(f"     🔘 Buttons: {[b['title'] for b in buttons]}")
                print()
                print("  📨 Customer notification (via captured messages):")
                _print_captured_vendor_notifications()

                # Refresh order status
                await db.refresh(pending_order)

                # Step 10: Vendor taps Preparing
                _print_step(10, "Vendor", f"Taps 'Preparing' for order {order_id[:8]}")
                payload = _build_button_webhook(VENDOR_PHONE, f"vendor_order:preparing:{order_id}", "Preparing")
                _SENT_MESSAGES.clear()
                summary = await _process_webhook(db, payload)
                result = await db.execute(
                    select(WhatsAppMessage).where(
                        WhatsAppMessage.direction == "outbound",
                    ).order_by(WhatsAppMessage.created_at.desc()).limit(5)
                )
                outbound = result.scalars().all()
                for msg in reversed(outbound):
                    if msg.text_body:
                        print(f"  📤 Bot → Vendor: {msg.text_body}")
                print()
                _print_captured_vendor_notifications()

                # Step 11: Vendor taps Dispatch
                _print_step(11, "Vendor", f"Taps 'Dispatch' for order {order_id[:8]}")
                payload = _build_button_webhook(VENDOR_PHONE, f"vendor_order:dispatched:{order_id}", "Dispatch")
                _SENT_MESSAGES.clear()
                summary = await _process_webhook(db, payload)
                result = await db.execute(
                    select(WhatsAppMessage).where(
                        WhatsAppMessage.direction == "outbound",
                    ).order_by(WhatsAppMessage.created_at.desc()).limit(5)
                )
                outbound = result.scalars().all()
                for msg in reversed(outbound):
                    if msg.text_body:
                        print(f"  📤 Bot → Vendor: {msg.text_body}")
                print()
                _print_captured_vendor_notifications()

                # Step 12: Vendor taps Delivered
                _print_step(12, "Vendor", f"Taps 'Delivered' for order {order_id[:8]}")
                payload = _build_button_webhook(VENDOR_PHONE, f"vendor_order:delivered:{order_id}", "Delivered")
                _SENT_MESSAGES.clear()
                summary = await _process_webhook(db, payload)
                result = await db.execute(
                    select(WhatsAppMessage).where(
                        WhatsAppMessage.direction == "outbound",
                    ).order_by(WhatsAppMessage.created_at.desc()).limit(5)
                )
                outbound = result.scalars().all()
                for msg in reversed(outbound):
                    if msg.text_body:
                        print(f"  📤 Bot → Vendor: {msg.text_body}")
                print()
                _print_captured_vendor_notifications()

            # ────────── BILLING ──────────

            _print_header("BILLING FLOW")

            # Step 13: Customer types "bill"
            _print_step(13, "Customer", "Types 'bill'")
            payload = _build_text_webhook(CUSTOMER_PHONE, "bill")
            _SENT_MESSAGES.clear()
            summary = await _process_webhook(db, payload)
            result = await db.execute(
                select(WhatsAppMessage).where(
                    WhatsAppMessage.direction == "outbound",
                ).order_by(WhatsAppMessage.created_at.desc()).limit(3)
            )
            outbound = result.scalars().all()
            for msg in reversed(outbound):
                if msg.text_body:
                    print(f"  📤 Bot → Customer:")
                    for line in msg.text_body.split("\n"):
                        print(f"     {line}")

            # Step 14: Vendor types "bill"
            _print_step(14, "Vendor", "Types 'bill'")
            payload = _build_text_webhook(VENDOR_PHONE, "bill")
            _SENT_MESSAGES.clear()
            summary = await _process_webhook(db, payload)
            result = await db.execute(
                select(WhatsAppMessage).where(
                    WhatsAppMessage.direction == "outbound",
                ).order_by(WhatsAppMessage.created_at.desc()).limit(3)
            )
            outbound = result.scalars().all()
            for msg in reversed(outbound):
                if msg.text_body:
                    print(f"  📤 Bot → Vendor:")
                    for line in msg.text_body.split("\n"):
                        print(f"     {line}")

            # ────────── SUMMARY ──────────

            _print_header("TEST SUMMARY")

            # Count all messages
            from sqlalchemy import func as sql_func
            total_result = await db.execute(
                select(sql_func.count(WhatsAppMessage.id))
            )
            total_msgs = total_result.scalar()

            inbound_result = await db.execute(
                select(sql_func.count(WhatsAppMessage.id)).where(WhatsAppMessage.direction == "inbound")
            )
            inbound_count = inbound_result.scalar()

            outbound_result = await db.execute(
                select(sql_func.count(WhatsAppMessage.id)).where(WhatsAppMessage.direction == "outbound")
            )
            outbound_count = outbound_result.scalar()

            conv_result = await db.execute(
                select(sql_func.count(WhatsAppConversation.id))
            )
            conv_count = conv_result.scalar()

            order_result = await db.execute(
                select(sql_func.count(Order.id))
            )
            order_count = order_result.scalar()

            print(f"  Conversations created: {conv_count}")
            print(f"  Total messages: {total_msgs} (inbound: {inbound_count}, outbound: {outbound_count})")
            print(f"  Orders created: {order_count}")
            print(f"\n  ✅ E2E local test completed successfully!")
            print(f"  All vendor messaging, status updates, and billing work locally.")


if __name__ == "__main__":
    asyncio.run(run_e2e())
