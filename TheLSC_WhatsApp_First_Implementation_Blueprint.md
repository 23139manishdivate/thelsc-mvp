# TheLSC WhatsApp-First Implementation Blueprint

## Purpose

This document is the implementation blueprint for transforming the existing TheLSC platform into a WhatsApp-first operating system for local tiffin and kitchen vendors.

It is intentionally built on top of the current TheLSC stack and operating model already documented in:

- `TheLSC_COMPLETE_DOCUMENTATION.md`
- `WHATSAPP_MASTER_STRATEGY.md`
- `operational_flows_explained.md`

This is the single source of truth for product, backend, data, messaging, and rollout decisions for the WhatsApp-first redesign.

---

## 0. Core Design Decisions

### What stays

- FastAPI remains the system of record and automation brain.
- PostgreSQL remains the primary data store and single source of truth.
- Redis remains the short-latency state, event, cache, and queue substrate.
- Next.js remains in place for vendor onboarding, advanced menu management, analytics, admin tools, and fallback flows.
- Azure App Service and Vercel remain the primary deployment footprint.

### What changes

- WhatsApp becomes the default interaction surface for customers and vendors.
- The customer-facing web app is demoted from primary ordering surface to onboarding helper, deep-link launcher, payment fallback, and account/history surface.
- The vendor dashboard is demoted from daily operations tool to setup, exception handling, analytics, and advanced controls.
- The backend moves from request-response app logic to an event-driven automation layer with durable message processing.

### Non-negotiable principles

1. The database is the source of truth. Website and WhatsApp are only interfaces.
2. Vendor should not need to type menus in chat every day.
3. Customer should not need to install a full app to order.
4. WhatsApp cost must be managed through customer-initiated and vendor-initiated daily windows.
5. New infrastructure should be added only where reliability or scale requires it.

---

## 1. Problem Reframing

### Current system limitations

The current TheLSC platform is already technically strong:

- FastAPI backend with domain modules
- PostgreSQL for transactional data
- Redis for real-time notifications and caching
- Next.js PWA and dashboards
- Vendor dashboards, customer discovery, ordering, billing, analytics

The problem is not that the current system is badly built. The problem is that the current interaction model asks both sides to change behavior.

### Why scalability is breaking

#### Vendor-side friction

- Vendors already operate on WhatsApp and phone calls.
- Non-technical vendors do not want a new daily-use dashboard for accepting, dispatching, and managing orders.
- If daily work happens outside TheLSC, your system loses order fidelity, billing accuracy, and operational data.

#### Customer-side friction

- Customers do not want another food app for a narrow use case like daily tiffin.
- App installs introduce CAC, churn, and re-engagement overhead.
- Ordering eventually falls back to direct WhatsApp with the vendor because that is the lowest-friction path.

#### Operational leakage

- Real orders are already happening manually on WhatsApp outside the platform.
- That creates duplicate systems: formal data in TheLSC and actual operations in chat.
- The result is broken analytics, missed orders, billing confusion, manual reconciliation, and poor vendor trust.

#### Platform scaling issue

- The current web-first model scales technically, but not behaviorally.
- A system that requires repeated behavior change from 1000 vendors will fail before backend capacity becomes the bottleneck.

### Why WhatsApp-first solves it

WhatsApp-first works because it does not ask users to change their core habit:

- Customers already message to ask for menu and place orders.
- Vendors already receive and process orders on WhatsApp.
- TheLSC inserts itself as the structured automation layer between both parties.

The right reframing is:

- WhatsApp is not a notification add-on.
- WhatsApp is the operating surface.
- TheLSC is the orchestration, state, billing, and analytics engine behind it.

---

## 2. Final System Vision

### Final model

```text
Customer WhatsApp <-> Meta Cloud API <-> TheLSC FastAPI Backend <-> PostgreSQL/Redis <-> Vendor WhatsApp
                                                  |
                                                  +-> Vendor Web Dashboard
                                                  +-> Admin Dashboard
                                                  +-> Payment Gateway
```

### Product roles

| Layer | Role |
|---|---|
| WhatsApp | Primary interface for ordering, status, billing, and vendor actions |
| FastAPI backend | Brain: routing, order state, billing, payments, analytics, automation |
| PostgreSQL | Source of truth for vendors, menus, orders, bills, mappings, conversations |
| Redis | Queueing, idempotency cache, rate limiting, short-lived state, event fanout |
| Web dashboard | Secondary tool for onboarding, complex editing, analytics, support, exception handling |
| Existing PWA/web | Optional launcher for push-to-WhatsApp, billing history, fallback, growth loops |

### Vision aligned to your strategy docs

- WhatsApp is the daily transaction layer.
- Dashboard is for setup, reports, and advanced actions.
- Mobile app remains optional and should only be promoted later, when analytics and power features create pull.

### Recommended channel topology

For scale, use a shared TheLSC business number per city or operating cluster, not one number per vendor.

Why:

- Central routing already exists conceptually through `default_vendor_id`.
- One shared customer bot preserves a unified acquisition funnel.
- Each vendor still experiences a "one chat" model with TheLSC.
- Provisioning and compliance are much easier than maintaining hundreds of separate WABA numbers.

