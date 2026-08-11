import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool


BACKEND_ROOT = Path(__file__).resolve().parents[2]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from src.core.database import Base
from src.modules.whatsapp.models import (
    WhatsAppConversation,
    WhatsAppCustomerMapping,
    WhatsAppMessage,
    WhatsAppVendorProfile,
    WhatsAppWebhookEvent,
)
from src.modules.whatsapp.schemas import CanonicalInboundMessage
from src.modules.whatsapp.services.gateway import build_dedupe_key
from src.modules.whatsapp.services.gateway import (
    build_interactive_button_message_payload,
    build_interactive_list_message_payload,
)
from src.modules.whatsapp.services.event_store import persist_webhook_event
from src.modules.whatsapp.services.parser import parse_inbound_messages
from src.modules.whatsapp.services.processor import process_webhook_event
from src.modules.whatsapp.services.routing_engine import detect_customer_intent, detect_vendor_intent
from src.modules.whatsapp.handlers.customer_onboarding import handle_customer_message
from src.modules.whatsapp.handlers.vendor_actions import handle_vendor_message
from src.modules.whatsapp.services.state_manager import apply_inbound_state_transition
from src.shared.models import (
    CustomerProfile,
    MenuItem,
    Notification,
    NotificationPreference,
    Order,
    OrderItem,
    PushSubscription,
    User,
    Vendor,
    VendorAvailability,
)
from src.shared.schemas import OrderStatusUpdate


class WhatsAppFoundationTests(unittest.TestCase):
    def test_order_status_update_requires_reason_for_rejection(self):
        with self.assertRaises(Exception):
            OrderStatusUpdate(status="rejected")

        update = OrderStatusUpdate(status="rejected", cancellation_reason="Kitchen closed")
        self.assertEqual(update.status, "rejected")

    def test_whatsapp_models_expose_phase_two_tables(self):
        self.assertEqual(WhatsAppWebhookEvent.__tablename__, "wa_webhook_events")
        self.assertEqual(WhatsAppCustomerMapping.__tablename__, "wa_customer_mapping")
        self.assertEqual(WhatsAppVendorProfile.__tablename__, "wa_vendor_profiles")
        self.assertEqual(WhatsAppConversation.__tablename__, "wa_conversations")
        self.assertEqual(WhatsAppMessage.__tablename__, "wa_messages")

    def test_parser_normalizes_text_messages(self):
        payload = {
            "object": "whatsapp_business_account",
            "entry": [
                {
                    "changes": [
                        {
                            "value": {
                                "metadata": {
                                    "display_phone_number": "919999888877",
                                    "phone_number_id": "12345",
                                },
                                "messages": [
                                    {
                                        "id": "wamid-1",
                                        "from": "+91 98765 43210",
                                        "timestamp": "1713520000",
                                        "type": "text",
                                        "text": {"body": "Show Menu"},
                                    }
                                ],
                            }
                        }
                    ]
                }
            ],
        }

        parsed = parse_inbound_messages(payload)
        self.assertEqual(len(parsed), 1)
        self.assertEqual(parsed[0].from_phone, "919876543210")
        self.assertEqual(parsed[0].message_type, "text")
        self.assertEqual(parsed[0].text_body, "Show Menu")

    def test_state_manager_moves_unknown_customer_to_vendor_selection_after_pincode(self):
        inbound = CanonicalInboundMessage(
            role="customer",
            from_phone="919876543210",
            meta_message_id="wamid-2",
            message_type="text",
            text_body="560001",
            raw_payload={},
        )
        conversation = WhatsAppConversation(phone_number=inbound.from_phone, role="customer", customer_state="unknown")
        mapping = WhatsAppCustomerMapping(phone_number=inbound.from_phone, onboarding_completed=False, opt_in_status="unknown")

        apply_inbound_state_transition(conversation, inbound, mapping, None)

        self.assertEqual(conversation.customer_state, "awaiting_vendor_selection")
        self.assertEqual(mapping.current_pincode, "560001")

    def test_state_manager_moves_vendor_to_ready_state(self):
        inbound = CanonicalInboundMessage(
            role="vendor",
            from_phone="919876543210",
            meta_message_id="wamid-3",
            message_type="text",
            text_body="ready",
            raw_payload={},
        )
        conversation = WhatsAppConversation(phone_number=inbound.from_phone, role="vendor", vendor_state="idle")
        vendor_profile = WhatsAppVendorProfile(vendor_id="vendor-1", phone_number=inbound.from_phone, current_state="idle")

        apply_inbound_state_transition(conversation, inbound, None, vendor_profile)

        self.assertEqual(conversation.vendor_state, "ready_for_orders")

    def test_routing_engine_detects_customer_and_vendor_commands(self):
        self.assertEqual(detect_customer_intent("show menu"), "show_menu")
        self.assertEqual(detect_customer_intent("560001"), "numeric_input")
        self.assertEqual(detect_vendor_intent("ready"), "ready")
        self.assertEqual(detect_vendor_intent("pause today"), "pause")

    def test_status_webhooks_have_distinct_dedupe_keys(self):
        sent_payload = {
            "entry": [{"changes": [{"value": {"statuses": [{"id": "wamid-1", "status": "sent", "timestamp": "1713520000"}]}}]}]
        }
        delivered_payload = {
            "entry": [{"changes": [{"value": {"statuses": [{"id": "wamid-1", "status": "delivered", "timestamp": "1713520300"}]}}]}]
        }

        self.assertNotEqual(build_dedupe_key(sent_payload), build_dedupe_key(delivered_payload))

    def test_gateway_builds_interactive_payloads(self):
        button_payload = build_interactive_button_message_payload(
            to_phone="919876543210",
            text_body="Choose an action",
            interactive_payload={
                "buttons": [
                    {"id": "show_menu", "title": "Show Menu"},
                    {"id": "my_bill", "title": "My Bill"},
                ]
            },
        )
        list_payload = build_interactive_list_message_payload(
            to_phone="919876543210",
            text_body="Choose a kitchen",
            interactive_payload={
                "button_text": "Choose kitchen",
                "sections": [
                    {
                        "title": "Available kitchens",
                        "rows": [
                            {"id": "vendor_select:1", "title": "Kitchen 1", "description": "Reply option 1"}
                        ],
                    }
                ],
            },
        )

        self.assertEqual(button_payload["type"], "interactive")
        self.assertEqual(button_payload["interactive"]["type"], "button")
        self.assertEqual(list_payload["interactive"]["type"], "list")
        self.assertEqual(list_payload["interactive"]["action"]["button"], "Choose kitchen")


class WhatsAppProcessorAsyncTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.engine = create_async_engine(
            "sqlite+aiosqlite:///:memory:",
            poolclass=StaticPool,
        )
        self.session_factory = async_sessionmaker(self.engine, expire_on_commit=False)
        async with self.engine.begin() as conn:
            await conn.run_sync(
                lambda sync_conn: Base.metadata.create_all(
                    sync_conn,
                    tables=[
                        User.__table__,
                        Vendor.__table__,
                        MenuItem.__table__,
                        CustomerProfile.__table__,
                        Order.__table__,
                        OrderItem.__table__,
                        VendorAvailability.__table__,
                        Notification.__table__,
                        NotificationPreference.__table__,
                        PushSubscription.__table__,
                        WhatsAppWebhookEvent.__table__,
                        WhatsAppCustomerMapping.__table__,
                        WhatsAppVendorProfile.__table__,
                        WhatsAppConversation.__table__,
                        WhatsAppMessage.__table__,
                    ],
                )
            )

    async def asyncTearDown(self):
        await self.engine.dispose()

    async def test_status_webhook_updates_existing_outbound_message(self):
        async with self.session_factory() as session:
            conversation = WhatsAppConversation(phone_number="919876543210", role="customer", customer_state="ready")
            session.add(conversation)
            await session.flush()

            outbound = WhatsAppMessage(
                conversation_id=conversation.id,
                direction="outbound",
                status="sent",
                meta_message_id="wamid-out-1",
                message_type="text",
                text_body="hello",
            )
            session.add(outbound)
            await session.flush()

            event = WhatsAppWebhookEvent(
                meta_object="whatsapp_business_account",
                event_type="statuses",
                dedupe_key="meta:status:wamid-out-1:delivered:1713520400",
                meta_message_id="wamid-out-1",
                payload={
                    "object": "whatsapp_business_account",
                    "entry": [
                        {
                            "changes": [
                                {
                                    "value": {
                                        "metadata": {
                                            "display_phone_number": "919999888877",
                                            "phone_number_id": "12345",
                                        },
                                        "statuses": [
                                            {
                                                "id": "wamid-out-1",
                                                "recipient_id": "919876543210",
                                                "status": "delivered",
                                                "timestamp": "1713520400",
                                            }
                                        ],
                                    }
                                }
                            ]
                        }
                    ],
                },
                status="pending",
            )
            session.add(event)
            await session.commit()

            summary = await process_webhook_event(session, event=event)

            await session.refresh(outbound)
            await session.refresh(event)

            self.assertEqual(summary.processed, 1)
            self.assertEqual(outbound.status, "delivered")
            self.assertIsNotNone(outbound.delivered_at)
            self.assertEqual(event.status, "processed")

    async def test_customer_handler_accepts_interactive_vendor_selection(self):
        async with self.session_factory() as session:
            vendor = Vendor(
                id="vendor-1",
                user_id="user-vendor-1",
                business_name="AJ Kitchen",
                address="Addr",
                service_areas=["560001"],
                is_active=True,
            )
            session.add(vendor)
            await session.flush()

            conversation = WhatsAppConversation(
                phone_number="919876543210",
                role="customer",
                customer_state="awaiting_vendor_selection",
                context_payload={
                    "vendor_options": [
                        {"index": 1, "vendor_id": "vendor-1", "business_name": "AJ Kitchen"}
                    ]
                },
            )
            mapping = WhatsAppCustomerMapping(
                phone_number="919876543210",
                onboarding_completed=False,
                opt_in_status="unknown",
                current_pincode="560001",
            )
            session.add(conversation)
            session.add(mapping)
            await session.flush()

            inbound = CanonicalInboundMessage(
                role="customer",
                from_phone="919876543210",
                meta_message_id="wamid-interactive-select",
                message_type="interactive_list",
                interactive_id="vendor_select:1",
                interactive_title="AJ Kitchen",
                raw_payload={},
            )

            intents = await handle_customer_message(
                session,
                inbound=inbound,
                conversation=conversation,
                customer_mapping=mapping,
            )

            self.assertFalse(mapping.onboarding_completed)
            self.assertEqual(str(mapping.default_vendor_id), "vendor-1")
            self.assertEqual(conversation.customer_state, "awaiting_address")
            self.assertEqual(intents[0].message_type, "text")

    async def test_customer_handler_accepts_interactive_show_menu_button(self):
        async with self.session_factory() as session:
            vendor = Vendor(
                id="00000000-0000-0000-0000-000000000002",
                user_id="user-vendor-2",
                business_name="Meal Box",
                address="Addr",
                service_areas=["560001"],
                is_active=True,
            )
            session.add(vendor)
            await session.flush()

            menu_item = MenuItem(
                id="10000000-0000-0000-0000-000000000001",
                vendor_id="00000000-0000-0000-0000-000000000002",
                item_name="Veg Thali",
                price=120,
                is_available=True,
            )
            session.add(menu_item)

            conversation = WhatsAppConversation(
                phone_number="919876543210",
                role="customer",
                customer_state="ready",
                vendor_id="00000000-0000-0000-0000-000000000002",
            )
            mapping = WhatsAppCustomerMapping(
                phone_number="919876543210",
                onboarding_completed=True,
                opt_in_status="opted_in",
                current_pincode="560001",
                default_vendor_id="00000000-0000-0000-0000-000000000002",
            )
            session.add(conversation)
            session.add(mapping)
            await session.flush()

            inbound = CanonicalInboundMessage(
                role="customer",
                from_phone="919876543210",
                meta_message_id="wamid-show-menu",
                message_type="interactive_button",
                interactive_id="show_menu",
                interactive_title="Show Menu",
                raw_payload={},
            )

            intents = await handle_customer_message(
                session,
                inbound=inbound,
                conversation=conversation,
                customer_mapping=mapping,
            )

            self.assertEqual(conversation.customer_state, "browsing_menu")
            self.assertEqual(intents[0].message_type, "interactive_list")
            self.assertIn("Veg Thali", intents[0].text_body)

    async def test_customer_help_is_available_during_onboarding(self):
        async with self.session_factory() as session:
            conversation = WhatsAppConversation(
                phone_number="919876543210",
                role="customer",
                customer_state="awaiting_pincode",
            )
            mapping = WhatsAppCustomerMapping(
                phone_number="919876543210",
                onboarding_completed=False,
                opt_in_status="unknown",
            )
            session.add_all([conversation, mapping])
            await session.flush()

            inbound = CanonicalInboundMessage(
                role="customer",
                from_phone="919876543210",
                meta_message_id="wamid-help-onboarding",
                message_type="text",
                text_body="HELP",
                raw_payload={},
            )

            intents = await handle_customer_message(
                session,
                inbound=inbound,
                conversation=conversation,
                customer_mapping=mapping,
            )

            self.assertEqual(len(intents), 1)
            self.assertIn("Available Commands", intents[0].text_body)
            self.assertEqual(conversation.customer_state, "awaiting_pincode")

    async def test_customer_handler_moves_menu_selection_to_meal_choice(self):
        async with self.session_factory() as session:
            conversation = WhatsAppConversation(
                phone_number="919876543210",
                role="customer",
                customer_state="browsing_menu",
                vendor_id="00000000-0000-0000-0000-000000000002",
                context_payload={
                    "selected_vendor_id": "00000000-0000-0000-0000-000000000002",
                    "menu_options": [
                        {"index": 1, "menu_item_id": "10000000-0000-0000-0000-000000000001", "item_name": "Veg Thali", "price": "120.00"}
                    ],
                },
            )
            mapping = WhatsAppCustomerMapping(
                phone_number="919876543210",
                onboarding_completed=True,
                opt_in_status="opted_in",
                default_vendor_id="00000000-0000-0000-0000-000000000002",
            )
            session.add(conversation)
            session.add(mapping)
            await session.flush()

            inbound = CanonicalInboundMessage(
                role="customer",
                from_phone="919876543210",
                meta_message_id="wamid-menu-select",
                message_type="interactive_list",
                interactive_id="menu_select:1",
                interactive_title="Veg Thali",
                raw_payload={},
            )

            intents = await handle_customer_message(
                session,
                inbound=inbound,
                conversation=conversation,
                customer_mapping=mapping,
            )

            self.assertEqual(conversation.customer_state, "confirming_order")
            self.assertEqual(conversation.context_payload["selected_menu_item_id"], "10000000-0000-0000-0000-000000000001")
            self.assertEqual(intents[0].message_type, "interactive_button")

    async def test_customer_handler_places_order_after_meal_choice(self):
        async with self.session_factory() as session:
            customer = User(
                id="20000000-0000-0000-0000-000000000001",
                email="customer@example.com",
                name="Customer One",
                role="customer",
            )
            vendor = Vendor(
                id="00000000-0000-0000-0000-000000000003",
                user_id="user-vendor-3",
                business_name="Dinner Hub",
                address="Addr",
                service_areas=["560001"],
                is_active=True,
                lunch_cutoff_time="12:00",
                dinner_cutoff_time="23:59",
            )
            profile = CustomerProfile(
                id="30000000-0000-0000-0000-000000000001",
                user_id="20000000-0000-0000-0000-000000000001",
                current_address="123 Test Street",
                default_vendor_id="00000000-0000-0000-0000-000000000003",
            )
            menu_item = MenuItem(
                id="10000000-0000-0000-0000-000000000003",
                vendor_id="00000000-0000-0000-0000-000000000003",
                item_name="Paneer Meal",
                price=150,
                is_available=True,
            )
            session.add_all([customer, vendor, profile, menu_item])
            await session.flush()

            conversation = WhatsAppConversation(
                phone_number="919876543210",
                role="customer",
                customer_state="confirming_order",
                vendor_id="00000000-0000-0000-0000-000000000003",
                context_payload={
                    "selected_vendor_id": "00000000-0000-0000-0000-000000000003",
                    "selected_menu_item_id": "10000000-0000-0000-0000-000000000003",
                    "selected_item_name": "Paneer Meal",
                    "selected_item_price": "150.00",
                },
            )
            mapping = WhatsAppCustomerMapping(
                phone_number="919876543210",
                user_id="20000000-0000-0000-0000-000000000001",
                customer_profile_id="30000000-0000-0000-0000-000000000001",
                onboarding_completed=True,
                opt_in_status="opted_in",
                current_pincode="560001",
                default_vendor_id="00000000-0000-0000-0000-000000000003",
            )
            session.add(conversation)
            session.add(mapping)
            await session.flush()

            inbound = CanonicalInboundMessage(
                role="customer",
                from_phone="919876543210",
                meta_message_id="wamid-meal-choice",
                message_type="interactive_button",
                interactive_id="meal_choice:dinner",
                interactive_title="Dinner",
                raw_payload={},
            )

            intents = await handle_customer_message(
                session,
                inbound=inbound,
                conversation=conversation,
                customer_mapping=mapping,
            )

            orders = (await session.execute(select(Order))).scalars().all()
            self.assertEqual(len(orders), 1)
            self.assertEqual(orders[0].meal_type, "dinner")
            self.assertEqual(orders[0].status, "pending")
            self.assertEqual(conversation.customer_state, "ready")
            self.assertIsNotNone(conversation.active_order_id)
            self.assertIn("Order placed successfully", intents[0].text_body)

    async def test_processor_preserves_state_for_interactive_customer_replies(self):
        async with self.session_factory() as session:
            vendor = Vendor(
                id="00000000-0000-0000-0000-000000000008",
                user_id="user-vendor-8",
                business_name="Menu Kitchen",
                address="Addr",
                service_areas=["560001"],
                is_active=True,
            )
            menu_item = MenuItem(
                id="10000000-0000-0000-0000-000000000008",
                vendor_id="00000000-0000-0000-0000-000000000008",
                item_name="Dal Rice",
                price=90,
                is_available=True,
            )
            conversation = WhatsAppConversation(
                phone_number="919876543210",
                role="customer",
                customer_state="browsing_menu",
                vendor_id="00000000-0000-0000-0000-000000000008",
                context_payload={
                    "selected_vendor_id": "00000000-0000-0000-0000-000000000008",
                    "menu_options": [
                        {"index": 1, "menu_item_id": "10000000-0000-0000-0000-000000000008", "item_name": "Dal Rice", "price": "90.00"}
                    ],
                },
            )
            mapping = WhatsAppCustomerMapping(
                phone_number="919876543210",
                onboarding_completed=True,
                opt_in_status="opted_in",
                default_vendor_id="00000000-0000-0000-0000-000000000008",
            )
            session.add_all([vendor, menu_item, conversation, mapping])
            await session.flush()

            event = WhatsAppWebhookEvent(
                meta_object="whatsapp_business_account",
                event_type="messages",
                dedupe_key="meta:message:wamid-real-menu-select",
                meta_message_id="wamid-real-menu-select",
                payload={
                    "object": "whatsapp_business_account",
                    "entry": [
                        {
                            "changes": [
                                {
                                    "value": {
                                        "metadata": {
                                            "display_phone_number": "919999888877",
                                            "phone_number_id": "12345",
                                        },
                                        "messages": [
                                            {
                                                "id": "wamid-real-menu-select",
                                                "from": "919876543210",
                                                "timestamp": "1713520000",
                                                "type": "interactive",
                                                "interactive": {
                                                    "type": "list_reply",
                                                    "list_reply": {
                                                        "id": "menu_select:1",
                                                        "title": "Dal Rice",
                                                    },
                                                },
                                            }
                                        ],
                                    }
                                }
                            ]
                        }
                    ],
                },
                status="pending",
            )
            session.add(event)
            await session.commit()

            with patch("src.modules.whatsapp.services.dispatcher.send_meta_payload", new=self._fake_send_meta_payload):
                summary = await process_webhook_event(session, event=event)

            await session.refresh(conversation)

            self.assertEqual(summary.processed, 1)
            self.assertEqual(conversation.customer_state, "confirming_order")
            self.assertEqual(conversation.context_payload["selected_menu_item_id"], "10000000-0000-0000-0000-000000000008")

    async def test_failed_events_are_retryable(self):
        async with self.session_factory() as session:
            payload = {
                "object": "whatsapp_business_account",
                "entry": [],
            }
            event = WhatsAppWebhookEvent(
                meta_object="whatsapp_business_account",
                event_type="messages",
                dedupe_key=build_dedupe_key(payload),
                meta_message_id="wamid-retry-1",
                payload=payload,
                status="failed",
            )
            session.add(event)
            await session.commit()

            retried_event, duplicate = await persist_webhook_event(
                session,
                payload=event.payload,
                headers={},
                signature_valid=True,
            )

            self.assertFalse(duplicate)
            self.assertEqual(str(retried_event.id), str(event.id))

    async def _fake_send_meta_payload(self, payload):
        return {"messages": [{"id": f"mock-{payload['type']}"}]}

    async def test_vendor_status_returns_action_buttons_for_pending_order(self):
        async with self.session_factory() as session:
            vendor = Vendor(
                id="00000000-0000-0000-0000-000000000004",
                user_id="40000000-0000-0000-0000-000000000001",
                business_name="Ops Kitchen",
                address="Addr",
                service_areas=["560001"],
                is_active=True,
            )
            customer = User(
                id="50000000-0000-0000-0000-000000000001",
                email="ops.customer@example.com",
                name="Ops Customer",
                role="customer",
            )
            session.add_all([vendor, customer])
            await session.flush()

            vendor_profile = WhatsAppVendorProfile(
                vendor_id="00000000-0000-0000-0000-000000000004",
                phone_number="919999000001",
                current_state="ready_for_orders",
            )
            conversation = WhatsAppConversation(
                phone_number="919999000001",
                role="vendor",
                vendor_state="ready_for_orders",
                vendor_id="00000000-0000-0000-0000-000000000004",
            )
            order = Order(
                id="60000000-0000-0000-0000-000000000001",
                customer_id="50000000-0000-0000-0000-000000000001",
                vendor_id="00000000-0000-0000-0000-000000000004",
                status="pending",
                total_amount=150,
                meal_type="lunch",
            )
            session.add_all([vendor_profile, conversation, order])
            await session.flush()

            inbound = CanonicalInboundMessage(
                role="vendor",
                from_phone="919999000001",
                meta_message_id="wamid-vendor-status",
                message_type="text",
                text_body="STATUS",
                raw_payload={},
            )

            intents = await handle_vendor_message(
                session,
                inbound=inbound,
                conversation=conversation,
                vendor_profile=vendor_profile,
            )

            self.assertEqual(intents[0].message_type, "text")
            self.assertIn("Pending: 1", intents[0].text_body)
            self.assertEqual(intents[1].message_type, "interactive_button")
            self.assertIn("vendor_order:accepted:60000000-0000-0000-0000-000000000001", intents[1].interactive_payload["buttons"][0]["id"])

    async def test_vendor_interactive_action_updates_order_status(self):
        async with self.session_factory() as session:
            vendor = Vendor(
                id="00000000-0000-0000-0000-000000000005",
                user_id="40000000-0000-0000-0000-000000000002",
                business_name="Ops Kitchen 2",
                address="Addr",
                service_areas=["560001"],
                is_active=True,
            )
            customer = User(
                id="50000000-0000-0000-0000-000000000002",
                email="ops2.customer@example.com",
                name="Ops Customer 2",
                role="customer",
            )
            session.add_all([vendor, customer])
            await session.flush()

            vendor_profile = WhatsAppVendorProfile(
                vendor_id="00000000-0000-0000-0000-000000000005",
                phone_number="919999000002",
                current_state="ready_for_orders",
            )
            conversation = WhatsAppConversation(
                phone_number="919999000002",
                role="vendor",
                vendor_state="ready_for_orders",
                vendor_id="00000000-0000-0000-0000-000000000005",
            )
            order = Order(
                id="60000000-0000-0000-0000-000000000002",
                customer_id="50000000-0000-0000-0000-000000000002",
                vendor_id="00000000-0000-0000-0000-000000000005",
                status="pending",
                total_amount=180,
                meal_type="dinner",
            )
            session.add_all([vendor_profile, conversation, order])
            await session.flush()

            inbound = CanonicalInboundMessage(
                role="vendor",
                from_phone="919999000002",
                meta_message_id="wamid-vendor-action",
                message_type="interactive_button",
                interactive_id="vendor_order:accepted:60000000-0000-0000-0000-000000000002",
                interactive_title="Accept",
                raw_payload={},
            )

            intents = await handle_vendor_message(
                session,
                inbound=inbound,
                conversation=conversation,
                vendor_profile=vendor_profile,
            )

            await session.refresh(order)
            self.assertEqual(order.status, "accepted")
            self.assertIn("updated to accepted", intents[0].text_body)

    async def test_vendor_reject_prompt_remaps_to_cancel(self):
        """Legacy 'rejected' interactive action should be remapped to 'cancelled_by_vendor'."""
        async with self.session_factory() as session:
            vendor = Vendor(
                id="00000000-0000-0000-0000-000000000006",
                user_id="40000000-0000-0000-0000-000000000003",
                business_name="Ops Kitchen 3",
                address="Addr",
                service_areas=["560001"],
                is_active=True,
            )
            customer = User(
                id="50000000-0000-0000-0000-000000000003",
                email="ops3.customer@example.com",
                name="Ops Customer 3",
                role="customer",
            )
            session.add_all([vendor, customer])
            await session.flush()

            vendor_profile = WhatsAppVendorProfile(
                vendor_id="00000000-0000-0000-0000-000000000006",
                phone_number="919999000003",
                current_state="ready_for_orders",
            )
            conversation = WhatsAppConversation(
                phone_number="919999000003",
                role="vendor",
                vendor_state="ready_for_orders",
                vendor_id="00000000-0000-0000-0000-000000000006",
            )
            order = Order(
                id="60000000-0000-0000-0000-000000000003",
                customer_id="50000000-0000-0000-0000-000000000003",
                vendor_id="00000000-0000-0000-0000-000000000006",
                status="pending",
                total_amount=210,
                meal_type="lunch",
            )
            session.add_all([vendor_profile, conversation, order])
            await session.flush()

            inbound = CanonicalInboundMessage(
                role="vendor",
                from_phone="919999000003",
                meta_message_id="wamid-vendor-reject-prompt",
                message_type="interactive_button",
                interactive_id="vendor_order_prompt:rejected:60000000-0000-0000-0000-000000000003",
                interactive_title="Reject",
                raw_payload={},
            )

            intents = await handle_vendor_message(
                session,
                inbound=inbound,
                conversation=conversation,
                vendor_profile=vendor_profile,
            )

            # Rejected should be remapped to cancelled_by_vendor
            self.assertEqual(conversation.pending_action, "cancelled_by_vendor:60000000-0000-0000-0000-000000000003")
            self.assertIn("cancellation reason", intents[0].text_body.lower())

    async def test_vendor_cancel_prompt_sets_pending_action(self):
        async with self.session_factory() as session:
            vendor = Vendor(
                id="00000000-0000-0000-0000-000000000009",
                user_id="40000000-0000-0000-0000-000000000009",
                business_name="Ops Kitchen 9",
                address="Addr",
                service_areas=["560001"],
                is_active=True,
            )
            customer = User(
                id="50000000-0000-0000-0000-000000000009",
                email="ops9.customer@example.com",
                name="Ops Customer 9",
                role="customer",
            )
            session.add_all([vendor, customer])
            await session.flush()

            vendor_profile = WhatsAppVendorProfile(
                vendor_id="00000000-0000-0000-0000-000000000009",
                phone_number="919999000009",
                current_state="ready_for_orders",
            )
            conversation = WhatsAppConversation(
                phone_number="919999000009",
                role="vendor",
                vendor_state="ready_for_orders",
                vendor_id="00000000-0000-0000-0000-000000000009",
            )
            order = Order(
                id="60000000-0000-0000-0000-000000000009",
                customer_id="50000000-0000-0000-0000-000000000009",
                vendor_id="00000000-0000-0000-0000-000000000009",
                status="accepted",
                total_amount=210,
                meal_type="lunch",
            )
            session.add_all([vendor_profile, conversation, order])
            await session.flush()

            inbound = CanonicalInboundMessage(
                role="vendor",
                from_phone="919999000009",
                meta_message_id="wamid-vendor-cancel-prompt",
                message_type="interactive_button",
                interactive_id="vendor_order_prompt:cancelled_by_vendor:60000000-0000-0000-0000-000000000009",
                interactive_title="Cancel",
                raw_payload={},
            )

            intents = await handle_vendor_message(
                session,
                inbound=inbound,
                conversation=conversation,
                vendor_profile=vendor_profile,
            )

            self.assertEqual(conversation.pending_action, "cancelled_by_vendor:60000000-0000-0000-0000-000000000009")
            self.assertIn("cancellation reason", intents[0].text_body.lower())

    async def test_vendor_reason_text_completes_rejection_as_cancel(self):
        """Legacy 'rejected' pending_action should be remapped and result in cancelled_by_vendor status."""
        async with self.session_factory() as session:
            vendor = Vendor(
                id="00000000-0000-0000-0000-000000000007",
                user_id="40000000-0000-0000-0000-000000000004",
                business_name="Ops Kitchen 4",
                address="Addr",
                service_areas=["560001"],
                is_active=True,
            )
            customer = User(
                id="50000000-0000-0000-0000-000000000004",
                email="ops4.customer@example.com",
                name="Ops Customer 4",
                role="customer",
            )
            session.add_all([vendor, customer])
            await session.flush()

            vendor_profile = WhatsAppVendorProfile(
                vendor_id="00000000-0000-0000-0000-000000000007",
                phone_number="919999000004",
                current_state="ready_for_orders",
            )
            conversation = WhatsAppConversation(
                phone_number="919999000004",
                role="vendor",
                vendor_state="ready_for_orders",
                vendor_id="00000000-0000-0000-0000-000000000007",
                pending_action="rejected:60000000-0000-0000-0000-000000000004",
            )
            order = Order(
                id="60000000-0000-0000-0000-000000000004",
                customer_id="50000000-0000-0000-0000-000000000004",
                vendor_id="00000000-0000-0000-0000-000000000007",
                status="pending",
                total_amount=240,
                meal_type="dinner",
            )
            session.add_all([vendor_profile, conversation, order])
            await session.flush()

            inbound = CanonicalInboundMessage(
                role="vendor",
                from_phone="919999000004",
                meta_message_id="wamid-vendor-reject-reason",
                message_type="text",
                text_body="Kitchen closed today",
                raw_payload={},
            )

            intents = await handle_vendor_message(
                session,
                inbound=inbound,
                conversation=conversation,
                vendor_profile=vendor_profile,
            )

            await session.refresh(order)
            # Rejected is remapped to cancelled_by_vendor
            self.assertEqual(order.status, "cancelled_by_vendor")
            self.assertEqual(order.cancellation_reason, "Kitchen closed today")
            self.assertIsNone(conversation.pending_action)
            self.assertIn("Reason saved", intents[0].text_body)

    async def test_vendor_reason_text_completes_cancellation(self):
        async with self.session_factory() as session:
            vendor = Vendor(
                id="00000000-0000-0000-0000-000000000010",
                user_id="40000000-0000-0000-0000-000000000010",
                business_name="Ops Kitchen 10",
                address="Addr",
                service_areas=["560001"],
                is_active=True,
            )
            customer = User(
                id="50000000-0000-0000-0000-000000000010",
                email="ops10.customer@example.com",
                name="Ops Customer 10",
                role="customer",
            )
            session.add_all([vendor, customer])
            await session.flush()

            vendor_profile = WhatsAppVendorProfile(
                vendor_id="00000000-0000-0000-0000-000000000010",
                phone_number="919999000010",
                current_state="ready_for_orders",
            )
            conversation = WhatsAppConversation(
                phone_number="919999000010",
                role="vendor",
                vendor_state="ready_for_orders",
                vendor_id="00000000-0000-0000-0000-000000000010",
                pending_action="cancelled_by_vendor:60000000-0000-0000-0000-000000000010",
            )
            order = Order(
                id="60000000-0000-0000-0000-000000000010",
                customer_id="50000000-0000-0000-0000-000000000010",
                vendor_id="00000000-0000-0000-0000-000000000010",
                status="accepted",
                total_amount=260,
                meal_type="dinner",
            )
            session.add_all([vendor_profile, conversation, order])
            await session.flush()

            inbound = CanonicalInboundMessage(
                role="vendor",
                from_phone="919999000010",
                meta_message_id="wamid-vendor-cancel-reason",
                message_type="text",
                text_body="Kitchen closed early",
                raw_payload={},
            )

            intents = await handle_vendor_message(
                session,
                inbound=inbound,
                conversation=conversation,
                vendor_profile=vendor_profile,
            )

            await session.refresh(order)
            self.assertEqual(order.status, "cancelled_by_vendor")
            self.assertEqual(order.cancellation_reason, "Kitchen closed early")
            self.assertIsNone(conversation.pending_action)
            self.assertIn("Reason saved", intents[0].text_body)


if __name__ == "__main__":
    unittest.main()
