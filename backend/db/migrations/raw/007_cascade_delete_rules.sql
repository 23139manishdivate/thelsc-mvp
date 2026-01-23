-- ============================================================
-- Migration 007: Database Hardening - Cascade Deletes & Timeouts
-- ============================================================
-- Created: 2026-01-23
-- Purpose: Add ON DELETE rules to foreign keys for data integrity
-- 
-- IMPORTANT: Run this in Supabase SQL Editor
-- This migration adds cascade delete rules to prevent orphaned records
-- 
-- FIX: Uses DO blocks to check if tables exist before altering
-- ============================================================

-- ============================================================
-- STEP 1: Add ON DELETE CASCADE/SET NULL/RESTRICT rules
-- ============================================================

-- Note: PostgreSQL doesn't allow altering FK constraints directly.
-- We must drop and recreate each constraint.
-- Using DO blocks to handle tables that may not exist.

-- ---------------------------------------------
-- 1.1 vendors.user_id -> users.id (CASCADE)
-- When a user is deleted, delete their vendor profile
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'vendors' AND table_schema = 'public') THEN
        ALTER TABLE vendors DROP CONSTRAINT IF EXISTS vendors_user_id_fkey;
        ALTER TABLE vendors ADD CONSTRAINT vendors_user_id_fkey 
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Updated vendors.user_id FK';
    END IF;
END $$;

-- ---------------------------------------------
-- 1.2 customer_profiles.user_id -> users.id (CASCADE)
-- When a user is deleted, delete their customer profile
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'customer_profiles' AND table_schema = 'public') THEN
        ALTER TABLE customer_profiles DROP CONSTRAINT IF EXISTS customer_profiles_user_id_fkey;
        ALTER TABLE customer_profiles ADD CONSTRAINT customer_profiles_user_id_fkey 
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Updated customer_profiles.user_id FK';
    END IF;
END $$;

-- ---------------------------------------------
-- 1.3 customer_profiles.default_vendor_id -> vendors.id (SET NULL)
-- When a vendor is deleted, set customer's default vendor to NULL
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'customer_profiles' AND table_schema = 'public') THEN
        ALTER TABLE customer_profiles DROP CONSTRAINT IF EXISTS customer_profiles_default_vendor_id_fkey;
        ALTER TABLE customer_profiles ADD CONSTRAINT customer_profiles_default_vendor_id_fkey 
            FOREIGN KEY (default_vendor_id) REFERENCES vendors(id) ON DELETE SET NULL;
        RAISE NOTICE 'Updated customer_profiles.default_vendor_id FK';
    END IF;
END $$;

-- ---------------------------------------------
-- 1.4 menu_items.vendor_id -> vendors.id (CASCADE)
-- When a vendor is deleted, delete their menu items
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'menu_items' AND table_schema = 'public') THEN
        ALTER TABLE menu_items DROP CONSTRAINT IF EXISTS menu_items_vendor_id_fkey;
        ALTER TABLE menu_items ADD CONSTRAINT menu_items_vendor_id_fkey 
            FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
        RAISE NOTICE 'Updated menu_items.vendor_id FK';
    END IF;
END $$;

-- ---------------------------------------------
-- 1.5 orders.customer_id -> users.id (SET NULL)
-- When a customer is deleted, preserve order history but nullify customer
-- This allows for order analytics even after customer deletion
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'orders' AND table_schema = 'public') THEN
        -- First, make customer_id nullable (if not already)
        ALTER TABLE orders ALTER COLUMN customer_id DROP NOT NULL;
        
        ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_customer_id_fkey;
        ALTER TABLE orders ADD CONSTRAINT orders_customer_id_fkey 
            FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE SET NULL;
        RAISE NOTICE 'Updated orders.customer_id FK';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'orders.customer_id already nullable or other issue: %', SQLERRM;
END $$;

-- ---------------------------------------------
-- 1.6 orders.vendor_id -> vendors.id (RESTRICT)
-- Prevent deleting a vendor with existing orders
-- Vendor must resolve/cancel all orders first
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'orders' AND table_schema = 'public') THEN
        ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_vendor_id_fkey;
        ALTER TABLE orders ADD CONSTRAINT orders_vendor_id_fkey 
            FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT;
        RAISE NOTICE 'Updated orders.vendor_id FK';
    END IF;
END $$;

-- ---------------------------------------------
-- 1.7 orders.cancelled_by -> users.id (SET NULL)
-- When the cancelling user is deleted, preserve order but nullify reference
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'orders' AND table_schema = 'public') 
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'orders' AND column_name = 'cancelled_by') THEN
        ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_cancelled_by_fkey;
        ALTER TABLE orders ADD CONSTRAINT orders_cancelled_by_fkey 
            FOREIGN KEY (cancelled_by) REFERENCES users(id) ON DELETE SET NULL;
        RAISE NOTICE 'Updated orders.cancelled_by FK';
    END IF;
END $$;

-- ---------------------------------------------
-- 1.8 order_items.order_id -> orders.id (CASCADE)
-- When an order is deleted, delete its items
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'order_items' AND table_schema = 'public') THEN
        ALTER TABLE order_items DROP CONSTRAINT IF EXISTS order_items_order_id_fkey;
        ALTER TABLE order_items ADD CONSTRAINT order_items_order_id_fkey 
            FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
        RAISE NOTICE 'Updated order_items.order_id FK';
    END IF;
END $$;

