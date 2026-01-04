/**
 * Data Caching Hooks using SWR
 * 
 * These hooks provide intelligent data caching to reduce API calls,
 * improve perceived performance, and enable instant navigation.
 * 
 * SWR (Stale-While-Revalidate) strategy:
 * 1. Return cached data immediately (if available)
 * 2. Fetch fresh data in the background
 * 3. Update cache with new data
 */

import useSWR, { SWRConfiguration } from 'swr';
import api from '@/lib/api';
import type {
    Vendor,
    MenuItem,
    Order,
    CustomerProfile,
    VendorCustomer,
    VendorDashboardStats,
    Notification,
    VendorAvailabilityResponse,
    VendorCustomerDirectoryItem,
} from '@/lib/types';

// Default SWR configuration for production optimization
const defaultConfig: SWRConfiguration = {
    revalidateOnFocus: false,      // Don't refetch when window regains focus
    revalidateOnReconnect: false,  // Don't refetch on network reconnect
    errorRetryCount: 3,            // Retry failed requests 3 times
    dedupingInterval: 10000,       // Dedupe requests within 10 seconds
    keepPreviousData: true,        // Keep showing old data while revalidating
};

// ===== Vendor Hooks =====

/**
 * Fetch and cache vendor profile
 * - Used in vendor dashboard for profile display
 * - Revalidates every 60 seconds
 */
export function useVendorProfile() {
    return useSWR<Vendor>(
        'vendor-profile',
        () => api.vendor.getProfile(),
        {
            ...defaultConfig,
            dedupingInterval: 60000, // 1 minute
        }
    );
}

/**
 * Fetch and cache vendor menu items
 * - Used in kitchen tab for menu management
 * - Revalidates every 30 seconds
 */
export function useVendorMenu() {
    return useSWR<MenuItem[]>(
        'vendor-menu',
        () => api.vendor.getMenu(),
        {
            ...defaultConfig,
            dedupingInterval: 30000, // 30 seconds
        }
    );
}

/**
 * Fetch and cache vendor orders with date filtering
 * - Used in orders tab
 * - Shorter cache due to frequent updates
 */
export function useVendorOrders(orderDate?: string, startDate?: string, endDate?: string) {
    const key = orderDate
        ? `vendor-orders-${orderDate}`
        : startDate && endDate
            ? `vendor-orders-${startDate}-${endDate}`
            : 'vendor-orders-today';

    return useSWR<Order[]>(
        key,
        () => api.vendor.getOrders(orderDate, startDate, endDate),
        {
            ...defaultConfig,
            dedupingInterval: 15000, // 15 seconds - orders update frequently
        }
    );
}

/**
 * Fetch and cache vendor dashboard statistics
 */
export function useVendorStats(startDate?: string, endDate?: string) {
    const key = startDate && endDate
        ? `vendor-stats-${startDate}-${endDate}`
        : 'vendor-stats-overall';

    return useSWR<VendorDashboardStats>(
        key,
        () => api.vendor.getStats(startDate, endDate),
        {
            ...defaultConfig,
            dedupingInterval: 60000, // 1 minute
        }
    );
}

/**
 * Fetch and cache vendor customers list
 */
export function useVendorCustomers() {
    return useSWR<VendorCustomer[]>(
        'vendor-customers',
        () => api.vendor.getCustomers(),
        {
            ...defaultConfig,
            dedupingInterval: 120000, // 2 minutes
        }
    );
}

/**
 * Fetch and cache vendor customer directory
 */
export function useVendorCustomerDirectory() {
    return useSWR<VendorCustomerDirectoryItem[]>(
        'vendor-customer-directory',
        () => api.vendor.getCustomerDirectory(),
        {
            ...defaultConfig,
            dedupingInterval: 120000, // 2 minutes
        }
    );
}

/**
 * Fetch and cache vendor availability
 */
export function useVendorAvailability(startDate?: string, endDate?: string) {
    const key = startDate && endDate
        ? `vendor-availability-${startDate}-${endDate}`
        : 'vendor-availability-current';

    return useSWR<VendorAvailabilityResponse[]>(
        key,
        () => api.availability.get(startDate, endDate),
        {
            ...defaultConfig,
            dedupingInterval: 60000, // 1 minute
        }
    );
}

