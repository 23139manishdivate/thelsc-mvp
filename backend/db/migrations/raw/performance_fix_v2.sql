-- ============================================================================
-- PERFORMANCE FIX V2: Missing Indexes for Vendor Availability
-- ============================================================================
-- The previous index script missed a critical index for vendor availability lookups.
-- This causes full table scans on `vendor_availability` during discovery.
-- ============================================================================
-- Critical for vendor discovery: (vendor_id + date)
-- This allows fetching availability for a specific vendor on a specific day instantly.
CREATE INDEX IF NOT EXISTS idx_vendor_availability_lookup ON vendor_availability(vendor_id, date);
-- Ensure GIN index is explicitly created if missed
CREATE INDEX IF NOT EXISTS idx_vendors_service_areas_gin ON vendors USING GIN(service_areas);
-- Analyze to update query planner immediately
ANALYZE vendor_availability;
ANALYZE vendors;