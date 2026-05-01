import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool


BACKEND_ROOT = Path(__file__).resolve().parents[2]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///:memory:")
os.environ.setdefault("ENABLE_NOTIFICATION_SCHEDULER", "false")
os.environ.setdefault("ENVIRONMENT", "development")

from src.core.database import Base, get_db
from src.core.server import app
from src.modules.whatsapp.models import (
    WhatsAppConversation,
    WhatsAppCustomerMapping,
    WhatsAppMessage,
    WhatsAppVendorProfile,
    WhatsAppWebhookEvent,
)


class WhatsAppRouterTests(unittest.IsolatedAsyncioTestCase):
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
                        WhatsAppWebhookEvent.__table__,
                        WhatsAppCustomerMapping.__table__,
                        WhatsAppVendorProfile.__table__,
                        WhatsAppConversation.__table__,
                        WhatsAppMessage.__table__,
                    ],
                )
            )

        async def override_get_db():
            async with self.session_factory() as session:
                yield session

        app.dependency_overrides[get_db] = override_get_db

    async def asyncTearDown(self):
        app.dependency_overrides.clear()
        await self.engine.dispose()

    async def test_webhook_verify_returns_challenge(self):
        with patch("src.modules.whatsapp.router.META_VERIFY_TOKEN", "verify-me"), TestClient(app) as client:
            response = client.get(
                "/api/v1/whatsapp/webhook",
                params={
                    "hub.mode": "subscribe",
                    "hub.verify_token": "verify-me",
                    "hub.challenge": "abc123",
                },
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.text, "abc123")

    async def test_webhook_accepts_duplicate_after_processed(self):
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
                                        "id": "wamid-router-1",
                                        "from": "919876543210",
                                        "timestamp": "1713520000",
                                        "type": "text",
                                        "text": {"body": "Hello"},
                                    }
                                ],
                            }
                        }
                    ]
                }
            ],
        }

        async def fake_send_text_message(*, to_phone: str, text_body: str):
            return {"messages": [{"id": "wamid-outbound-1"}]}

        with patch("src.modules.whatsapp.router.verify_meta_signature", return_value=None), patch(
            "src.modules.whatsapp.services.dispatcher.send_meta_text_message",
            new=fake_send_text_message,
        ), TestClient(app) as client:
            first = client.post("/api/v1/whatsapp/webhook", json=payload)
            second = client.post("/api/v1/whatsapp/webhook", json=payload)

        self.assertEqual(first.status_code, 200)
        self.assertFalse(first.json()["duplicate"])
        self.assertEqual(first.json()["processed_messages"], 1)

        self.assertEqual(second.status_code, 200)
        self.assertTrue(second.json()["duplicate"])
        self.assertEqual(second.json()["processed_messages"], 0)

    async def test_failed_webhook_is_marked_failed_and_retries(self):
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
                                        "id": "wamid-router-failed",
                                        "from": "919876543210",
                                        "timestamp": "1713520000",
                                        "type": "text",
                                        "text": {"body": "Hello"},
                                    }
                                ],
                            }
                        }
                    ]
                }
            ],
        }

        with patch("src.modules.whatsapp.router.verify_meta_signature", return_value=None), patch(
            "src.modules.whatsapp.router.process_webhook_event",
            side_effect=RuntimeError("processor exploded"),
        ), TestClient(app, raise_server_exceptions=False) as client:
            first = client.post("/api/v1/whatsapp/webhook", json=payload)
            second = client.post("/api/v1/whatsapp/webhook", json=payload)

        self.assertEqual(first.status_code, 500)
        self.assertEqual(second.status_code, 500)

        async with self.session_factory() as session:
            events = (
                await session.execute(
                    select(WhatsAppWebhookEvent).where(
                        WhatsAppWebhookEvent.meta_message_id == "wamid-router-failed"
                    )
                )
            ).scalars().all()

        self.assertEqual(len(events), 1)
        self.assertEqual(events[0].status, "failed")
        self.assertIn("processor exploded", events[0].error_message or "")

    async def test_invalid_signature_is_rejected(self):
        payload = {"object": "whatsapp_business_account", "entry": []}

        with patch("src.modules.whatsapp.router.verify_meta_signature", return_value=False), TestClient(app) as client:
            response = client.post("/api/v1/whatsapp/webhook", json=payload)

        self.assertEqual(response.status_code, 401)


if __name__ == "__main__":
    unittest.main()
