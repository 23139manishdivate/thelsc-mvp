-- ============================================================================
-- RESTRICTIVE RLS POLICIES - Fixes Security Advisor Warnings
-- ============================================================================
-- This replaces the permissive "allow_all" policies with proper restrictions
-- 
-- NOTE: Your backend uses postgres role which BYPASSES RLS, so these policies
-- only affect direct Supabase client access (anon/authenticated keys)
-- ============================================================================

-- ============================================================================
-- STEP 1: Drop existing permissive policies
-- ============================================================================

DROP POLICY IF EXISTS "allow_all_vendors" ON public.vendors;
DROP POLICY IF EXISTS "allow_all_menu_items" ON public.menu_items;
DROP POLICY IF EXISTS "allow_all_orders" ON public.orders;
DROP POLICY IF EXISTS "allow_all_order_items" ON public.order_items;
DROP POLICY IF EXISTS "allow_all_notifications" ON public.notifications;
DROP POLICY IF EXISTS "allow_all_vendor_availability" ON public.vendor_availability;
DROP POLICY IF EXISTS "allow_all_notification_preferences" ON public.notification_preferences;
DROP POLICY IF EXISTS "allow_all_push_subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "allow_all_password_reset_tokens" ON public.password_reset_tokens;
DROP POLICY IF EXISTS "allow_all_customer_profiles" ON public.customer_profiles;

-- ============================================================================
-- STEP 2: Create proper restrictive policies
-- ============================================================================

-- VENDORS: Public read, no direct write
CREATE POLICY "vendors_select" ON public.vendors 
FOR SELECT USING (true);  -- Public read is OK (discovery)

CREATE POLICY "vendors_insert" ON public.vendors 
FOR INSERT WITH CHECK (false);  -- No direct insert

CREATE POLICY "vendors_update" ON public.vendors 
FOR UPDATE USING (false) WITH CHECK (false);  -- No direct update

CREATE POLICY "vendors_delete" ON public.vendors 
FOR DELETE USING (false);  -- No direct delete

-- MENU_ITEMS: Public read, no direct write
CREATE POLICY "menu_items_select" ON public.menu_items 
FOR SELECT USING (is_available = true);  -- Only show available items

CREATE POLICY "menu_items_insert" ON public.menu_items 
FOR INSERT WITH CHECK (false);

CREATE POLICY "menu_items_update" ON public.menu_items 
FOR UPDATE USING (false) WITH CHECK (false);

CREATE POLICY "menu_items_delete" ON public.menu_items 
FOR DELETE USING (false);

-- ORDERS: No direct access (protected data)
CREATE POLICY "orders_select" ON public.orders 
FOR SELECT USING (false);

CREATE POLICY "orders_insert" ON public.orders 
FOR INSERT WITH CHECK (false);

CREATE POLICY "orders_update" ON public.orders 
FOR UPDATE USING (false) WITH CHECK (false);

CREATE POLICY "orders_delete" ON public.orders 
FOR DELETE USING (false);

-- ORDER_ITEMS: No direct access
CREATE POLICY "order_items_select" ON public.order_items 
FOR SELECT USING (false);

CREATE POLICY "order_items_insert" ON public.order_items 
FOR INSERT WITH CHECK (false);

CREATE POLICY "order_items_update" ON public.order_items 
FOR UPDATE USING (false) WITH CHECK (false);

CREATE POLICY "order_items_delete" ON public.order_items 
FOR DELETE USING (false);

-- NOTIFICATIONS: No direct access
CREATE POLICY "notifications_select" ON public.notifications 
FOR SELECT USING (false);

CREATE POLICY "notifications_insert" ON public.notifications 
FOR INSERT WITH CHECK (false);

CREATE POLICY "notifications_update" ON public.notifications 
FOR UPDATE USING (false) WITH CHECK (false);

CREATE POLICY "notifications_delete" ON public.notifications 
FOR DELETE USING (false);

-- VENDOR_AVAILABILITY: Public read, no write
CREATE POLICY "vendor_availability_select" ON public.vendor_availability 
FOR SELECT USING (true);  -- Public needs to see availability

CREATE POLICY "vendor_availability_insert" ON public.vendor_availability 
FOR INSERT WITH CHECK (false);

CREATE POLICY "vendor_availability_update" ON public.vendor_availability 
FOR UPDATE USING (false) WITH CHECK (false);

CREATE POLICY "vendor_availability_delete" ON public.vendor_availability 
FOR DELETE USING (false);

-- NOTIFICATION_PREFERENCES: No direct access
CREATE POLICY "notification_preferences_select" ON public.notification_preferences 
FOR SELECT USING (false);

CREATE POLICY "notification_preferences_insert" ON public.notification_preferences 
FOR INSERT WITH CHECK (false);

CREATE POLICY "notification_preferences_update" ON public.notification_preferences 
FOR UPDATE USING (false) WITH CHECK (false);

CREATE POLICY "notification_preferences_delete" ON public.notification_preferences 
FOR DELETE USING (false);

-- PUSH_SUBSCRIPTIONS: No direct access
CREATE POLICY "push_subscriptions_select" ON public.push_subscriptions 
FOR SELECT USING (false);

CREATE POLICY "push_subscriptions_insert" ON public.push_subscriptions 
FOR INSERT WITH CHECK (false);

CREATE POLICY "push_subscriptions_update" ON public.push_subscriptions 
FOR UPDATE USING (false) WITH CHECK (false);

CREATE POLICY "push_subscriptions_delete" ON public.push_subscriptions 
FOR DELETE USING (false);

-- PASSWORD_RESET_TOKENS: No direct access (sensitive!)
CREATE POLICY "password_reset_tokens_select" ON public.password_reset_tokens 
FOR SELECT USING (false);

CREATE POLICY "password_reset_tokens_insert" ON public.password_reset_tokens 
FOR INSERT WITH CHECK (false);

CREATE POLICY "password_reset_tokens_update" ON public.password_reset_tokens 
FOR UPDATE USING (false) WITH CHECK (false);

CREATE POLICY "password_reset_tokens_delete" ON public.password_reset_tokens 
FOR DELETE USING (false);

-- CUSTOMER_PROFILES: No direct access
CREATE POLICY "customer_profiles_select" ON public.customer_profiles 
FOR SELECT USING (false);

CREATE POLICY "customer_profiles_insert" ON public.customer_profiles 
FOR INSERT WITH CHECK (false);

CREATE POLICY "customer_profiles_update" ON public.customer_profiles 
FOR UPDATE USING (false) WITH CHECK (false);

CREATE POLICY "customer_profiles_delete" ON public.customer_profiles 
FOR DELETE USING (false);

-- ============================================================================
-- VERIFICATION
-- ============================================================================

SELECT tablename, policyname, cmd, permissive
FROM pg_policies 
WHERE schemaname = 'public'
ORDER BY tablename, policyname;
