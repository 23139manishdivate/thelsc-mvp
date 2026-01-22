-- ============================================================================
-- RLS POLICIES ONLY (No ALTER TABLE statements - RLS already enabled manually)
-- ============================================================================
-- Run this in Supabase SQL Editor
-- NOTE: Users table is EXCLUDED due to timeout issues
-- ============================================================================

-- Create policies for all tables (except users which has timeout issues)
CREATE POLICY "allow_all_vendors" ON public.vendors FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_menu_items" ON public.menu_items FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_orders" ON public.orders FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_order_items" ON public.order_items FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_notifications" ON public.notifications FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_vendor_availability" ON public.vendor_availability FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_notification_preferences" ON public.notification_preferences FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_push_subscriptions" ON public.push_subscriptions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_password_reset_tokens" ON public.password_reset_tokens FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_customer_profiles" ON public.customer_profiles FOR ALL USING (true) WITH CHECK (true);

-- Verify policies were created
SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename;
