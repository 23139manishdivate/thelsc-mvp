-- Migration v2: Add cancellation tracking columns to orders table
-- Run this in Supabase SQL Editor to add missing columns

-- ============================================================
-- STEP 1: Add cancellation tracking columns to orders table
-- ============================================================

-- Add cancellation_reason column (used when vendor cancels)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;

-- Add cancelled_by column (UUID of user who initiated cancellation)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancelled_by UUID REFERENCES users(id);

-- Add cancelled_at column (timestamp when cancellation occurred)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMP WITH TIME ZONE;

-- ============================================================
-- STEP 2: Add vendor_availability table if it doesn't exist
-- ============================================================

CREATE TABLE IF NOT EXISTS vendor_availability (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    lunch_available BOOLEAN DEFAULT TRUE,
    dinner_available BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT uix_vendor_date UNIQUE (vendor_id, date)
);

-- Create indexes for vendor_availability
CREATE INDEX IF NOT EXISTS ix_vendor_availability_vendor_id ON vendor_availability(vendor_id);
CREATE INDEX IF NOT EXISTS ix_vendor_availability_date ON vendor_availability(date);
CREATE INDEX IF NOT EXISTS ix_vendor_availability_vendor_date ON vendor_availability(vendor_id, date);

-- ============================================================
-- STEP 3: Add notification_preferences table if it doesn't exist
-- ============================================================

CREATE TABLE IF NOT EXISTS notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    push_enabled BOOLEAN DEFAULT TRUE,
    in_app_enabled BOOLEAN DEFAULT TRUE,
    preferences JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for notification_preferences
CREATE INDEX IF NOT EXISTS ix_notification_preferences_user_id ON notification_preferences(user_id);

-- ============================================================
-- STEP 4: Add push_subscriptions table if it doesn't exist
-- ============================================================

CREATE TABLE IF NOT EXISTS push_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL,
    p256dh_key TEXT NOT NULL,
    auth_key TEXT NOT NULL,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_used_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uix_user_endpoint UNIQUE (user_id, endpoint)
);

-- Create index for push_subscriptions
CREATE INDEX IF NOT EXISTS ix_push_subscriptions_user_id ON push_subscriptions(user_id);

-- ============================================================
-- STEP 5: Verify notifications table has all required columns
-- ============================================================

-- Add title column if missing
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS title VARCHAR(255);

-- Add data column if missing (for structured payload)
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS data JSONB;

-- Add is_critical column if missing
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_critical BOOLEAN DEFAULT FALSE;

-- Add read_at column if missing
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS read_at TIMESTAMP WITH TIME ZONE;

-- Create indexes for notifications (if they don't exist)
CREATE INDEX IF NOT EXISTS ix_notifications_user_created ON notifications(user_id, created_at);
CREATE INDEX IF NOT EXISTS ix_notifications_user_unread ON notifications(user_id, is_read);

-- ============================================================
-- STEP 6: Verify the changes
-- ============================================================

-- Check orders table columns
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'orders'
ORDER BY ordinal_position;

-- Check if all new tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN ('vendor_availability', 'notification_preferences', 'push_subscriptions');
