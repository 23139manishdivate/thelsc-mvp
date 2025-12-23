-- Migration v4: Fix legacy 'cancelled' status values
-- Run this in Supabase SQL Editor to fix the data issue

-- ============================================================
-- STEP 1: Update legacy 'cancelled' orders to 'cancelled_by_vendor'
-- (Since we don't know who cancelled, default to vendor)
-- ============================================================

UPDATE orders 
SET status = 'cancelled_by_vendor'
WHERE status = 'cancelled';

-- ============================================================
-- STEP 2: Verify the fix
-- ============================================================

-- Check that no orders have the old 'cancelled' status
SELECT status, COUNT(*) 
FROM orders 
GROUP BY status;

-- ============================================================
-- STEP 3: Update the database constraint (if needed)
-- ============================================================

-- Drop old constraint if exists
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS order_status;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS order_status_v2;

-- Add new constraint that includes all valid values
-- Note: We're NOT including 'cancelled' anymore since we migrated the data
ALTER TABLE orders ADD CONSTRAINT order_status_v2 CHECK (
    status IN (
        'pending',
        'accepted',
        'delivered',
        'cancelled_by_customer',
        'cancelled_by_vendor'
    )
);

-- ============================================================
-- STEP 4: Verify constraints
-- ============================================================

SELECT conname, pg_get_constraintdef(oid) 
FROM pg_constraint 
WHERE conrelid = 'orders'::regclass;