For pilot launch:

- Start with one TheLSC operations number for both customers and vendors.
- Shard by city or load only when message throughput, reputation, or support segmentation requires it.

---

## 3. Complete End-to-End Flows

### 3.1 Customer Flow

#### A. First-time onboarding

1. Customer starts via WhatsApp link, QR, referral, vendor status, website CTA, or click-to-WhatsApp ad.
2. Bot receives first inbound message and creates a lightweight conversation row.
3. Bot asks for pincode.
4. Backend queries active vendors by `service_pincodes`, availability, and cutoff constraints.
5. Bot returns vendor choices as an interactive list.
6. Customer selects a vendor.
7. Backend creates or updates `wa_customer_mapping` with:
   - phone number
   - mapped customer/user profile if available
   - `default_vendor_id`
   - onboarding timestamp
   - opt-in status
8. Bot confirms default vendor and offers:
   - `Show Menu`
   - `My Bill`
   - `Change Vendor`

#### B. Daily ordering flow

1. Existing PWA/web push sends a morning prompt with deep link to WhatsApp and prefilled `show menu`.
2. Customer sends the message; this opens or refreshes the 24-hour service window.
3. Bot resolves customer -> default vendor.
4. Backend composes today's effective menu from:
   - base website menu
   - availability calendar
   - optional daily overrides or specials
5. Bot returns menu via interactive list or buttons.
6. Customer selects item.
7. Bot confirms quantity, meal slot, and total.
8. Backend creates order with idempotency keyed by message id and customer conversation state.
9. Customer immediately gets `order placed` acknowledgement.
10. Vendor gets either:
   - individual order notification, or
   - batched order message during rush windows.
11. Vendor accepts, rejects, prepares, dispatches, or marks delivered directly in chat.
12. Backend updates order state and notifies customer.

#### C. Payment flow

Recommended release model:

- Daily orders accumulate into vendor-customer ledger.
- Weekly summary becomes the default collection rhythm.
- Customer can also pay any time via `My Bill` or switch flow.

Flow:

1. Billing engine computes unpaid balance by vendor-customer pair.
2. Bot sends balance summary.
3. If inside 24-hour window, use service or free utility message.
4. If outside the window, use pre-approved utility template.
5. Payment link is generated through Razorpay.
6. Customer pays via UPI link or Razorpay payment link.
7. Razorpay webhook confirms payment.
8. Backend updates ledger, invoice, and outstanding balance.
9. Bot sends payment confirmation.

#### D. Vendor switching flow

1. Customer sends `change vendor`.
2. Backend checks unpaid dues with current vendor.
3. If outstanding > 0:
   - block switch
   - send pay-now link
4. Once dues clear, backend fetches alternate vendors for the same pincode.
5. Customer selects new vendor.
6. Backend updates `wa_customer_mapping.default_vendor_id`.
7. New billing cycle starts from switch date.
8. Old vendor is notified that the customer has exited and final bill is settled.

### 3.2 Vendor Flow

#### A. Onboarding via website

Vendor continues to use the current web dashboard for:

- kitchen profile
- address and pincode service zones
- cutoff times
- base menu items
- prices
- availability calendar
- analytics and customer list

Additional onboarding steps:

1. Vendor registers on website.
2. Vendor verifies phone number.
3. Admin or automated flow marks vendor WhatsApp number as approved operations number.
4. Backend creates `wa_vendor_profile` or equivalent vendor messaging metadata.
5. System sends welcome message to vendor WhatsApp:
   - `help`
   - `status`
   - `update menu`
   - `dispatch all`
   - `pause orders`
6. Vendor replies once to establish first messaging window and confirm bot usability.

#### B. Daily operations via WhatsApp

Vendor should be able to do daily work from one TheLSC chat:

- receive new orders
- accept or reject
- mark preparing
- dispatch all or selected
- mark delivered
- view live queue with `status`
- receive end-of-day summary

#### C. Menu management: website + WhatsApp hybrid

Recommended split:

- Website is the canonical base menu editor.
- WhatsApp is only for quick daily overrides and specials.

Operational rule:

- Never force the vendor to recreate the entire menu in chat.
- WhatsApp updates should create temporary overrides, not replace structured menu management.

Recommended override capabilities in chat:

- `update menu`
- `add special`
- `disable item`
- `pause today`
- `resume today`

#### D. Order handling: one chat model

The vendor has exactly one transactional chat with TheLSC.

Message patterns:

- Low volume: one message per order
- Rush hour: batch 3-5 orders in one message
- Queue control:
  - `Accept All`
  - `View Each`
  - `Reject All`
- Snapshot command:
  - `status`

This preserves simplicity while reducing clutter and missed orders.

---

## 4. Updated System Architecture

### Architectural intent

Extend the current FastAPI architecture by adding a WhatsApp integration boundary and an internal event pipeline.

### Logical architecture

