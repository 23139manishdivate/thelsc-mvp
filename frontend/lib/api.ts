import axios, { AxiosInstance, AxiosError } from 'axios';
import type {
    RegisterRequest,
    LoginRequest,
    LoginResponse,
    RegisterVendorRequest,
    UpdateVendorProfileRequest,
    Vendor,
    CreateMenuItemRequest,
    MenuItem,
    UpdateMenuItemRequest,
    Order,
    UpdateOrderStatusRequest,
    BillingResponse,
    UpdateCustomerProfileRequest,
    CustomerProfile,
    SetDefaultVendorRequest,
    PlaceOrderRequest,
    VendorCustomer,
    VendorLockStatus,
    VendorDashboardStats,
    CustomerInsight,
    MenuMatrixItem,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    ResetPasswordRequest,
    ResetPasswordResponse,
    Notification,
    UnreadCountResponse,
    NotificationPreferences,
    NotificationPreferencesUpdate,
    VendorAvailabilityCreate,
    VendorAvailabilityResponse,
    AvailabilityChangeResponse,
    VendorWithAvailability,
    VendorCustomerDirectoryItem,
} from './types';


// Dynamically determine API URL based on the current host
const getApiUrl = (): string => {
    if (process.env.NEXT_PUBLIC_API_URL) {
        return process.env.NEXT_PUBLIC_API_URL;
    }

    // In browser environment, use the current hostname
    if (typeof window !== 'undefined') {
        const hostname = window.location.hostname;
        // If accessing via network IP, use that IP for API calls
        if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
            return `http://${hostname}:8000`;
        }
    }

    // Default to localhost for server-side rendering and local development
    return 'http://127.0.0.1:8000';
};

// Export for debugging - but don't use directly for requests
export const API_URL = getApiUrl();

// Create axios instance WITH optimized settings for performance
const apiClient: AxiosInstance = axios.create({
    headers: {
        'Content-Type': 'application/json',
        'Connection': 'keep-alive',
    },
    timeout: 15000, // 15 second timeout for all requests
    // Enable HTTP keepalive for connection reuse
});

/**
 * Token Getter Function
 * 
 * This function is called by the request interceptor to get the current auth token.
 * It's set by the AuthContext to provide Clerk's token for API requests.
 * 
 * By default, it returns null (no authentication).
 * The AuthContext sets this to use Clerk's getToken() function.
 */
let tokenGetter: (() => Promise<string | null>) | null = null;

/**
 * Set the token getter function
 * Called by AuthContext with Clerk's getToken function
 */
export const setTokenGetter = (getter: () => Promise<string | null>) => {
    tokenGetter = getter;
};

/**
 * Clear the token getter function
 * Called on logout
 */
export const clearTokenGetter = () => {
    tokenGetter = null;
};

// Request interceptor to dynamically set baseURL and add JWT token
apiClient.interceptors.request.use(
    async (config) => {
        // Dynamically compute API URL on each request (important for mobile/network access)
        config.baseURL = getApiUrl();

        // Get auth token from Clerk (via tokenGetter) if available
        if (tokenGetter) {
            try {
                const token = await tokenGetter();
                if (token) {
                    config.headers.Authorization = `Bearer ${token}`;
                }
            } catch (error) {
                console.warn('Failed to get auth token:', error);
            }
        }

        return config;
    },
    (error) => Promise.reject(error)
);

// Response interceptor for error handling
apiClient.interceptors.response.use(
    (response) => response,
    (error: AxiosError) => {
        if (error.response?.status === 401) {
            // Token expired or invalid - Clerk will handle re-authentication
            // The ClerkProvider will redirect to sign-in if needed
            console.warn('401 Unauthorized - Clerk will handle re-authentication');
        }
        // Return a rejected promise with the error object
        // This allows try/catch blocks to handle it
        return Promise.reject(error);
    }
);

// API methods

