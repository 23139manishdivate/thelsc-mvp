/**
 * API Index
 * 
 * Central export point for all API modules.
 * Combines individual API modules into a unified api object
 * that matches the existing interface for easy migration.
 * 
 * Usage:
 *   // New modular imports
 *   import { vendorApi, customerApi } from '@/src/lib/api';
 * 
 *   // Or use unified api object (backward compatible)
 *   import { api } from '@/src/lib/api';
 */

// Re-export individual modules
export { apiClient, setTokenGetter, clearTokenGetter, API_URL } from './client';
export { authApi, usersApi } from './auth';
export { vendorApi } from './vendor';
export { customerApi } from './customer';
export { notificationsApi, pushApi } from './notifications';

// Import for unified api object
import { authApi, usersApi } from './auth';
import { vendorApi } from './vendor';
import { customerApi } from './customer';
import { notificationsApi, pushApi } from './notifications';

/**
 * Unified API object
 * 
 * Maintains backward compatibility with existing code that uses:
 *   import { api } from '@/lib/api';
 *   api.vendor.getOrders();
 */
export const api = {
    // Auth methods at root level (for backward compatibility)
    register: authApi.register,
    login: authApi.login,
    forgotPassword: authApi.forgotPassword,
    resetPassword: authApi.resetPassword,
    registerVendor: authApi.registerVendor,

    // Namespaced APIs
    users: usersApi,
    vendor: vendorApi,
    customer: customerApi,
    notifications: notificationsApi,
    push: pushApi,

    // Availability is part of vendor API but exposed separately for compatibility
    availability: {
        get: vendorApi.getAvailability,
        set: vendorApi.setAvailability,
        reset: vendorApi.resetAvailability,
    },
};

export default api;
