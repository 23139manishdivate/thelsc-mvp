-- ============================================================================
-- CRITICAL PRODUCTION FIX: Database Schema, RLS Policies, and Index Optimization
-- ============================================================================
-- Run this script in Supabase SQL Editor
-- Created: 2026-01-21
-- Purpose: 
--   1. Fix missing fcm_token column (CRITICAL - causing 500 errors)
--   2. Enable Row Level Security on all tables  
--   3. Create proper RLS policies for security
--   4. Remove unused indexes for performance
--   5. Add missing foreign key indexes
-- ============================================================================

-- ============================================================================
-- PART 1: FIX CRITICAL SCHEMA ISSUE - Missing fcm_token column
-- ============================================================================
-- This is causing 500 errors on the live website

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'push_subscriptions' AND column_name = 'fcm_token'
    ) THEN
        ALTER TABLE push_subscriptions ADD COLUMN fcm_token TEXT;
        RAISE NOTICE 'Added fcm_token column to push_subscriptions';
    ELSE
        RAISE NOTICE 'fcm_token column already exists in push_subscriptions';
    END IF;
END $$;

-- ============================================================================
-- PART 2: ENABLE ROW LEVEL SECURITY ON ALL TABLES
-- ============================================================================
-- RLS provides an additional layer of security by controlling which rows
-- users can access based on their identity

-- Enable RLS on all public tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduled_notifications ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- PART 3: CREATE RLS POLICIES
-- ============================================================================
-- IMPORTANT: Since your backend uses a service role key (with full access),
-- these policies primarily protect against direct API access via Supabase client.
-- The backend service role bypasses RLS.

-- Drop existing policies first to avoid conflicts
DO $$ 
DECLARE
    pol RECORD;
BEGIN
    FOR pol IN 
        SELECT policyname, tablename 
        FROM pg_policies 
        WHERE schemaname = 'public'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, pol.tablename);
    END LOOP;
END $$;

-- =====================
-- USERS TABLE POLICIES
-- =====================
-- Users can read their own data
CREATE POLICY "users_select_own"
ON public.users FOR SELECT
USING (auth.uid()::text = clerk_id OR auth.jwt() ->> 'role' = 'service_role');

-- Users can update their own profile
CREATE POLICY "users_update_own"
ON public.users FOR UPDATE
USING (auth.uid()::text = clerk_id OR auth.jwt() ->> 'role' = 'service_role');

-- Only service role can insert/delete users
CREATE POLICY "users_insert_service"
ON public.users FOR INSERT
WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

CREATE POLICY "users_delete_service"
ON public.users FOR DELETE
USING (auth.jwt() ->> 'role' = 'service_role');

-- =====================
-- VENDORS TABLE POLICIES
-- =====================
-- Everyone can read vendor data (for discovery)
CREATE POLICY "vendors_select_all"
ON public.vendors FOR SELECT
USING (true);

-- Only vendor owners or service role can update
CREATE POLICY "vendors_update_own"
ON public.vendors FOR UPDATE
USING (
    auth.uid()::text = (SELECT clerk_id FROM users WHERE id = vendors.user_id)
    OR auth.jwt() ->> 'role' = 'service_role'
);

-- Service role handles insert/delete
CREATE POLICY "vendors_insert_service"
ON public.vendors FOR INSERT
WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

CREATE POLICY "vendors_delete_service"
ON public.vendors FOR DELETE
USING (auth.jwt() ->> 'role' = 'service_role');

-- =====================
-- MENU_ITEMS TABLE POLICIES
-- =====================
-- Everyone can read menu items (for customer menu view)
CREATE POLICY "menu_items_select_all"
ON public.menu_items FOR SELECT
USING (true);

-- Only vendor owners can modify their menu
CREATE POLICY "menu_items_modify_vendor"
ON public.menu_items FOR ALL
USING (
    auth.uid()::text = (
        SELECT u.clerk_id FROM users u 
        JOIN vendors v ON v.user_id = u.id 
        WHERE v.id = menu_items.vendor_id
    )
    OR auth.jwt() ->> 'role' = 'service_role'
);

-- =====================
-- ORDERS TABLE POLICIES
-- =====================
-- Customers can see their own orders
CREATE POLICY "orders_select_customer"
ON public.orders FOR SELECT
USING (
    auth.uid()::text = (SELECT clerk_id FROM users WHERE id = orders.customer_id)
    OR auth.uid()::text = (
        SELECT u.clerk_id FROM users u 
        JOIN vendors v ON v.user_id = u.id 
        WHERE v.id = orders.vendor_id
    )
    OR auth.jwt() ->> 'role' = 'service_role'
);

-- Customers can insert orders
CREATE POLICY "orders_insert_customer"
ON public.orders FOR INSERT
WITH CHECK (
    auth.uid()::text = (SELECT clerk_id FROM users WHERE id = customer_id)
    OR auth.jwt() ->> 'role' = 'service_role'
);

