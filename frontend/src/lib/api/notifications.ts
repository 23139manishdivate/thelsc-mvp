/**
 * Notifications API
 * 
 * Notification and push subscription endpoints.
 */

import { apiClient } from './client';
import type {
    Notification,
    UnreadCountResponse,
    NotificationPreferences,
    NotificationPreferencesUpdate,
} from '@/src/types';

export const notificationsApi = {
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
};

export const pushApi = {
    getVapidPublicKey: async (): Promise<{ public_key: string }> => {
        const response = await apiClient.get<{ public_key: string }>('/push/vapid-public-key');
        return response.data;
    },

    subscribe: async (subscription: {
        endpoint: string;
        keys: { p256dh: string; auth: string };
        fcm_token?: string;
        device_type?: string
    }): Promise<void> => {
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
};