```mermaid
flowchart LR
    C[Customer WhatsApp] --> META[Meta Cloud API]
    V[Vendor WhatsApp] --> META
    META --> WH[FastAPI WhatsApp Webhook]
    WH --> PARSER[Message Parser Engine]
    PARSER --> FSM[Conversation State Manager]
    FSM --> ROUTER[Vendor Routing Engine]
    ROUTER --> ORDER[Order Automation Engine]
    ORDER --> DB[(PostgreSQL)]
    ORDER --> REDIS[(Redis)]
    REDIS --> NOTIFY[Notification Dispatcher]
    NOTIFY --> META
    DB --> DASH[Vendor/Admin Web Dashboard]
    ORDER --> BILL[Billing and Payment Engine]
    BILL --> PAY[Razorpay]
    PAY --> WH
```

### Data flow

1. Meta sends inbound webhook to FastAPI.
2. Webhook service verifies signature and normalizes payload.
3. Event is written to `wa_webhook_events` before business processing.
4. Parser classifies message type:
   - text
   - interactive button reply
   - interactive list reply
   - status callback
5. State manager loads conversation state.
6. Routing engine resolves vendor context.
7. Order automation engine executes transition.
8. Database is updated in a transaction.
9. Outbound message intents are emitted to Redis-backed worker queue.
10. Dispatcher sends outbound messages to Meta.
11. Delivery and read statuses come back through webhook and update logs.

### Message flow

```mermaid
sequenceDiagram
    participant C as Customer
    participant M as Meta
    participant W as WA Webhook
    participant E as Automation Engine
    participant DB as PostgreSQL
    participant Q as Redis Queue
    participant V as Vendor

    C->>M: show menu
    M->>W: inbound webhook
    W->>DB: persist webhook event
    W->>E: normalized inbound message
    E->>DB: load mapping, menu, state
    E->>DB: create/update conversation
    E->>Q: enqueue menu response
    Q->>M: outbound message
    M->>C: menu list
    C->>M: order selection
    M->>W: interactive reply webhook
    W->>E: normalized order action
    E->>DB: create order
    E->>Q: enqueue customer ack
    E->>Q: enqueue vendor alert
    Q->>M: vendor order message
    M->>V: new order buttons
```

### Webhook lifecycle

#### Verification lifecycle

- `GET /api/v1/whatsapp/webhook`
- Validate `hub.verify_token`
- Return `hub.challenge`

#### Runtime lifecycle

1. Receive payload.
2. Verify `X-Hub-Signature-256`.
3. Persist raw payload and headers.
4. Deduplicate by Meta message id or event fingerprint.
5. Ack Meta quickly with `200 OK`.
6. Hand off processing to internal worker or async task queue.
7. Process business logic.
8. Emit outbound message jobs.
9. Capture delivery/read/failure callbacks.

