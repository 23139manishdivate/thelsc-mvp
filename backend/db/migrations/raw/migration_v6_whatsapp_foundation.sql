-- Migration v6: WhatsApp foundation schema + expanded order/notification states
-- Run this in Supabase SQL Editor before enabling the WhatsApp integration in production.

-- ============================================================
-- STEP 1: Update order status constraint
-- ============================================================

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS order_status;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS order_status_v2;

ALTER TABLE orders ADD CONSTRAINT order_status_v2 CHECK (
    status IN (
        'pending',
        'accepted',
        'preparing',
        'dispatched',
        'delivered',
        'rejected',
        'failed_delivery',
        'cancelled',
        'cancelled_by_customer',
        'cancelled_by_vendor'
    )
);

-- ============================================================
-- STEP 2: Update notification type constraint
-- ============================================================

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notification_types;
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notification_type_v2;

ALTER TABLE notifications ADD CONSTRAINT notification_type_v2 CHECK (
    type IN (
        'order_accepted',
        'order_preparing',
        'order_dispatched',
        'order_delivered',
        'order_rejected',
        'order_failed_delivery',
        'order_cancelled_by_vendor',
        'new_order',
        'order_cancelled_by_customer',
        'vendor_unavailable_lunch',
        'vendor_unavailable_dinner',
        'vendor_unavailable_full_day',
        'system_announcement',
        'welcome',
        'order_update',
        'system'
    )
);

-- ============================================================
-- STEP 3: Create WhatsApp raw event store
-- ============================================================

CREATE TABLE IF NOT EXISTS wa_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(32) NOT NULL DEFAULT 'meta',
    meta_object VARCHAR(64),
    event_type VARCHAR(64) NOT NULL DEFAULT 'unknown',
    dedupe_key VARCHAR(255) UNIQUE,
    meta_message_id VARCHAR(255),
    payload JSONB NOT NULL,
    headers JSONB,
    signature_valid BOOLEAN,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,
    error_message TEXT,
    CONSTRAINT wa_webhook_event_status CHECK (
        status IN ('pending', 'processed', 'failed', 'ignored')
    )
);

CREATE INDEX IF NOT EXISTS ix_wa_webhook_events_meta_object ON wa_webhook_events(meta_object);
CREATE INDEX IF NOT EXISTS ix_wa_webhook_events_meta_message_id ON wa_webhook_events(meta_message_id);
CREATE INDEX IF NOT EXISTS ix_wa_webhook_events_status ON wa_webhook_events(status);
CREATE INDEX IF NOT EXISTS ix_wa_webhook_events_received_at ON wa_webhook_events(received_at);
CREATE INDEX IF NOT EXISTS ix_wa_webhook_events_status_received ON wa_webhook_events(status, received_at);

-- ============================================================
-- STEP 4: Create WhatsApp customer/vendor identity tables
-- ============================================================

CREATE TABLE IF NOT EXISTS wa_customer_mapping (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(32) NOT NULL UNIQUE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    customer_profile_id UUID REFERENCES customer_profiles(id) ON DELETE SET NULL,
    default_vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL,
    current_pincode VARCHAR(12),
    onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
    opt_in_status VARCHAR(32) NOT NULL DEFAULT 'unknown',
    last_inbound_at TIMESTAMPTZ,
    last_outbound_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_wa_customer_mapping_phone_number ON wa_customer_mapping(phone_number);
CREATE INDEX IF NOT EXISTS ix_wa_customer_mapping_user_id ON wa_customer_mapping(user_id);
CREATE INDEX IF NOT EXISTS ix_wa_customer_mapping_customer_profile_id ON wa_customer_mapping(customer_profile_id);
CREATE INDEX IF NOT EXISTS ix_wa_customer_mapping_default_vendor_id ON wa_customer_mapping(default_vendor_id);
CREATE INDEX IF NOT EXISTS ix_wa_customer_mapping_current_pincode ON wa_customer_mapping(current_pincode);
CREATE INDEX IF NOT EXISTS ix_wa_customer_mapping_opt_in_status ON wa_customer_mapping(opt_in_status);
CREATE INDEX IF NOT EXISTS ix_wa_customer_mapping_last_inbound_at ON wa_customer_mapping(last_inbound_at);

CREATE TABLE IF NOT EXISTS wa_vendor_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL UNIQUE REFERENCES vendors(id) ON DELETE CASCADE,
    phone_number VARCHAR(32) NOT NULL UNIQUE,
    display_name VARCHAR(255),
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_inbound_at TIMESTAMPTZ,
    last_outbound_at TIMESTAMPTZ,
    day_opened_on DATE,
    current_state VARCHAR(32) NOT NULL DEFAULT 'idle',
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT wa_vendor_state CHECK (
        current_state IN ('idle', 'ready_for_orders', 'reviewing_batch', 'dispatching', 'paused')
    )
);

CREATE INDEX IF NOT EXISTS ix_wa_vendor_profiles_vendor_id ON wa_vendor_profiles(vendor_id);
CREATE INDEX IF NOT EXISTS ix_wa_vendor_profiles_phone_number ON wa_vendor_profiles(phone_number);
CREATE INDEX IF NOT EXISTS ix_wa_vendor_profiles_is_verified ON wa_vendor_profiles(is_verified);
CREATE INDEX IF NOT EXISTS ix_wa_vendor_profiles_is_active ON wa_vendor_profiles(is_active);
CREATE INDEX IF NOT EXISTS ix_wa_vendor_profiles_last_inbound_at ON wa_vendor_profiles(last_inbound_at);
CREATE INDEX IF NOT EXISTS ix_wa_vendor_profiles_day_opened_on ON wa_vendor_profiles(day_opened_on);
CREATE INDEX IF NOT EXISTS ix_wa_vendor_profiles_current_state ON wa_vendor_profiles(current_state);

