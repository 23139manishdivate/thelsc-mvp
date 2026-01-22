-- ============================================================================
-- PERFORMANCE FIX: Remove Unused Indexes & Optimize
-- ============================================================================
-- Run this in Supabase SQL Editor to improve database performance
-- 
-- IMPORTANT:
-- - Unused indexes slow down INSERT/UPDATE/DELETE operations
-- - They consume storage space unnecessarily
-- - The Performance Advisor in Supabase identified these as unused
-- ============================================================================

-- ============================================================================
-- STEP 1: View Current Indexes and Their Usage Stats
-- ============================================================================
-- Run this first to see what indexes exist and their usage

SELECT 
    schemaname,
    relname as table_name,
    indexrelname as index_name,
    idx_scan as times_used,
    idx_tup_read as rows_read,
    pg_size_pretty(pg_relation_size(indexrelid)) as index_size
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
ORDER BY idx_scan ASC, pg_relation_size(indexrelid) DESC;

-- ============================================================================
-- STEP 2: Drop Unused Indexes
-- ============================================================================
-- Based on Supabase Performance Advisor recommendations

-- CUSTOMER_PROFILES - Remove redundant user_id index (unique constraint has index)
DROP INDEX IF EXISTS idx_customer_profiles_user_id;
DROP INDEX IF EXISTS ix_customer_profiles_user_id;

-- MENU_ITEMS - Remove individual indexes, keep composite
DROP INDEX IF EXISTS idx_menu_items_vendor_id;
DROP INDEX IF EXISTS idx_menu_items_is_available;
DROP INDEX IF EXISTS ix_menu_items_vendor_id;
DROP INDEX IF EXISTS ix_menu_items_is_available;

-- NOTIFICATION_PREFERENCES - Remove if unique constraint already has index
DROP INDEX IF EXISTS idx_notification_preferences_user_id;
DROP INDEX IF EXISTS ix_notification_preferences_user_id;

-- NOTIFICATIONS - Remove redundant single-column indexes
DROP INDEX IF EXISTS idx_notifications_user_id;
DROP INDEX IF EXISTS idx_notifications_created_at;
DROP INDEX IF EXISTS ix_notifications_user_id;

-- ORDER_ITEMS - Remove redundant indexes
DROP INDEX IF EXISTS idx_order_items_order_id;
DROP INDEX IF EXISTS idx_order_items_menu_item_id;
DROP INDEX IF EXISTS ix_order_items_order_id;
DROP INDEX IF EXISTS ix_order_items_menu_item_id;

-- ORDERS - Remove redundant single-column indexes (keep composites)
DROP INDEX IF EXISTS idx_orders_vendor_id;
DROP INDEX IF EXISTS idx_orders_customer_id;
DROP INDEX IF EXISTS idx_orders_status;
DROP INDEX IF EXISTS idx_orders_order_date;
DROP INDEX IF EXISTS idx_orders_customer_vendor;
DROP INDEX IF EXISTS ix_orders_vendor_id;
DROP INDEX IF EXISTS ix_orders_customer_id;
DROP INDEX IF EXISTS ix_orders_status;
DROP INDEX IF EXISTS ix_orders_order_date;

-- PASSWORD_RESET_TOKENS - Remove unused indexes, keep token lookup
DROP INDEX IF EXISTS idx_password_reset_tokens_user_id;
DROP INDEX IF EXISTS idx_password_reset_tokens_expires_at;
DROP INDEX IF EXISTS idx_password_reset_tokens_used;
DROP INDEX IF EXISTS ix_password_reset_tokens_user_id;

-- PUSH_SUBSCRIPTIONS - Remove redundant user_id index
DROP INDEX IF EXISTS idx_push_subscriptions_user_id;
DROP INDEX IF EXISTS ix_push_subscriptions_user_id;

-- USERS - Remove if unique constraint already provides index
DROP INDEX IF EXISTS ix_users_clerk_id;
DROP INDEX IF EXISTS ix_users_phone;
DROP INDEX IF EXISTS ix_users_email;

-- VENDOR_AVAILABILITY - Remove individual indexes, keep composite
DROP INDEX IF EXISTS idx_vendor_availability_vendor_id;
DROP INDEX IF EXISTS idx_vendor_availability_date;
DROP INDEX IF EXISTS ix_vendor_availability_vendor_id;
DROP INDEX IF EXISTS ix_vendor_availability_date;

-- VENDORS - Remove redundant indexes
DROP INDEX IF EXISTS idx_vendors_user_id;
DROP INDEX IF EXISTS idx_vendors_is_active;
DROP INDEX IF EXISTS ix_vendors_user_id;
DROP INDEX IF EXISTS ix_vendors_is_active;

-- ============================================================================
-- STEP 3: Ensure Essential Composite Indexes Exist
-- ============================================================================
-- These indexes are actually used and important for performance

-- Orders: Vendor + Date (heavy use in vendor dashboard)
CREATE INDEX IF NOT EXISTS idx_orders_vendor_date 
ON orders(vendor_id, order_date DESC);

-- Orders: Customer + Vendor + Status (billing queries)
CREATE INDEX IF NOT EXISTS idx_orders_customer_vendor_status 
ON orders(customer_id, vendor_id, status);

-- Menu Items: Vendor + Available (menu display)
CREATE INDEX IF NOT EXISTS idx_menu_items_vendor_available 
ON menu_items(vendor_id, is_available);

-- Notifications: User + Created (notification list)
CREATE INDEX IF NOT EXISTS idx_notifications_user_created 
ON notifications(user_id, created_at DESC);

-- Vendor Availability: Vendor + Date (availability check)
CREATE INDEX IF NOT EXISTS idx_vendor_availability_vendor_date 
ON vendor_availability(vendor_id, date);

-- Vendors: Service Areas GIN index (vendor discovery)
CREATE INDEX IF NOT EXISTS idx_vendors_service_areas 
ON vendors USING GIN(service_areas);

-- ============================================================================
-- STEP 4: Add Missing Foreign Key Index
-- ============================================================================
-- Unindexed foreign keys can cause slow joins

-- Orders has foreign key to vendors that needs index
CREATE INDEX IF NOT EXISTS idx_orders_vendor_fk 
ON orders(vendor_id);

-- ============================================================================
-- STEP 5: Update Table Statistics
-- ============================================================================
-- Run ANALYZE to help the query planner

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

-- ============================================================================
-- STEP 6: Verify Results
-- ============================================================================

-- Check remaining indexes
SELECT 
    tablename,
    indexname,
    indexdef
FROM pg_indexes 
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- Check table sizes
SELECT
    relname as table_name,
    pg_size_pretty(pg_total_relation_size(relid)) as total_size,
    pg_size_pretty(pg_relation_size(relid)) as table_size,
    pg_size_pretty(pg_total_relation_size(relid) - pg_relation_size(relid)) as index_size
FROM pg_catalog.pg_statio_user_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(relid) DESC;

-- ============================================================================
-- END
-- ============================================================================