### Required new endpoints

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/v1/whatsapp/webhook` | `GET` | Meta webhook verification |
| `/api/v1/whatsapp/webhook` | `POST` | Inbound messages and delivery callbacks |
| `/api/v1/payments/razorpay/webhook` | `POST` | Payment confirmation and reconciliation |
| `/api/v1/vendor/whatsapp/link` | `POST` | Link or verify vendor WhatsApp number during onboarding |
| `/api/v1/admin/whatsapp/replay/{event_id}` | `POST` | Support-only replay of failed webhook event |
| `/api/v1/admin/whatsapp/messages/{conversation_id}` | `GET` | Support trace view for conversation history |
| `/api/v1/admin/whatsapp/vendors/{vendor_id}/status` | `GET` | Operational visibility into vendor queue and window state |

### Event-driven architecture rules

- Webhook endpoint must be thin and fast.
- Business processing must be asynchronous.
- Outbound sends must be retriable.
- Every inbound and outbound event must be idempotent.
- Order state transitions must be transactionally safe.

---

## 5. Module-Level Architecture

| Module | Responsibility | Inputs | Outputs | Notes |
|---|---|---|---|---|
| WhatsApp Gateway Module | Own Meta webhook verification, signature validation, payload normalization, outbound API calls | Raw Meta webhook, outbound send intents | Normalized events, send results | Thin boundary module; no business rules |
| Message Parser Engine | Convert raw webhook payloads into canonical message objects | Normalized Meta payload | `InboundMessage` domain objects | Handles text, buttons, lists, statuses |
| Conversation State Manager | Track customer and vendor conversation context, service windows, current intent, cart, pending prompts | Phone number, vendor id, message object | Updated conversation state | State should be persisted in Postgres; hot cache in Redis |
| Vendor Routing Engine | Resolve customer-to-vendor, vendor-to-order, pincode discovery, switch eligibility | Customer phone, pincode, mappings, orders | Vendor context, allowed actions | Built around `default_vendor_id` logic from your docs |
| Order Automation Engine | Execute ordering flow, status transitions, batching rules, cutoffs, credit checks | Parsed action, vendor context, current order state | Order mutations, notifications, billing triggers | Core orchestration engine |
| Notification Dispatcher | Send WA text, interactive, template, and fallback notifications; schedule retries | Outbound notification intents | Meta send responses, delivery updates | Should centralize cost-aware message selection |
| Billing and Payment Engine | Compute dues, weekly summaries, payment links, switch blocking, trust rules | Orders, ledgers, payment events | Bill summaries, payment intents, lock decisions | Extends current billing model |
| Webhook Event Store | Persist raw payloads, dedupe markers, processing status | Raw webhook | Auditable event records | Critical for reliability and debugging |
| Message Log Module | Store business-level inbound/outbound message logs and statuses | Message send/receive events | Searchable message history | Needed for support, analytics, and dispute handling |
| Vendor Ops Snapshot Module | Build `status`, summary, and queue views for vendor chat | Orders by status, balances, cutoffs | Chat-friendly snapshots | Prevents dashboard dependence during the day |

### Interaction rules

1. Gateway never mutates order state directly.
2. Parser never hits business tables directly.
3. State manager owns conversation state only, not billing logic.
4. Order automation engine is the only layer that can move order status.
5. Notification dispatcher is the only module allowed to choose free-form vs template messaging.

---

## 6. Tech Stack Optimization

### Keep the current stack

- FastAPI
- PostgreSQL
- Redis
- Next.js
- Azure App Service
- Vercel
- Clerk
- Existing SSE notification path

### Additions required

| Component | Recommendation | Why | Cost impact |
|---|---|---|---|
| WhatsApp API | Meta Cloud API | Native path, no BSP fee, matches strategy docs | Low direct cost; per-message pricing only |
| Durable async processing | Redis-backed worker queue | Webhooks must return fast and retry safely | Low if using existing Redis footprint |
| Worker runtime | Celery or equivalent Redis worker | Reliable retries, scheduled jobs, template sends, batching | Small additional compute cost |
| Payment gateway | Razorpay | Best fit for UPI links and webhook verification | Transaction cost only |
| Idempotency layer | Redis + Postgres unique constraints | Prevent duplicate orders and duplicate sends | Minimal |

### Queue recommendation

Recommended now:

- Keep Redis.
- Add a dedicated worker queue for:
  - inbound message processing
  - outbound sends
  - retries
  - batch vendor notifications
  - weekly bill generation
  - vendor wake-up prompts

Do not add Kafka now.

Why Kafka is unnecessary at this stage:

- 1000 vendors is operationally significant but not Kafka-scale by default.
- Redis-backed queues are enough for order/status workloads in the first serious scale band.
- Kafka adds infra, ops overhead, and engineering complexity without solving the main adoption problem.

### State management strategy

Use a two-layer state model:

- PostgreSQL for durable conversation and business state
- Redis for hot ephemeral state:
  - recent cart
  - rate limits
  - dedupe keys
  - vendor batch windows
  - lock keys for order state transitions

### Cost and scalability view

- Best cost-to-complexity ratio is current stack + Meta + Redis-backed workers.
- Upgrade Redis tier or provider before introducing a new messaging backbone.
- Add city-based number sharding before adding multi-broker complexity.

---

## 7. Database Design

### Core principle

Extend the existing relational model. Do not fork business data into a separate WhatsApp-only store.

### New tables

#### `wa_customer_mapping`

Purpose:

- map WhatsApp phone number to current customer identity and default vendor

Suggested columns:

- `id`
- `phone_number` unique
- `customer_profile_id` nullable FK to existing customer profile or user table
- `default_vendor_id` FK vendors
- `current_pincode`
- `opt_in_status`
- `credit_limit`
- `trust_score`
- `last_customer_message_at`
- `customer_window_expires_at`
- `created_at`
- `updated_at`

#### `wa_conversations`

Purpose:

- durable state tracking for each active customer or vendor conversation

Suggested columns:

- `id`
- `channel_type` (`customer`, `vendor`, `admin`)
- `phone_number`
- `vendor_id` nullable
- `customer_profile_id` nullable
- `state`
- `substate`
- `current_order_id` nullable
- `cart_json`
- `last_inbound_message_id`
- `last_inbound_at`
- `last_outbound_at`
- `service_window_expires_at`
- `context_version`
- `created_at`
- `updated_at`

#### `wa_messages`

Purpose:

- searchable log of inbound and outbound messages

Suggested columns:

- `id`
- `conversation_id`
- `meta_message_id`
- `direction`
- `message_type`
- `template_name` nullable
- `phone_number`
- `vendor_id` nullable
- `customer_profile_id` nullable
- `order_id` nullable
- `payload_json`
- `normalized_text`
- `send_status`
- `delivery_status`
- `pricing_category`
- `cost_amount` nullable
- `created_at`

#### `wa_webhook_events`

Purpose:

- raw webhook event store and idempotency anchor

Suggested columns:

- `id`
- `meta_object`
- `event_type`
- `meta_event_id` nullable
- `phone_number` nullable
- `payload_json`
- `headers_json`
- `signature_valid`
- `received_at`
- `processed_at` nullable
- `processing_status`
- `error_message` nullable
- `dedupe_key` unique

### Recommended additional supporting tables

#### `wa_template_dispatches`

- track every template send, purpose, approval name, cost category, and business outcome

#### `vendor_daily_menu_overrides`

- store WhatsApp-triggered specials, temporary disablement, and day-level menu overrides without corrupting base menu items

#### `customer_vendor_ledger`

- if not already modeled cleanly, introduce a ledger table for vendor-customer balance, weekly settlement, and switch-blocking checks

### Relationships

```text
vendors -> menu_items
vendors -> vendor_daily_menu_overrides
vendors -> wa_conversations
vendors -> wa_customer_mapping (default_vendor_id)

