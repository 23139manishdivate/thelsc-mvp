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

export const API_URL = getApiUrl();

// Create axios instance
const apiClient: AxiosInstance = axios.create({
    baseURL: API_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Request interceptor to add JWT token
apiClient.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('access_token');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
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
            // Token expired or invalid
            if (typeof window !== 'undefined') {
                localStorage.removeItem('access_token');
                localStorage.removeItem('user');
                localStorage.removeItem('role');
                window.location.href = '/login';
            }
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
};

export default api;
