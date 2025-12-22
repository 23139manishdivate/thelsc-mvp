-- Migration v3: Fix notification_types check constraint
-- Run this in Supabase SQL Editor to update the constraint

-- ============================================================
-- STEP 1: Drop the old check constraint
-- ============================================================

-- First, find and drop the existing constraint
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notification_types;
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;

-- ============================================================
-- STEP 2: Add the new check constraint with all notification types
-- ============================================================

ALTER TABLE notifications ADD CONSTRAINT notification_types CHECK (
    type IN (
        -- Order Lifecycle - Customer Recipients
        'order_accepted',
        'order_delivered',
        'order_cancelled_by_vendor',
        
        -- Order Lifecycle - Vendor Recipients
        'new_order',
        'order_cancelled_by_customer',
        
        -- Availability - Customer Recipients
        'vendor_unavailable_lunch',
        'vendor_unavailable_dinner',
        'vendor_unavailable_full_day',
        
        -- System
        'system_announcement',
        'welcome',
        
        -- Legacy support (for backwards compatibility)
        'order_update',
        'system'
    )
);

-- ============================================================
-- STEP 3: Also fix order status constraint if needed
-- ============================================================

-- Drop old order status constraint if exists
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS order_status;

-- Add new order status constraint
ALTER TABLE orders ADD CONSTRAINT order_status CHECK (
    status IN (
        'pending',
        'accepted',
        'delivered',
        'cancelled',
        'cancelled_by_customer',
        'cancelled_by_vendor'
    )
);

-- ============================================================
-- STEP 4: Verify the changes
-- ============================================================

-- Check constraints on notifications table
SELECT conname, pg_get_constraintdef(oid) 
FROM pg_constraint 
WHERE conrelid = 'notifications'::regclass;

-- Check constraints on orders table
SELECT conname, pg_get_constraintdef(oid) 
FROM pg_constraint 
WHERE conrelid = 'orders'::regclass;