customer_profiles/users -> wa_customer_mapping
customer_profiles/users -> wa_conversations

wa_conversations -> wa_messages
wa_webhook_events -> wa_messages (logical linkage by meta ids)

orders -> wa_messages
orders -> billing ledger/invoices/payments
```

### Indexing

Required indexes:

- `wa_customer_mapping(phone_number)` unique
- `wa_customer_mapping(default_vendor_id, is_active)` or equivalent active scope
- `wa_conversations(phone_number, channel_type)`
- `wa_conversations(vendor_id, state, updated_at)`
- `wa_messages(meta_message_id)` unique where available
- `wa_messages(phone_number, created_at desc)`
- `wa_messages(vendor_id, created_at desc)`
- `wa_messages(order_id)`
- `wa_webhook_events(dedupe_key)` unique
- `wa_webhook_events(received_at desc)`
- `vendor_daily_menu_overrides(vendor_id, effective_date)`

### Scalability considerations

- Partition `wa_messages` and `wa_webhook_events` by month once volume grows materially.
- Retain raw webhook payloads for 30-90 days, then archive.
- Keep normalized analytics tables separate from raw event tables.
- Use write-optimized inserts for logs; do not join them in hot request paths.

---

## 8. WhatsApp Integration Deep Dive

### 8.1 Incoming webhook handling

Inbound path:

1. Meta sends webhook.
2. Verify token or signature.
3. Persist raw event.
4. Extract canonical fields:
   - phone number
   - meta message id
   - timestamp
   - type
   - interactive payload
   - text body
5. Detect actor:
   - existing customer
   - existing vendor
   - unknown number
6. Route to flow handler.

### 8.2 Outgoing message flow

Outbound path:

1. Business logic creates `OutboundMessageIntent`.
2. Dispatcher checks:
   - recipient type
   - 24-hour service window status
   - template requirement
   - rate limit
   - batching window
3. Dispatcher selects:
   - text
   - interactive buttons
   - interactive list
   - template
4. Send via Meta Cloud API.
5. Persist outbound message record.
6. Update later with delivery and read callbacks.

### 8.3 Template messages vs service messages

Use service or free-form messages when:

- recipient messaged within the last 24 hours
- message is conversational or transactional within the open window

Use templates when:

- window expired
- morning re-engagement is needed
- weekly bill reminder is sent outside active window
- payment reminder is sent outside active window
- vendor needs reopening prompt and has not messaged recently

### 8.4 24-hour window optimization strategy

#### Customer side

Primary design pattern:

1. Existing PWA/web push fires in the morning.
2. Push deep-links to WhatsApp with prefilled `show menu`.
3. Customer sends message.
4. Customer window opens.
5. All order, dispatch, and billing messages that day stay free.

Optimization rules:

- Default to customer-initiated daily menu pull, not system-pushed menu blast.
- Avoid paid menu reminder templates except for users who missed the habit loop.
- Use click-to-WhatsApp ads for first acquisition and free 72-hour engagement window.

#### Vendor side

Primary pattern:

- At the beginning of operational day, vendor sends `ready`, `status`, or `update menu`.
- That opens the vendor service window.

Fallback pattern:

- If vendor has not messaged in >24 hours, send one approved template at start of day:
  - `Ready for today's orders? Reply READY to open your queue.`

This keeps vendor notification cost near zero for active vendors.

### 8.5 Vendor messaging window handling

Rules:

- Do not assume vendor window is open.
- Track `last_vendor_message_at`.
- Before sending new order alerts, choose:
  - free-form if window open
  - template if closed
- In rush hour, batch orders so that one vendor template can reopen the day and all later messages remain free.

### 8.6 One-chat vendor architecture

Design:

- Each vendor sees one TheLSC thread.
- All operational actions occur in that thread.
- Orders are grouped logically, not by customer chat.

Required behavior:

- order ids always visible
- customer name and item summary always included
- buttons always map to explicit backend actions
- `status` command returns live grouped queue
- `dispatch all` acts only on eligible orders

### 8.7 Message design constraints

Meta limitations to design around:

- max 3 buttons
- list-based interactions for larger choice sets
- no chart-like analytics in chat
- message ordering is not guaranteed enough to skip idempotency

Practical response:

- keep button flows short
- use lists for vendor selection and menus
- move graphs, reports, and complex edits to dashboard links

### 8.8 Canonical state machines

#### Customer conversation states

| State | Meaning | Typical next state |
|---|---|---|
| `unknown` | first inbound number, no mapping | `awaiting_pincode` |
| `awaiting_pincode` | user must provide delivery pincode | `awaiting_vendor_selection` |
| `awaiting_vendor_selection` | user must choose vendor | `ready` |
| `ready` | mapped customer with no active ordering action | `browsing_menu` |
| `browsing_menu` | menu sent and waiting for item choice | `confirming_order` |
| `confirming_order` | item chosen, waiting for confirmation | `ready` or `pending_payment` |
| `pending_payment` | payment action in progress | `ready` |
| `switching_vendor` | switch flow active | `ready` |

