-- ============================================================================
-- CRITICAL FIX: Add missing fcm_token column to push_subscriptions
-- ============================================================================
-- Run this IMMEDIATELY in Supabase SQL Editor to fix 500 errors
-- ============================================================================

-- Add the missing fcm_token column
ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS fcm_token TEXT;

-- Verify the column was added
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_name = 'push_subscriptions'
ORDER BY ordinal_position;
