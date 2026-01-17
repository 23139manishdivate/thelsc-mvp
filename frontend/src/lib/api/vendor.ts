/**
 * Vendor API
 * 
 * Vendor-specific API endpoints.
 */

import { apiClient } from './client';
import type {
    Vendor,
    MenuItem,
    Order,
    VendorCustomer,
    VendorCustomerDirectoryItem,
    VendorDashboardStats,
    CustomerInsight,
    MenuMatrixItem,
    VendorAvailabilityResponse,
    AvailabilityChangeResponse,
    UpdateVendorProfileRequest,
    CreateMenuItemRequest,
    UpdateMenuItemRequest,
    UpdateOrderStatusRequest,
    VendorAvailabilityCreate,
    BillingResponse,
} from '@/src/types';

export const vendorApi = {
    // Profile
    updateProfile: async (data: UpdateVendorProfileRequest): Promise<Vendor> => {
        const response = await apiClient.post<Vendor>('/vendor/profile', data);
        return response.data;
    },

    getProfile: async (): Promise<Vendor> => {
        const response = await apiClient.get<Vendor>('/vendor/profile');
        return response.data;
    },

    // Menu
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

    // Orders
    getOrders: async (orderDate?: string, startDate?: string, endDate?: string): Promise<Order[]> => {
        const params: Record<string, string> = {};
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

    bulkUpdateOrderStatus: async (
        orderIds: string[],
        status: 'accepted' | 'delivered'
    ): Promise<{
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

    // Billing
    getBilling: async (): Promise<BillingResponse> => {
        const response = await apiClient.get<BillingResponse>('/vendor/billing');
        return response.data;
    },

    // Customers
    getCustomers: async (): Promise<VendorCustomer[]> => {
        const response = await apiClient.get<VendorCustomer[]>('/vendor/customers');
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

    // Analytics
    getStats: async (startDate?: string, endDate?: string): Promise<VendorDashboardStats> => {
        const params: Record<string, string> = {};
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

    // Availability
    getAvailability: async (startDate?: string, endDate?: string): Promise<VendorAvailabilityResponse[]> => {
        const params: Record<string, string> = {};
        if (startDate) params.start_date = startDate;
        if (endDate) params.end_date = endDate;
        const response = await apiClient.get<VendorAvailabilityResponse[]>('/vendor/availability', { params });
        return response.data;
    },

    setAvailability: async (data: VendorAvailabilityCreate): Promise<AvailabilityChangeResponse> => {
        const response = await apiClient.post<AvailabilityChangeResponse>('/vendor/availability', data);
        return response.data;
    },

    resetAvailability: async (date: string): Promise<void> => {
        await apiClient.delete(`/vendor/availability/${date}`);
    },
};
