# WhatsApp Verification Checklist

Use this checklist after the Meta and database environment variables are ready.

## 1. Config Readiness

- Confirm `META_VERIFY_TOKEN` is set.
- Confirm `META_APP_SECRET` is set.
- Confirm `META_PHONE_NUMBER_ID` is set.
- Confirm `META_ACCESS_TOKEN` is set.
- Confirm `META_API_VERSION` is set or left at the default.
- Confirm `WHATSAPP_TEST_SEND_SECRET` is set if `/whatsapp/test-send` should be enabled.
- Confirm `DATABASE_URL` points to the real database.

## 2. Database Readiness

- Apply [migration_v6_whatsapp_foundation.sql](D:\Projects\TheLSC_Final\backend\db\migrations\raw\migration_v6_whatsapp_foundation.sql).
- Verify these tables exist:
  - `wa_webhook_events`
  - `wa_customer_mapping`
  - `wa_vendor_profiles`
  - `wa_conversations`
  - `wa_messages`
- Verify the order status enum/constraint includes:
  - `pending`
  - `accepted`
  - `preparing`
  - `dispatched`
  - `delivered`
  - `rejected`
  - `failed_delivery`

## 3. Local Code Verification

- Run the foundation suite:

```powershell
python backend\tests\integration\test_whatsapp_foundation.py
```

- Run the route suite with local deps:

```powershell
backend\scripts\administrative\run_whatsapp_checks.ps1
```

## 4. App-Level Health Checks

- Start the backend.
- Verify:
  - `GET /health`
  - `GET /api/v1/whatsapp/health`
  - `GET /api/v1/whatsapp/webhook` with Meta verification parameters

Expected outcomes:
- `/api/v1/whatsapp/health` should report config presence correctly.
- webhook verify should return the raw challenge string.

## 5. Outbound Messaging Check

- Use [test_whatsapp_outbound.py](D:\Projects\TheLSC_Final\backend\scripts\administrative\test_whatsapp_outbound.py):

```powershell
python backend\scripts\administrative\test_whatsapp_outbound.py 9198XXXXXXXX "Hello from TheLSC"
```

- Confirm Meta returns a message id.
- Confirm a corresponding outbound entry is created in `wa_messages` when sent through the webhook-driven app flow.

## 6. Inbound Webhook Check

- Point Meta webhook config to:
  - `/api/v1/whatsapp/webhook`
- Send:
  - a plain text message
  - an interactive reply
  - a delivery/read status callback

Verify:
- raw payload stored in `wa_webhook_events`
- normalized records stored in `wa_messages`
- customer/vendor conversation state updated in `wa_conversations`
- duplicates are ignored after successful processing
- failed events are marked `failed` and can be retried

## 7. Business Flow Check

- Customer flow:
  - send pincode
  - select vendor
  - show menu
  - select menu item
  - choose lunch/dinner
  - confirm order gets created

- Vendor flow:
  - send `READY`
  - send `STATUS`
  - tap accept
  - tap preparing
  - tap dispatch
  - tap delivered
  - test reject and failed-delivery reason capture

## 8. Production Sign-Off

- Vendor phone numbers are populated into `wa_vendor_profiles`.
- Meta webhook secret validation is active.
- Real DB migration is applied.
- One real inbound and one real outbound message have been tested successfully.
- Logs show no repeated webhook failures.
- Order status notifications still behave correctly for customer and vendor flows.