#### Vendor operational states

| State | Meaning |
|---|---|
| `idle` | no current action, window may or may not be open |
| `ready_for_orders` | vendor available and responsive |
| `reviewing_batch` | vendor is processing a bundled order message |
| `dispatching` | vendor is performing dispatch actions |
| `paused` | vendor paused new order intake |

#### Order states and allowed transitions

| Current state | Allowed next state |
|---|---|
| `pending` | `accepted`, `rejected`, `cancelled` |
| `accepted` | `preparing`, `cancelled` |
| `preparing` | `dispatched`, `cancelled` |
| `dispatched` | `delivered`, `failed_delivery` |
| `delivered` | terminal |
| `rejected` | terminal |
| `cancelled` | terminal |

Rules:

- Duplicate transitions must return success without duplicating side effects.
- Skipped transitions must be rejected unless explicitly allowed by admin override.
- Billing trigger starts only after `delivered` or the business-defined fulfillment checkpoint.

---

## 9. Step-by-Step Implementation Plan

### Phase 1: Meta setup and webhook foundation

#### Objectives

- establish production-ready WhatsApp connectivity
- keep current app untouched except config changes

#### Tasks

1. Create Meta Business account and WABA.
2. Register dedicated TheLSC number.
3. Configure webhook URL and verify token.
4. Implement `GET` verification endpoint.
5. Implement `POST` webhook endpoint with signature verification.
6. Store Meta credentials in Azure environment variables.
7. Create approved templates:
   - welcome
   - payment reminder
   - weekly bill
   - vendor wake-up
   - order fallback status
8. Create raw webhook event table and persistence path.

#### Exit criteria

- test inbound message is received and stored
- test outbound text is successfully sent
- template approval pipeline is complete

### Phase 2: Message handling and state persistence

#### Tasks

1. Add `modules/whatsapp`.
2. Build payload normalizer and parser.
3. Add `wa_customer_mapping`, `wa_conversations`, `wa_messages`, `wa_webhook_events`.
4. Implement idempotency rules for inbound message ids.
5. Build customer state machine:
   - unknown
   - awaiting_pincode
   - awaiting_vendor_selection
   - ready
   - browsing_menu
   - confirming_order
   - pending_payment
   - switching_vendor
6. Build vendor state machine:
   - idle
   - ready_for_orders
   - reviewing_batch
   - dispatching
7. Build outbound dispatcher abstraction.

#### Exit criteria

- first-time onboarding works end to end in sandbox
- duplicate inbound webhook does not create duplicate records

### Phase 3: Customer ordering over WhatsApp

#### Tasks

1. Implement pincode lookup from existing vendor data.
2. Implement vendor selection and `default_vendor_id` mapping.
3. Build menu formatter from existing menu tables.
4. Add support for daily override merge logic.
5. Implement order confirmation flow.
6. Create order records using existing order tables.
7. Hook customer acknowledgements into outbound dispatcher.
8. Add credit-limit check before order placement.

#### Exit criteria

- new customer can onboard and place order without website
- returning customer can order with `show menu`

### Phase 4: Vendor WhatsApp operations

#### Tasks

1. Implement vendor chat identity mapping.
2. Send single-order notifications.
3. Implement status transition button flow:
   - accept
   - reject
   - preparing
   - dispatched
   - delivered
4. Add batch notification scheduler for rush periods.
5. Add `status` command snapshot.
6. Add `dispatch all` and `accept all` safeguards.
7. Add vendor day-open template flow for expired windows.

#### Exit criteria

- vendor can operate entire day from WhatsApp
- order states sync to dashboard and DB correctly

### Phase 5: Billing, switching, and reliability

#### Tasks

1. Implement weekly billing summary.
2. Integrate Razorpay payment links and webhook verification.
3. Add customer ledger checks for switch blocking.
4. Implement `change vendor` flow.
5. Notify prior vendor on customer exit with settlement status.
6. Add retries, dead-letter handling, and alerting.
7. Add support/admin troubleshooting views for conversation and message history.

#### Exit criteria

- unpaid-dues switch block works
- payment webhook clears balances reliably
- support team can trace any failed message

### Phase 6: Pilot and controlled rollout

#### Tasks

1. Launch with 3 pilot vendors in one pincode cluster.
2. Shadow-test before full cutover:
   - system logs orders
   - vendor still uses existing dashboard as fallback
3. Turn on WhatsApp ordering for selected customers only.
4. Measure:
   - vendor response time
   - order creation success
   - duplicate rate
   - paid-template ratio
   - payment completion rate
5. Tune batching and reminders.

#### Exit criteria

- stable pilot metrics for 2 consecutive weeks
- manual intervention under agreed threshold

---

## 10. Codebase Structure

### Backend extension