-- ---------------------------------------------
-- 1.9 order_items.menu_item_id -> menu_items.id (SET NULL)
-- When a menu item is deleted, preserve order history
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'order_items' AND table_schema = 'public') THEN
        -- First, make menu_item_id nullable
        ALTER TABLE order_items ALTER COLUMN menu_item_id DROP NOT NULL;
        
        ALTER TABLE order_items DROP CONSTRAINT IF EXISTS order_items_menu_item_id_fkey;
        ALTER TABLE order_items ADD CONSTRAINT order_items_menu_item_id_fkey 
            FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE SET NULL;
        RAISE NOTICE 'Updated order_items.menu_item_id FK';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'order_items.menu_item_id already nullable or other issue: %', SQLERRM;
END $$;

-- ---------------------------------------------
-- 1.10 notifications.user_id -> users.id (CASCADE)
-- When a user is deleted, delete their notifications
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'notifications' AND table_schema = 'public') THEN
        ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_user_id_fkey;
        ALTER TABLE notifications ADD CONSTRAINT notifications_user_id_fkey 
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Updated notifications.user_id FK';
    END IF;
END $$;

-- ---------------------------------------------
-- 1.11 password_reset_tokens.user_id -> users.id (CASCADE)
-- When a user is deleted, delete their password reset tokens
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'password_reset_tokens' AND table_schema = 'public') THEN
        ALTER TABLE password_reset_tokens DROP CONSTRAINT IF EXISTS password_reset_tokens_user_id_fkey;
        ALTER TABLE password_reset_tokens ADD CONSTRAINT password_reset_tokens_user_id_fkey 
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Updated password_reset_tokens.user_id FK';
    END IF;
END $$;

-- ---------------------------------------------
-- 1.12 vendor_availability.vendor_id -> vendors.id (CASCADE)
-- When a vendor is deleted, delete their availability records
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'vendor_availability' AND table_schema = 'public') THEN
        ALTER TABLE vendor_availability DROP CONSTRAINT IF EXISTS vendor_availability_vendor_id_fkey;
        ALTER TABLE vendor_availability ADD CONSTRAINT vendor_availability_vendor_id_fkey 
            FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
        RAISE NOTICE 'Updated vendor_availability.vendor_id FK';
    END IF;
END $$;

-- ---------------------------------------------
-- 1.13 notification_preferences.user_id -> users.id (CASCADE)
-- When a user is deleted, delete their notification preferences
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'notification_preferences' AND table_schema = 'public') THEN
        ALTER TABLE notification_preferences DROP CONSTRAINT IF EXISTS notification_preferences_user_id_fkey;
        ALTER TABLE notification_preferences ADD CONSTRAINT notification_preferences_user_id_fkey 
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Updated notification_preferences.user_id FK';
    END IF;
END $$;

-- ---------------------------------------------
-- 1.14 scheduled_notifications.vendor_id -> vendors.id (CASCADE)
-- ONLY if table exists
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'scheduled_notifications' AND table_schema = 'public') THEN
        ALTER TABLE scheduled_notifications DROP CONSTRAINT IF EXISTS scheduled_notifications_vendor_id_fkey;
        ALTER TABLE scheduled_notifications ADD CONSTRAINT scheduled_notifications_vendor_id_fkey 
            FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
        RAISE NOTICE 'Updated scheduled_notifications.vendor_id FK';
    ELSE
        RAISE NOTICE 'Table scheduled_notifications does not exist, skipping';
    END IF;
END $$;

-- ---------------------------------------------
-- 1.15 scheduled_notifications.created_by -> users.id (SET NULL)
-- ONLY if table exists
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'scheduled_notifications' AND table_schema = 'public') THEN
        ALTER TABLE scheduled_notifications ALTER COLUMN created_by DROP NOT NULL;
        
        ALTER TABLE scheduled_notifications DROP CONSTRAINT IF EXISTS scheduled_notifications_created_by_fkey;
        ALTER TABLE scheduled_notifications ADD CONSTRAINT scheduled_notifications_created_by_fkey 
            FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;
        RAISE NOTICE 'Updated scheduled_notifications.created_by FK';
    ELSE
        RAISE NOTICE 'Table scheduled_notifications does not exist, skipping';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'scheduled_notifications.created_by issue: %', SQLERRM;
END $$;

-- ---------------------------------------------
-- 1.16 push_subscriptions.user_id -> users.id (CASCADE)
-- When a user is deleted, delete their push subscriptions
-- ---------------------------------------------
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'push_subscriptions' AND table_schema = 'public') THEN
        ALTER TABLE push_subscriptions DROP CONSTRAINT IF EXISTS push_subscriptions_user_id_fkey;
        ALTER TABLE push_subscriptions ADD CONSTRAINT push_subscriptions_user_id_fkey 
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
        RAISE NOTICE 'Updated push_subscriptions.user_id FK';
    END IF;
END $$;


-- ============================================================
-- STEP 2: Verification Query
-- ============================================================
-- Run this to verify all FK constraints were created correctly

SELECT 
    tc.table_name, 
    kcu.column_name, 
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name,
    rc.delete_rule
FROM information_schema.table_constraints AS tc 
JOIN information_schema.key_column_usage AS kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
JOIN information_schema.constraint_column_usage AS ccu
    ON ccu.constraint_name = tc.constraint_name
    AND ccu.table_schema = tc.table_schema
JOIN information_schema.referential_constraints AS rc
    ON rc.constraint_name = tc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY' 
    AND tc.table_schema = 'public'
ORDER BY tc.table_name, kcu.column_name;