// ===== Customer Hooks =====

/**
 * Fetch and cache available vendors for customer
 * - Used in vendor discovery
 * - Longer cache since vendor list doesn't change often
 */
export function useVendorList(area?: string) {
    const key = area ? `vendors-${area}` : 'vendors-all';

    return useSWR<Vendor[]>(
        key,
        () => api.customer.getVendors(area),
        {
            ...defaultConfig,
            dedupingInterval: 120000, // 2 minutes
        }
    );
}

/**
 * Fetch and cache customer's default vendor
 */
export function useDefaultVendor() {
    return useSWR<Vendor | null>(
        'customer-default-vendor',
        () => api.customer.getDefaultVendor(),
        {
            ...defaultConfig,
            dedupingInterval: 60000, // 1 minute
        }
    );
}

/**
 * Fetch and cache vendor menu for a specific vendor
 * - Used when customer views vendor menu
 */
export function useVendorMenuForCustomer(vendorId: string | null) {
    return useSWR<MenuItem[]>(
        vendorId ? `vendor-menu-${vendorId}` : null, // null key prevents fetch
        () => vendorId ? api.customer.getVendorMenu(vendorId) : Promise.resolve([]),
        {
            ...defaultConfig,
            dedupingInterval: 30000, // 30 seconds
        }
    );
}

/**
 * Fetch and cache customer orders history
 */
export function useCustomerOrders() {
    return useSWR<Order[]>(
        'customer-orders',
        () => api.customer.getOrders(),
        {
            ...defaultConfig,
            dedupingInterval: 30000, // 30 seconds
        }
    );
}

/**
 * Fetch and cache customer vendor lock status
 * - Important for order flow
 */
export function useVendorLockStatus() {
    return useSWR(
        'customer-vendor-lock-status',
        () => api.customer.getVendorLockStatus(),
        {
            ...defaultConfig,
            dedupingInterval: 30000, // 30 seconds
        }
    );
}

// ===== Notification Hooks =====

/**
 * Fetch and cache notifications
 */
export function useNotifications(limit: number = 50, unreadOnly: boolean = false) {
    const key = `notifications-${limit}-${unreadOnly}`;

    return useSWR<Notification[]>(
        key,
        () => api.notifications.getAll(limit, unreadOnly),
        {
            ...defaultConfig,
            dedupingInterval: 15000, // 15 seconds - notifications are time-sensitive
        }
    );
}

/**
 * Fetch and cache unread notification count
 * - Used for notification badge
 * - Short cache for responsiveness
 */
export function useUnreadNotificationCount() {
    return useSWR(
        'notifications-unread-count',
        () => api.notifications.getUnreadCount(),
        {
            ...defaultConfig,
            dedupingInterval: 10000, // 10 seconds
        }
    );
}

// ===== Cache Invalidation Helpers =====

import { mutate } from 'swr';

/**
 * Invalidate vendor-related caches
 * Call after vendor profile/menu updates
 */
export async function invalidateVendorCache() {
    await Promise.all([
        mutate('vendor-profile'),
        mutate('vendor-menu'),
        mutate(key => typeof key === 'string' && key.startsWith('vendor-orders-'), undefined, { revalidate: true }),
        mutate('vendor-stats-overall'),
        mutate('vendor-customers'),
        mutate('vendor-customer-directory'),
    ]);
}

/**
 * Invalidate customer-related caches
 * Call after order placement
 */
export async function invalidateCustomerCache() {
    await Promise.all([
        mutate('customer-orders'),
        mutate('customer-default-vendor'),
        mutate('customer-vendor-lock-status'),
        mutate(key => typeof key === 'string' && key.startsWith('vendors-'), undefined, { revalidate: true }),
    ]);
}

/**
 * Invalidate notification caches
 * Call after reading notifications
 */
export async function invalidateNotificationCache() {
    await Promise.all([
        mutate('notifications-unread-count'),
        mutate(key => typeof key === 'string' && key.startsWith('notifications-'), undefined, { revalidate: true }),
    ]);
}

/**
 * Invalidate all caches
 * Call on logout
 */
export async function invalidateAllCache() {
    await Promise.all([
        invalidateVendorCache(),
        invalidateCustomerCache(),
        invalidateNotificationCache(),
    ]);
}