```text
backend/
  src/
    core/
    modules/
      auth/
      customer/
      vendor/
      notifications/
      realtime/
      users/
      whatsapp/
        router.py
        dependencies.py
        models.py
        schemas.py
        services/
          gateway.py
          parser.py
          state_manager.py
          routing_engine.py
          order_automation.py
          billing_bridge.py
          dispatcher.py
          template_selector.py
          vendor_ops.py
          idempotency.py
        handlers/
          customer_onboarding.py
          customer_ordering.py
          customer_billing.py
          vendor_actions.py
          webhook_statuses.py
        templates/
          weekly_bill.json
          vendor_wakeup.json
          payment_reminder.json
    shared/
      events/
        message_events.py
        order_events.py
      jobs/
        send_whatsapp_message.py
        process_inbound_webhook.py
        generate_weekly_bills.py
        vendor_batch_flush.py
```

### Frontend changes

Keep frontend mostly intact, but reposition it:

- landing page and vendor signup stay
- customer pages become optional account/history/fallback pages
- add WhatsApp deep-link launch buttons
- add vendor analytics links optimized for mobile
- add admin support views for WA tracing

### No large rewrite needed

The current domain-driven backend structure is already appropriate. The WhatsApp module should plug into existing `customer`, `vendor`, `notifications`, and billing paths rather than replacing them.

---

## 11. Libraries and Tools

### Python/backend

| Library/Tool | Use |
|---|---|
| `httpx` | Meta and Razorpay API calls |
| `pydantic` | webhook payload validation |
| `sqlalchemy` + `asyncpg` | existing persistence layer |
| `redis` | cache, locks, queue substrate |
| `celery` or equivalent worker | background jobs and retries |
| `tenacity` | retry policy for outbound sends |
| `structlog` or existing logging stack | structured logs for webhook tracing |
| `python-dateutil` | scheduling and billing date handling |
| `pytest` | unit and integration tests |
| `respx` | mock Meta/Razorpay HTTP interactions |

### Frontend/web

| Tool | Use |
|---|---|
| existing Next.js app | vendor onboarding, analytics, fallback UX |
| existing FCM/push path | morning deep-link prompts |
| `qrcode` or frontend QR component | vendor/customer acquisition via WA entry points |

### Meta and payment

| Tool | Use |
|---|---|
| Meta Cloud API | WhatsApp messaging |
| Meta template manager | template approval workflow |
| Razorpay Payment Links | UPI collection |
| Razorpay webhooks | payment verification |

---

## 12. Testing Strategy

### Unit testing

Test:

- parser correctness for all inbound payload types
- state machine transitions
- template vs free-form message selection
- duplicate webhook handling
- credit-limit and switch-block logic
- vendor batching logic

### Integration testing

Test with mocked Meta and Razorpay:

- first-time customer onboarding
- order placement
- vendor accept/reject/dispatch
- payment confirmation
- duplicate webhook replay
- expired window fallback to template

### Webhook testing

- sandbox Meta number tests
- invalid signature rejection
- high-volume webhook burst tests
- status callback processing tests

### Message simulation

Build a replay test harness using stored webhook fixtures:

- text message fixtures
- list reply fixtures
- button reply fixtures
- delivery and failure status fixtures

### Load testing

Critical scenarios:

1. Morning menu surge across one vendor cluster
2. Many customers opening window within 10-15 minutes
3. Batch dispatch updates at lunch hour
4. Weekly billing broadcast

Recommended tools:

- Locust or k6 for webhook and API load
- fixture replay for Meta payload bursts

### Pilot readiness gates

- no duplicate order creation under replay
- webhook p95 latency low enough to ack Meta quickly
- outbound retry success above agreed threshold
- vendor status transitions always idempotent

---

## 13. Deployment Plan

### Current deployment fit

Use the existing deployment topology:

- Vercel for frontend
- Azure App Service for FastAPI
- Neon PostgreSQL
- Redis

### Additions

1. Add Azure-hosted worker process for background jobs.
2. Expose secure WhatsApp webhook on existing backend domain.
3. Add environment variables:
   - `META_APP_SECRET`
   - `META_VERIFY_TOKEN`
   - `META_PHONE_NUMBER_ID`
   - `META_WABA_ID`
   - `META_ACCESS_TOKEN`
   - `RAZORPAY_KEY_ID`
   - `RAZORPAY_KEY_SECRET`
   - `RAZORPAY_WEBHOOK_SECRET`
4. Add worker health checks and alerting.

### Deployment sequence

1. Deploy schema changes first.
2. Deploy webhook ingestion with logging but no customer traffic.
3. Enable outbound sandbox sends.
4. Turn on live templates.
5. Enable customer onboarding flow.
6. Enable vendor action flow.
7. Enable billing and switch logic.

### Scaling strategy in deployment

- API pods/processes scale on inbound webhook rate.
- Worker scale follows queue depth.
- Redis tier is upgraded before architectural replacement.
- Shard WhatsApp numbers by geography only when needed.

---

## 14. Cost Analysis

### Cost basis

These numbers use the pricing assumptions already stated in your WhatsApp strategy document.

### Customer messaging cost

#### Per 100 active customers per month

