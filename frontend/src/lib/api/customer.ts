/**
 * Customer API
 * 
 * Customer-specific API endpoints.
 */

import { apiClient, axios } from './client';
import type {
    Vendor,
    MenuItem,
    Order,
    CustomerProfile,
    VendorLockStatus,
    BillingResponse,
    UpdateCustomerProfileRequest,
    SetDefaultVendorRequest,
    PlaceOrderRequest,
} from '@/src/types';

export const customerApi = {
    // Profile
    updateProfile: async (data: UpdateCustomerProfileRequest): Promise<CustomerProfile> => {
        const response = await apiClient.post<CustomerProfile>('/customer/profile', data);
        return response.data;
    },

    // Vendors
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
            if (axios.isAxiosError(error) && error.response?.status === 404) {
                return null;
            }
            throw error;
        }
    },

    getVendorLockStatus: async (): Promise<VendorLockStatus> => {
        const response = await apiClient.get<VendorLockStatus>('/customer/vendor-lock-status');
        return response.data;
    },

    // Menu
    getVendorMenu: async (vendorId: string): Promise<MenuItem[]> => {
        const response = await apiClient.get<MenuItem[]>(`/customer/menu/${vendorId}`);
        return response.data;
    },

    // Orders
    placeOrder: async (data: PlaceOrderRequest): Promise<Order> => {
        const response = await apiClient.post<Order>('/customer/order', data);
        return response.data;
    },

    getOrders: async (): Promise<Order[]> => {
        const response = await apiClient.get<Order[]>('/customer/orders');
        return response.data;
    },

    cancelOrder: async (orderId: string): Promise<Order> => {
        const response = await apiClient.post<Order>(`/customer/orders/${orderId}/cancel`);
        return response.data;
    },

    // Billing
    getBilling: async (): Promise<BillingResponse> => {
        const response = await apiClient.get<BillingResponse>('/customer/billing');
        return response.data;
    },
};
