-- Migration v5: Fix column length constraints
-- Run this in Supabase SQL Editor to fix the column length issues
-- 
-- IMPORTANT: Run each section one at a time!

-- ============================================================
-- STEP 1: Fix orders.status column length
-- 'cancelled_by_customer' is 21 chars, current VARCHAR(9) is too short
-- ============================================================

ALTER TABLE orders 
ALTER COLUMN status TYPE VARCHAR(25);

-- ============================================================
-- STEP 2: Fix notifications.type column length  
-- 'order_cancelled_by_vendor' is 25 chars, current VARCHAR(12) is too short
-- ============================================================

ALTER TABLE notifications 
ALTER COLUMN type TYPE VARCHAR(50);

-- ============================================================
-- STEP 3: Now update old 'cancelled' orders to new value
-- ============================================================

UPDATE orders 
SET status = 'cancelled_by_vendor'
WHERE status = 'cancelled';

-- ============================================================
-- STEP 4: Verify the changes
-- ============================================================

-- Check orders column types
SELECT column_name, data_type, character_maximum_length
FROM information_schema.columns
WHERE table_name = 'orders' AND column_name = 'status';

-- Check notifications column types
SELECT column_name, data_type, character_maximum_length
FROM information_schema.columns
WHERE table_name = 'notifications' AND column_name = 'type';

-- Check order statuses
SELECT status, COUNT(*) 
FROM orders 
GROUP BY status;