| Scenario | Assumption | Estimated monthly cost |
|---|---|---|
| Best case | customers message daily, service window stays open | Rs 0 |
| Realistic | 30% need daily reminder templates | Rs 630 - Rs 990 |
| Payment links outside window | around 100 utility sends | Rs 70 - Rs 110 |
| Total realistic | reminder templates + some payment templates | Rs 700 - Rs 1,100 |

#### Per 1000 active customers per month

Linear projection from your strategy doc:

| Scenario | Estimated monthly cost |
|---|---|
| Best case | Rs 0 |
| Realistic | Rs 7,000 - Rs 11,000 |

### Vendor messaging cost

From your doc assumption:

- worst-case vendor re-open template: about Rs 0.35 per vendor per day if the vendor window is closed

Approximate monthly worst-case:

| Vendor count | Worst-case monthly reopen cost |
|---|---|
| 100 vendors | about Rs 1,050 |
| 1000 vendors | about Rs 10,500 |

This is worst-case only. In the intended design, active vendors reply daily and most vendor messages remain free.

### Combined operating view

For 1000 customers and 100 vendors:

- customer WA cost realistic: Rs 7,000 - Rs 11,000
- vendor reopen worst-case: about Rs 1,050
- combined: about Rs 8,050 - Rs 12,050

For 1000 customers and 1000 vendors:

- customer WA cost realistic: Rs 7,000 - Rs 11,000
- vendor reopen worst-case: about Rs 10,500
- combined upper bound: about Rs 17,500 - Rs 21,500

That upper bound is still manageable if the vendor base is active and monetized, but the design goal should be to keep actual cost much lower.

### Optimization strategies

1. Make customers initiate daily through push-to-WA deep links.
2. Make vendors reply once each morning to open their own window.
3. Batch vendor order alerts during rush windows.
4. Send weekly summaries instead of many out-of-window reminders.
5. Reserve templates for:
   - wake-up
   - billing
   - payment
   - exception recovery

---

## 15. Edge Cases and Failures

| Failure case | Required handling |
|---|---|
| Vendor does not respond | auto-remind once, then escalate to fallback dashboard/admin queue; customer sees delayed confirmation state |
| Vendor window closed | send one reopen template, then resume free-form flow after vendor reply |
| Customer window closed | use approved template only for critical reminders or wait for inbound customer message |
| Duplicate webhook delivery | dedupe by message id/event fingerprint before creating orders |
| Out-of-order vendor taps | validate allowed state transitions; reject impossible transitions idempotently |
| Payment webhook delayed | keep payment in pending-verification state; do not clear dues until webhook or reconciliation job confirms |
| Payment link expired | generate fresh link on demand |
| Vendor switches menu after customer saw older menu | revalidate item availability at confirmation time |
| Customer tries to switch with unpaid balance | hard block until dues clear |
| Vendor pauses service mid-day | hide menu immediately, keep existing accepted orders active, reject new ones gracefully |
| Meta send failure | retry with backoff, then move to dead-letter and surface in support dashboard |
| Message delay from Meta | use internal order timestamps, not message arrival order alone |
| Support dispute | trace via raw webhook + normalized message log + order timeline |

---

## 16. Scaling Strategy

### 10 vendors

- one shared TheLSC number
- low/no batching
- manual support fallback acceptable
- queue worker can be minimal

### 100 vendors

- enable vendor batching
- enable weekly billing automation
- add support dashboard for conversation tracing
- separate API and worker scaling
- begin city or area segmentation in analytics

### 1000 vendors

- shard traffic by city or operating cluster
- use multiple WABA numbers if reputation or throughput requires it
- partition message logs
- tighten retry and dead-letter workflows
- add admin tooling for vendor health, stuck windows, failed sends, and queue depth

### Message spike handling

Use queue-based processing with explicit controls:

- fast webhook ack
- durable processing queue
- vendor batch windows
- per-vendor locks to prevent conflicting state updates
- rate-limited outbound dispatcher

### Reliability targets

- no direct business logic in webhook request thread
- every message traceable by id
- every order state transition validated and replay-safe

---

## 17. Future Enhancements

### Near-term

- multilingual WhatsApp flows for Hindi, Marathi, Kannada
- AI-assisted parsing for free-text vendor updates
- WhatsApp Flows for customer onboarding and address capture
- customer trust scoring surfaced to vendors

### Mid-term

- AI order assistant for natural language ordering
- predictive reminders based on order history
- smart menu suggestions for vendors
- automated collections playbooks for unpaid balances

### Long-term

- city-level number sharding and routing fabric
- voice-note parsing for non-technical vendors
- demand forecasting and procurement insights
- hybrid vendor PWA for advanced analytics and power actions

---

## Final Recommendation

TheLSC should not rebuild itself as a new app. It should repurpose the strong platform it already has into a messaging-led operations engine.

The practical release model is:

1. Website for vendor setup and advanced management
2. WhatsApp for customer ordering and vendor daily operations
3. FastAPI for orchestration, billing, routing, and analytics
4. PostgreSQL as single source of truth
5. Redis-backed workers for reliable event processing

That is the lowest-friction path to vendor adoption, the most cost-efficient way to control WhatsApp pricing, and the most realistic architecture for reaching 1000+ vendors without losing operational structure.