-- Both customer and vendor can update orders (for status changes)
CREATE POLICY "orders_update_stakeholders"
ON public.orders FOR UPDATE
USING (
    auth.uid()::text = (SELECT clerk_id FROM users WHERE id = orders.customer_id)
    OR auth.uid()::text = (
        SELECT u.clerk_id FROM users u 
        JOIN vendors v ON v.user_id = u.id 
        WHERE v.id = orders.vendor_id
    )
    OR auth.jwt() ->> 'role' = 'service_role'
);

-- =====================
-- ORDER_ITEMS TABLE POLICIES
-- =====================
-- Access follows order access
CREATE POLICY "order_items_select"
ON public.order_items FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM orders o 
        WHERE o.id = order_items.order_id
        AND (
            auth.uid()::text = (SELECT clerk_id FROM users WHERE id = o.customer_id)
            OR auth.uid()::text = (
                SELECT u.clerk_id FROM users u 
                JOIN vendors v ON v.user_id = u.id 
                WHERE v.id = o.vendor_id
            )
        )
    )
    OR auth.jwt() ->> 'role' = 'service_role'
);

CREATE POLICY "order_items_insert"
ON public.order_items FOR INSERT
WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

-- =====================
-- NOTIFICATIONS TABLE POLICIES
-- =====================
-- Users can only see their own notifications
CREATE POLICY "notifications_select_own"
ON public.notifications FOR SELECT
USING (
    auth.uid()::text = (SELECT clerk_id FROM users WHERE id = notifications.user_id)
    OR auth.jwt() ->> 'role' = 'service_role'
);

-- Users can update their own notifications (mark as read)
CREATE POLICY "notifications_update_own"
ON public.notifications FOR UPDATE
USING (
    auth.uid()::text = (SELECT clerk_id FROM users WHERE id = notifications.user_id)
    OR auth.jwt() ->> 'role' = 'service_role'
);

-- Only service role can insert/delete
CREATE POLICY "notifications_insert_service"
ON public.notifications FOR INSERT
WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

CREATE POLICY "notifications_delete_service"
ON public.notifications FOR DELETE
USING (auth.jwt() ->> 'role' = 'service_role');

-- =====================
-- VENDOR_AVAILABILITY TABLE POLICIES
-- =====================
-- Everyone can read availability
CREATE POLICY "vendor_availability_select_all"
ON public.vendor_availability FOR SELECT
USING (true);

-- Only vendor owners can modify their availability
CREATE POLICY "vendor_availability_modify"
ON public.vendor_availability FOR ALL
USING (
    auth.uid()::text = (
        SELECT u.clerk_id FROM users u 
        JOIN vendors v ON v.user_id = u.id 
        WHERE v.id = vendor_availability.vendor_id
    )
    OR auth.jwt() ->> 'role' = 'service_role'
);

-- =====================
-- NOTIFICATION_PREFERENCES TABLE POLICIES
-- =====================
-- Users can only access their own preferences
CREATE POLICY "notification_preferences_own"
ON public.notification_preferences FOR ALL
USING (
    auth.uid()::text = (SELECT clerk_id FROM users WHERE id = notification_preferences.user_id)
    OR auth.jwt() ->> 'role' = 'service_role'
);

-- =====================
-- PUSH_SUBSCRIPTIONS TABLE POLICIES
-- =====================
-- Users can only access their own subscriptions
CREATE POLICY "push_subscriptions_own"
ON public.push_subscriptions FOR ALL
USING (
    auth.uid()::text = (SELECT clerk_id FROM users WHERE id = push_subscriptions.user_id)
    OR auth.jwt() ->> 'role' = 'service_role'
);

-- =====================
-- PASSWORD_RESET_TOKENS TABLE POLICIES
-- =====================
-- Only service role should access this table (sensitive)
CREATE POLICY "password_reset_tokens_service_only"
ON public.password_reset_tokens FOR ALL
USING (auth.jwt() ->> 'role' = 'service_role');

-- =====================
-- CUSTOMER_PROFILES TABLE POLICIES
-- =====================
-- Users can see their own profile
CREATE POLICY "customer_profiles_own"
ON public.customer_profiles FOR SELECT
USING (
    auth.uid()::text = (SELECT clerk_id FROM users WHERE id = customer_profiles.user_id)
    OR auth.jwt() ->> 'role' = 'service_role'
);

-- Vendors can see profiles of customers who have a default_vendor set to them
CREATE POLICY "customer_profiles_vendor"
ON public.customer_profiles FOR SELECT
USING (
    auth.uid()::text = (
        SELECT u.clerk_id FROM users u 
        JOIN vendors v ON v.user_id = u.id 
        WHERE v.id = customer_profiles.default_vendor_id
    )
);

-- Users can modify their own profile
CREATE POLICY "customer_profiles_update_own"
ON public.customer_profiles FOR UPDATE
USING (
    auth.uid()::text = (SELECT clerk_id FROM users WHERE id = customer_profiles.user_id)
    OR auth.jwt() ->> 'role' = 'service_role'
);

-- Service role handles insert/delete
CREATE POLICY "customer_profiles_insert_service"
ON public.customer_profiles FOR INSERT
WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

