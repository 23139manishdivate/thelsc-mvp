/**
 * API Re-export (Backward Compatibility)
 * 
 * This file re-exports the API from the new location.
 * Allows existing imports to continue working:
 *   import { api } from '@/lib/api';
 * 
 * New code should use:
 *   import { api, vendorApi, customerApi } from '@/src/lib/api';
 */

export * from '@/src/lib/api';
export { default } from '@/src/lib/api';
