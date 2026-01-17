/**
 * Types Re-export (Backward Compatibility)
 * 
 * This file re-exports all types from the new location.
 * Allows existing imports to continue working:
 *   import { User, Order } from '@/lib/types';
 * 
 * New code should use:
 *   import { User, Order } from '@/src/types';
 */

export * from '@/src/types';
