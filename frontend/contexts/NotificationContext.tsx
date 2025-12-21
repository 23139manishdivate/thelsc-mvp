'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from './AuthContext';
import type { Notification, NotificationType } from '@/lib/types';

// Poll interval for unread count (15 seconds)
const POLL_INTERVAL = 15000;

// Critical notification types that persist until dismissed
const CRITICAL_TYPES: NotificationType[] = [
    'order_cancelled_by_vendor',
    'new_order',
    'vendor_unavailable_lunch',
    'vendor_unavailable_dinner',
    'vendor_unavailable_full_day',
];

interface NotificationContextType {
    notifications: Notification[];
    unreadCount: number;
    isLoading: boolean;
    fetchNotifications: () => Promise<void>;
    fetchUnreadCount: () => Promise<void>;
    markAsRead: (id: string) => Promise<void>;
    markAllAsRead: () => Promise<void>;
    clearNotifications: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: ReactNode }) {
    const { isAuthenticated, token } = useAuth();
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    const previousUnreadCountRef = useRef<number>(0);
    const isFirstFetchRef = useRef(true);

    // Fetch unread count (lightweight polling)
    const fetchUnreadCount = useCallback(async () => {
        if (!isAuthenticated || !token) return;

        try {
            const response = await api.notifications.getUnreadCount();
            const newCount = response.count;

            // Check if we have new notifications (count increased)
            if (!isFirstFetchRef.current && newCount > previousUnreadCountRef.current) {
                // Fetch the latest notification to show as toast
                const latestNotifications = await api.notifications.getAll(1, true);
                if (latestNotifications.length > 0) {
                    showNotificationToast(latestNotifications[0]);
                }
            }

            previousUnreadCountRef.current = newCount;
            isFirstFetchRef.current = false;
            setUnreadCount(newCount);
        } catch (error) {
            console.error('Failed to fetch unread count:', error);
        }
    }, [isAuthenticated, token]);

    // Fetch full notifications list
    const fetchNotifications = useCallback(async () => {
        if (!isAuthenticated || !token) return;

        try {
            setIsLoading(true);
            const newNotifications = await api.notifications.getAll(50, false);
            setNotifications(newNotifications);

            // Update unread count from fetched data
            const unread = newNotifications.filter(n => !n.is_read).length;
            setUnreadCount(unread);
            previousUnreadCountRef.current = unread;
        } catch (error) {
            console.error('Failed to fetch notifications:', error);
        } finally {
            setIsLoading(false);
        }
    }, [isAuthenticated, token]);

    // Show toast for new notification
    const showNotificationToast = (notification: Notification) => {
        const isCritical = CRITICAL_TYPES.includes(notification.type);
        const title = notification.title || getNotificationTitle(notification.type);

        if (isCritical) {
            // Critical notifications persist until dismissed
            toast.error(notification.message, {
                description: title,
                duration: Infinity,
                action: {
                    label: 'Dismiss',
                    onClick: () => {},
                },
            });
        } else {
            // Regular notifications auto-dismiss
            toast.info(notification.message, {
                description: title,
                duration: 5000,
            });
        }
    };

    // Get default title based on notification type
    const getNotificationTitle = (type: NotificationType): string => {
        const titles: Record<NotificationType, string> = {
            order_accepted: 'Order Accepted',
            order_delivered: 'Order Delivered',
            order_cancelled_by_vendor: 'Order Cancelled',
            new_order: 'New Order',
            order_cancelled_by_customer: 'Order Cancelled',
            vendor_unavailable_lunch: 'Vendor Unavailable',
            vendor_unavailable_dinner: 'Vendor Unavailable',
            vendor_unavailable_full_day: 'Vendor Unavailable',
            system_announcement: 'Announcement',
            welcome: 'Welcome',
            order_update: 'Order Update',
            system: 'System',
        };
        return titles[type] || 'Notification';
    };

    // Mark single notification as read
    const markAsRead = useCallback(async (id: string) => {
        try {
            await api.notifications.markAsRead(id);

            // Update local state
            setNotifications(prev =>
                prev.map(n =>
                    n.id === id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n
                )
            );
            setUnreadCount(prev => Math.max(0, prev - 1));
            previousUnreadCountRef.current = Math.max(0, previousUnreadCountRef.current - 1);
        } catch (error) {
            console.error('Failed to mark notification as read:', error);
        }
    }, []);

    // Mark all notifications as read
    const markAllAsRead = useCallback(async () => {
        try {
            await api.notifications.markAllAsRead();

            // Update local state
            const now = new Date().toISOString();
            setNotifications(prev =>
                prev.map(n => ({ ...n, is_read: true, read_at: now }))
            );
            setUnreadCount(0);
            previousUnreadCountRef.current = 0;
        } catch (error) {
            console.error('Failed to mark all notifications as read:', error);
        }
    }, []);

    // Clear notifications (for logout)
    const clearNotifications = useCallback(() => {
        setNotifications([]);
        setUnreadCount(0);
        previousUnreadCountRef.current = 0;
        isFirstFetchRef.current = true;
    }, []);

    // Poll for unread count when authenticated
    useEffect(() => {
        if (!isAuthenticated) {
            clearNotifications();
            return;
        }

        // Initial fetch
        fetchUnreadCount();

        // Set up polling
        const interval = setInterval(fetchUnreadCount, POLL_INTERVAL);

        return () => clearInterval(interval);
    }, [isAuthenticated, fetchUnreadCount, clearNotifications]);

    const value: NotificationContextType = {
        notifications,
        unreadCount,
        isLoading,
        fetchNotifications,
        fetchUnreadCount,
        markAsRead,
        markAllAsRead,
        clearNotifications,
    };

    return (
        <NotificationContext.Provider value={value}>
            {children}
        </NotificationContext.Provider>
    );
}

export function useNotifications() {
    const context = useContext(NotificationContext);
    if (context === undefined) {
        throw new Error('useNotifications must be used within a NotificationProvider');
    }
    return context;
}