export const api = {
    // ===== Authentication =====

    register: async (data: RegisterRequest): Promise<LoginResponse> => {
        const response = await apiClient.post<LoginResponse>('/auth/register', data);
        return response.data;
    },

    login: async (data: LoginRequest): Promise<LoginResponse> => {
        const response = await apiClient.post<LoginResponse>('/auth/login', data);
        return response.data;
    },

    forgotPassword: async (data: ForgotPasswordRequest): Promise<ForgotPasswordResponse> => {
        const response = await apiClient.post<ForgotPasswordResponse>('/auth/forgot-password', data);
        return response.data;
    },

    resetPassword: async (data: ResetPasswordRequest): Promise<ResetPasswordResponse> => {
        const response = await apiClient.post<ResetPasswordResponse>('/auth/reset-password', data);
        return response.data;
    },

    registerVendor: async (data: RegisterVendorRequest): Promise<LoginResponse> => {
        const response = await apiClient.post<LoginResponse>('/auth/register-vendor', data);
        return response.data;
    },

    // ===== User Sync (Clerk) =====

    users: {
        /**
         * Sync user from Clerk to local database
         * Called after successful Clerk authentication
         */
        sync: async (data: { email: string; name: string; role: 'customer' | 'vendor'; phone?: string }): Promise<{
            id: string;
            clerk_id: string;
            email: string;
            name: string;
            phone: string | null;
            role: string;
            is_new_user: boolean;
        }> => {
            const response = await apiClient.post('/users/sync', data);
            return response.data;
        },

        /**
         * Get current user profile (Clerk authenticated)
         */
        me: async (): Promise<{
            id: string;
            clerk_id: string;
            email: string;
            name: string;
            phone: string | null;
            role: string;
        }> => {
            const response = await apiClient.get('/users/me');
            return response.data;
        },

        /**
         * Check if an email is already registered
         */
        checkEmail: async (email: string): Promise<{ exists: boolean; has_clerk_id: boolean }> => {
            const response = await apiClient.get(`/users/check-email/${encodeURIComponent(email)}`);
            return response.data;
        },
    },

    // ===== Vendor Endpoints =====

    vendor: {
        updateProfile: async (data: UpdateVendorProfileRequest): Promise<Vendor> => {
            const response = await apiClient.post<Vendor>('/vendor/profile', data);
            return response.data;
        },

        getProfile: async (): Promise<Vendor> => {
            const response = await apiClient.get<Vendor>('/vendor/profile');
            return response.data;
        },

        createMenuItem: async (data: CreateMenuItemRequest): Promise<MenuItem> => {
            const response = await apiClient.post<MenuItem>('/vendor/menu', data);
            return response.data;
        },

        getMenu: async (): Promise<MenuItem[]> => {
            const response = await apiClient.get<MenuItem[]>('/vendor/menu');
            return response.data;
        },

        updateMenuItem: async (itemId: string, data: UpdateMenuItemRequest): Promise<MenuItem> => {
            const response = await apiClient.patch<MenuItem>(`/vendor/menu/${itemId}`, data);
            return response.data;
        },

        getOrders: async (orderDate?: string, startDate?: string, endDate?: string): Promise<Order[]> => {
            const params: any = {};
            if (orderDate) params.order_date = orderDate;
            if (startDate) params.start_date = startDate;
            if (endDate) params.end_date = endDate;

            const response = await apiClient.get<Order[]>('/vendor/orders', { params });
            return response.data;
        },

        updateOrderStatus: async (orderId: string, data: UpdateOrderStatusRequest): Promise<Order> => {
            const response = await apiClient.patch<Order>(`/vendor/orders/${orderId}`, data);
            return response.data;
        },

        getBilling: async (): Promise<BillingResponse> => {
            const response = await apiClient.get<BillingResponse>('/vendor/billing');
            return response.data;
        },

        getCustomers: async (): Promise<VendorCustomer[]> => {
            const response = await apiClient.get<VendorCustomer[]>('/vendor/customers');
            return response.data;
        },

        getStats: async (startDate?: string, endDate?: string): Promise<VendorDashboardStats> => {
            const params: any = {};
            if (startDate) params.start_date = startDate;
            if (endDate) params.end_date = endDate;
            const response = await apiClient.get<VendorDashboardStats>('/vendor/stats', { params });
            return response.data;
        },

        getCustomerInsights: async (): Promise<CustomerInsight[]> => {
            const response = await apiClient.get<CustomerInsight[]>('/vendor/analytics/customers');
            return response.data;
        },

        getMenuMatrix: async (): Promise<MenuMatrixItem[]> => {
            const response = await apiClient.get<MenuMatrixItem[]>('/vendor/analytics/menu');
            return response.data;
        },

        getCustomerDirectory: async (): Promise<VendorCustomerDirectoryItem[]> => {
            const response = await apiClient.get<VendorCustomerDirectoryItem[]>('/vendor/customers/directory');
            return response.data;
        },

        getCustomerOrders: async (customerId: string): Promise<Order[]> => {
            const response = await apiClient.get<Order[]>(`/vendor/customers/${customerId}/orders`);
            return response.data;
        },

        bulkUpdateOrderStatus: async (orderIds: string[], status: 'accepted' | 'delivered'): Promise<{
            updated_count: number;
            failed_count: number;
            failed_orders: { order_id: string; reason: string }[];
        }> => {
            const response = await apiClient.post('/vendor/orders/bulk-update', {
                order_ids: orderIds,
                status: status
            });
            return response.data;
        },
    },

    // ===== Customer Endpoints =====

    customer: {
        updateProfile: async (data: UpdateCustomerProfileRequest): Promise<CustomerProfile> => {
            const response = await apiClient.post<CustomerProfile>('/customer/profile', data);
            return response.data;
        },

        getVendors: async (area?: string): Promise<Vendor[]> => {
            const params = area ? { area } : {};
            const response = await apiClient.get<Vendor[]>('/customer/vendors', { params });
            return response.data;
        },

        setDefaultVendor: async (data: SetDefaultVendorRequest): Promise<CustomerProfile> => {
            const response = await apiClient.post<CustomerProfile>('/customer/set-default', data);
            return response.data;
        },

        getDefaultVendor: async (): Promise<Vendor | null> => {
            try {
                const response = await apiClient.get<Vendor>('/customer/default-vendor');
                return response.data;
            } catch (error) {
                // If no default vendor is set, return null
                if (axios.isAxiosError(error) && error.response?.status === 404) {
                    return null;
                }
                throw error;
            }
        },

        getVendorMenu: async (vendorId: string): Promise<MenuItem[]> => {
            const response = await apiClient.get<MenuItem[]>(`/customer/menu/${vendorId}`);
            return response.data;
        },

        placeOrder: async (data: PlaceOrderRequest): Promise<Order> => {
            const response = await apiClient.post<Order>('/customer/order', data);
            return response.data;
        },

        getOrders: async (): Promise<Order[]> => {
            const response = await apiClient.get<Order[]>('/customer/orders');
            return response.data;
        },

        getBilling: async (): Promise<BillingResponse> => {
            const response = await apiClient.get<BillingResponse>('/customer/billing');
            return response.data;
        },

        cancelOrder: async (orderId: string): Promise<Order> => {
            const response = await apiClient.post<Order>(`/customer/orders/${orderId}/cancel`);
            return response.data;
        },

        getVendorLockStatus: async (): Promise<VendorLockStatus> => {
            const response = await apiClient.get<VendorLockStatus>('/customer/vendor-lock-status');
            return response.data;
        },
    },

    // ===== Notification Endpoints =====

    notifications: {
        getAll: async (limit: number = 50, unreadOnly: boolean = false): Promise<Notification[]> => {
            const params: Record<string, unknown> = { limit };
            if (unreadOnly) params.unread_only = true;
            const response = await apiClient.get<Notification[]>('/notifications/', { params });
            return response.data;
        },

        getUnreadCount: async (): Promise<UnreadCountResponse> => {
            const response = await apiClient.get<UnreadCountResponse>('/notifications/unread-count');
            return response.data;
        },

        markAsRead: async (notificationId: string): Promise<void> => {
            await apiClient.put(`/notifications/${notificationId}/read`);
        },

        markAllAsRead: async (): Promise<void> => {
            await apiClient.put('/notifications/mark-all-read');
        },

        getPreferences: async (): Promise<NotificationPreferences> => {
            const response = await apiClient.get<NotificationPreferences>('/notifications/preferences');
            return response.data;
        },

        updatePreferences: async (data: NotificationPreferencesUpdate): Promise<NotificationPreferences> => {
            const response = await apiClient.put<NotificationPreferences>('/notifications/preferences', data);
            return response.data;
        },
    },

    // ===== Push Subscription Endpoints =====

    push: {
        getVapidPublicKey: async (): Promise<{ public_key: string }> => {
            const response = await apiClient.get<{ public_key: string }>('/push/vapid-public-key');
            return response.data;
        },

        subscribe: async (subscription: { endpoint: string; keys: { p256dh: string; auth: string }; fcm_token?: string; device_type?: string }): Promise<void> => {
            await apiClient.post('/push/subscribe', subscription);
        },

        unsubscribe: async (): Promise<void> => {
            await apiClient.delete('/push/unsubscribe');
        },

        unsubscribeEndpoint: async (endpoint: string): Promise<void> => {
            await apiClient.delete(`/push/unsubscribe/${encodeURIComponent(endpoint)}`);
        },

        updateFCMToken: async (endpoint: string, fcmToken: string): Promise<void> => {
            await apiClient.patch('/push/update-fcm-token', { endpoint, fcm_token: fcmToken });
        },
    },

    // ===== Vendor Availability Endpoints =====

    availability: {
        get: async (startDate?: string, endDate?: string): Promise<VendorAvailabilityResponse[]> => {
            const params: Record<string, string> = {};
            if (startDate) params.start_date = startDate;
            if (endDate) params.end_date = endDate;
            const response = await apiClient.get<VendorAvailabilityResponse[]>('/vendor/availability', { params });
            return response.data;
        },

        set: async (data: VendorAvailabilityCreate): Promise<AvailabilityChangeResponse> => {
            const response = await apiClient.post<AvailabilityChangeResponse>('/vendor/availability', data);
            return response.data;
        },

        reset: async (date: string): Promise<void> => {
            await apiClient.delete(`/vendor/availability/${date}`);
        },
    },
};

export default api;
