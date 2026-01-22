-- ============================================================================
-- USERS TABLE FIX - Special handling for timeout issues
-- ============================================================================
-- This script is for fixing the users table RLS and policy
-- Run via DIRECT database connection (not pooler) or psql CLI
-- 
-- Connection: postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres
-- ============================================================================

-- Option 1: Set a very long timeout and try
SET statement_timeout = '300s';
SET lock_timeout = '60s';
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all_users" ON public.users FOR ALL USING (true) WITH CHECK (true);

-- Option 2: If above fails, check for locks first
-- SELECT pid, usename, query, state, wait_event_type 
-- FROM pg_stat_activity 
-- WHERE query ILIKE '%users%';

-- Option 3: Kill ALL non-essential connections then immediately run RLS
-- SELECT pg_terminate_backend(pid) FROM pg_stat_activity 
-- WHERE pid != pg_backend_pid() AND datname = current_database();
-- ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- ALTERNATIVE: Contact Supabase Support
-- ============================================================================
-- If nothing works, this is likely a Supabase infrastructure issue.
-- Open a support ticket at: https://supabase.com/dashboard/support
-- 
-- Explain:
-- - ALTER TABLE public.users ENABLE ROW LEVEL SECURITY times out
-- - All other tables work fine
-- - Tried: SET statement_timeout, killing connections, manual UI, SQL Editor
-- ============================================================================