-- ============================================================
-- STEP 5: Create WhatsApp conversations
-- ============================================================

CREATE TABLE IF NOT EXISTS wa_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(32) NOT NULL,
    role VARCHAR(32) NOT NULL,
    customer_mapping_id UUID REFERENCES wa_customer_mapping(id) ON DELETE SET NULL,
    vendor_profile_id UUID REFERENCES wa_vendor_profiles(id) ON DELETE SET NULL,
    vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    customer_state VARCHAR(32),
    vendor_state VARCHAR(32),
    active_order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
    pending_action VARCHAR(128),
    cart_snapshot JSONB,
    context_payload JSONB,
    service_window_open_until TIMESTAMPTZ,
    last_message_at TIMESTAMPTZ,
    last_inbound_message_id VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uix_wa_conversations_phone_role UNIQUE (phone_number, role),
    CONSTRAINT wa_conversation_role CHECK (role IN ('customer', 'vendor')),
    CONSTRAINT wa_customer_state CHECK (
        customer_state IS NULL OR customer_state IN (
            'unknown',
            'awaiting_pincode',
            'awaiting_vendor_selection',
            'ready',
            'browsing_menu',
            'confirming_order',
            'pending_payment',
            'switching_vendor'
        )
    ),
    CONSTRAINT wa_conversation_vendor_state CHECK (
        vendor_state IS NULL OR vendor_state IN (
            'idle',
            'ready_for_orders',
            'reviewing_batch',
            'dispatching',
            'paused'
        )
    )
);

CREATE INDEX IF NOT EXISTS ix_wa_conversations_phone_number ON wa_conversations(phone_number);
CREATE INDEX IF NOT EXISTS ix_wa_conversations_role ON wa_conversations(role);
CREATE INDEX IF NOT EXISTS ix_wa_conversations_customer_mapping_id ON wa_conversations(customer_mapping_id);
CREATE INDEX IF NOT EXISTS ix_wa_conversations_vendor_profile_id ON wa_conversations(vendor_profile_id);
CREATE INDEX IF NOT EXISTS ix_wa_conversations_vendor_id ON wa_conversations(vendor_id);
CREATE INDEX IF NOT EXISTS ix_wa_conversations_user_id ON wa_conversations(user_id);
CREATE INDEX IF NOT EXISTS ix_wa_conversations_customer_state ON wa_conversations(customer_state);
CREATE INDEX IF NOT EXISTS ix_wa_conversations_vendor_state ON wa_conversations(vendor_state);
CREATE INDEX IF NOT EXISTS ix_wa_conversations_active_order_id ON wa_conversations(active_order_id);
CREATE INDEX IF NOT EXISTS ix_wa_conversations_service_window_open_until ON wa_conversations(service_window_open_until);
CREATE INDEX IF NOT EXISTS ix_wa_conversations_last_message_at ON wa_conversations(last_message_at);
CREATE INDEX IF NOT EXISTS ix_wa_conversations_vendor_last_message ON wa_conversations(vendor_id, last_message_at);

-- ============================================================
-- STEP 6: Create WhatsApp message log
-- ============================================================

CREATE TABLE IF NOT EXISTS wa_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES wa_conversations(id) ON DELETE CASCADE,
    direction VARCHAR(16) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'queued',
    meta_message_id VARCHAR(255) UNIQUE,
    reply_to_message_id UUID REFERENCES wa_messages(id) ON DELETE SET NULL,
    order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
    vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    message_type VARCHAR(64) NOT NULL DEFAULT 'text',
    text_body TEXT,
    interactive_payload JSONB,
    raw_payload JSONB,
    error_message TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    read_at TIMESTAMPTZ,
    received_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT wa_message_direction CHECK (direction IN ('inbound', 'outbound')),
    CONSTRAINT wa_message_status CHECK (
        status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'received')
    )
);

CREATE INDEX IF NOT EXISTS ix_wa_messages_conversation_id ON wa_messages(conversation_id);
CREATE INDEX IF NOT EXISTS ix_wa_messages_status ON wa_messages(status);
CREATE INDEX IF NOT EXISTS ix_wa_messages_meta_message_id ON wa_messages(meta_message_id);
CREATE INDEX IF NOT EXISTS ix_wa_messages_reply_to_message_id ON wa_messages(reply_to_message_id);
CREATE INDEX IF NOT EXISTS ix_wa_messages_order_id ON wa_messages(order_id);
CREATE INDEX IF NOT EXISTS ix_wa_messages_vendor_id ON wa_messages(vendor_id);
CREATE INDEX IF NOT EXISTS ix_wa_messages_user_id ON wa_messages(user_id);
CREATE INDEX IF NOT EXISTS ix_wa_messages_message_type ON wa_messages(message_type);
CREATE INDEX IF NOT EXISTS ix_wa_messages_created_at ON wa_messages(created_at);
CREATE INDEX IF NOT EXISTS ix_wa_messages_conversation_created ON wa_messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS ix_wa_messages_vendor_status ON wa_messages(vendor_id, status);

-- ============================================================
-- STEP 7: Verify
-- ============================================================

SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'orders'::regclass
ORDER BY conname;

SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'notifications'::regclass
ORDER BY conname;

SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN (
      'wa_webhook_events',
      'wa_customer_mapping',
      'wa_vendor_profiles',
      'wa_conversations',
      'wa_messages'
  )
ORDER BY table_name;