-- =====================
-- SCHEDULED_NOTIFICATIONS TABLE POLICIES
-- =====================
-- Only vendors can access their own scheduled notifications
CREATE POLICY "scheduled_notifications_vendor"
ON public.scheduled_notifications FOR ALL
USING (
    auth.uid()::text = (
        SELECT u.clerk_id FROM users u 
        JOIN vendors v ON v.user_id = u.id 
        WHERE v.id = scheduled_notifications.vendor_id
    )
    OR auth.jwt() ->> 'role' = 'service_role'
);

-- ============================================================================
-- PART 4: REMOVE UNUSED INDEXES
-- ============================================================================
-- Based on Supabase Performance Advisor, these indexes are not being used.
-- Removing them will improve write performance and reduce storage.

-- Note: We keep the primary key indexes and essential foreign key indexes
-- Only drop indexes that are truly unused based on query patterns

-- Remove duplicate/unused indexes on customer_profiles
DROP INDEX IF EXISTS idx_customer_profiles_user_id;
-- Keep the unique constraint index on user_id

-- Remove unused individual column indexes on menu_items (composite index is better)
DROP INDEX IF EXISTS idx_menu_items_vendor_id;
DROP INDEX IF EXISTS idx_menu_items_is_available;
-- Keep ix_menu_items_vendor_available composite index

-- Remove unused indexes on notification_preferences
DROP INDEX IF EXISTS idx_notification_preferences_user_id;

-- Remove duplicate/unused indexes on notifications
DROP INDEX IF EXISTS idx_notifications_user_id;
DROP INDEX IF EXISTS idx_notifications_created_at;
-- Keep composite indexes which are more efficient

-- Remove unused individual indexes on order_items
DROP INDEX IF EXISTS idx_order_items_order_id;
DROP INDEX IF EXISTS idx_order_items_menu_item_id;

-- Remove redundant order indexes (composite indexes are better)
DROP INDEX IF EXISTS idx_orders_vendor_id;
DROP INDEX IF EXISTS idx_orders_customer_id;
DROP INDEX IF EXISTS idx_orders_status;
DROP INDEX IF EXISTS idx_orders_order_date;
DROP INDEX IF EXISTS idx_orders_customer_vendor;
-- Keep essential composite indexes: idx_orders_vendor_date, idx_orders_customer_vendor_status

-- Remove unused password_reset_tokens indexes
DROP INDEX IF EXISTS idx_password_reset_tokens_user_id;
DROP INDEX IF EXISTS idx_password_reset_tokens_expires_at;
DROP INDEX IF EXISTS idx_password_reset_tokens_used;
-- Keep idx_password_reset_tokens_token for lookups

-- Remove unused push_subscriptions index
DROP INDEX IF EXISTS idx_push_subscriptions_user_id;

-- Remove duplicate users indexes
DROP INDEX IF EXISTS ix_users_clerk_id;
DROP INDEX IF EXISTS ix_users_phone;
DROP INDEX IF EXISTS ix_users_email;
-- The unique constraint indexes still exist

-- Remove vendor_availability duplicates
DROP INDEX IF EXISTS idx_vendor_availability_vendor_id;
DROP INDEX IF EXISTS idx_vendor_availability_date;
-- Keep the composite ix_vendor_availability_vendor_date

-- Remove unused vendor indexes
DROP INDEX IF EXISTS idx_vendors_user_id;
DROP INDEX IF EXISTS idx_vendors_is_active;
-- Keep the GIN index for service_areas

-- ============================================================================
-- PART 5: ADD MISSING FOREIGN KEY INDEX
-- ============================================================================
-- The orders table is missing an index on the foreign key for efficient joins

-- Create index for orders -> vendor join operations if not exists
CREATE INDEX IF NOT EXISTS idx_orders_vendor_id_fk 
ON orders(vendor_id);

-- ============================================================================
-- PART 6: ANALYZE TABLES FOR QUERY OPTIMIZATION
-- ============================================================================
-- Update statistics after index changes

ANALYZE users;
ANALYZE vendors;
ANALYZE menu_items;
ANALYZE customer_profiles;
ANALYZE orders;
ANALYZE order_items;
ANALYZE notifications;
ANALYZE vendor_availability;
ANALYZE notification_preferences;
ANALYZE push_subscriptions;
ANALYZE password_reset_tokens;
ANALYZE scheduled_notifications;

-- ============================================================================
-- VERIFICATION
-- ============================================================================

-- Check that RLS is enabled on all tables
SELECT 
    schemaname,
    tablename,
    rowsecurity
FROM pg_tables 
WHERE schemaname = 'public'
ORDER BY tablename;

-- Check existing policies
SELECT 
    schemaname,
    tablename,
    policyname,
    cmd
FROM pg_policies 
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- Check existing indexes
SELECT 
    tablename,
    indexname,
    indexdef
FROM pg_indexes 
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- Verify fcm_token column exists
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_name = 'push_subscriptions'
ORDER BY ordinal_position;

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================
