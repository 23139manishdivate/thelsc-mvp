'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from './AuthContext';
import { realtimeManager, ConnectionState } from '@/lib/realtime';
import type { Notification, NotificationType } from '@/lib/types';

// Poll interval as fallback when SSE is disconnected (5 seconds for faster updates)
const FALLBACK_POLL_INTERVAL = 5000;

// Critical notification types that persist until dismissed
const CRITICAL_TYPES: NotificationType[] = [
    'order_cancelled_by_vendor',
    'new_order',
    'vendor_unavailable_lunch',
    'vendor_unavailable_dinner',
    'vendor_unavailable_full_day',
];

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

interface NotificationContextType {
    notifications: Notification[];
    unreadCount: number;
    isLoading: boolean;
    connectionState: ConnectionState;
    fetchNotifications: () => Promise<void>;
    fetchUnreadCount: () => Promise<void>;
    markAsRead: (id: string) => Promise<void>;
    markAllAsRead: () => Promise<void>;
    clearNotifications: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: ReactNode }) {
    const { isAuthenticated, getToken, isSynced, isLoading: authLoading } = useAuth();
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
    const previousUnreadCountRef = useRef<number>(0);
    const isFirstFetchRef = useRef(true);
    const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Only consider auth ready when both authenticated AND synced (token is available)
    const isAuthReady = isAuthenticated && isSynced && !authLoading;

    // Initialize realtime manager with token getter
    useEffect(() => {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';
        realtimeManager.initialize(apiUrl, async () => {
            if (getToken) {
                return await getToken();
            }
            return null;
        });
    }, [getToken]);



    // Play notification sound (in-app audio)
    const playNotificationSound = useCallback((isCritical: boolean) => {
        try {
            // Only play sound if tab is visible/focused
            if (document.visibilityState !== 'visible') {
                return;
            }

            // Use Web Audio API for reliable sound playback

            const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            const audioContext = new AudioContextClass();

            // Create oscillator for notification sound
            const oscillator = audioContext.createOscillator();
            const gainNode = audioContext.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(audioContext.destination);

            // Different sounds for critical vs regular
            if (isCritical) {
                // Critical: urgent double beep with higher volume
                oscillator.frequency.setValueAtTime(880, audioContext.currentTime); // A5
                oscillator.type = 'sine';
                gainNode.gain.setValueAtTime(0.6, audioContext.currentTime); // Amplified from 0.3
                gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);

                oscillator.start(audioContext.currentTime);
                oscillator.stop(audioContext.currentTime + 0.2);

                // Second beep after short pause
                setTimeout(() => {
                    const oscillator2 = audioContext.createOscillator();
                    const gainNode2 = audioContext.createGain();
                    oscillator2.connect(gainNode2);
                    gainNode2.connect(audioContext.destination);
                    oscillator2.frequency.setValueAtTime(880, audioContext.currentTime);
                    oscillator2.type = 'sine';
                    gainNode2.gain.setValueAtTime(0.6, audioContext.currentTime); // Amplified from 0.3
                    gainNode2.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);
                    oscillator2.start(audioContext.currentTime);
                    oscillator2.stop(audioContext.currentTime + 0.2);
                }, 200);
            } else {
                // Regular: chime with moderate volume
                oscillator.frequency.setValueAtTime(660, audioContext.currentTime); // E5
                oscillator.type = 'sine';
                gainNode.gain.setValueAtTime(0.45, audioContext.currentTime); // Amplified from 0.2
                gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.4);

                oscillator.start(audioContext.currentTime);
                oscillator.stop(audioContext.currentTime + 0.4);
            }
        } catch (error) {
            // Audio may fail due to autoplay policy - that's ok
            console.debug('[Notifications] Could not play notification sound:', error);
        }
    }, []);

    // Show toast for new notification
    const showNotificationToast = useCallback((notification: Notification) => {
        const isCritical = CRITICAL_TYPES.includes(notification.type);
        const title = notification.title || getNotificationTitle(notification.type);

        // Play sound for in-app notification
        playNotificationSound(isCritical);

        if (isCritical) {
            // Critical notifications persist until dismissed
            toast.error(notification.message, {
                description: title,
                duration: Infinity,
                action: {
                    label: 'Dismiss',
                    onClick: () => { },
                },
            });
        } else {
            // Regular notifications auto-dismiss
            toast.info(notification.message, {
                description: title,
                duration: 5000,
            });
        }
    }, [playNotificationSound]);

    // Handle real-time notifications
    const handleRealtimeNotification = useCallback((notification: {
        id: string;
        type: string;
        title: string;
        message: string;
        data: Record<string, unknown>;
        is_critical: boolean;
        is_read: boolean;
        created_at: string;
    }) => {
        // Add to notifications list
        const newNotification: Notification = {
            id: notification.id,
            type: notification.type as NotificationType,
            title: notification.title,
            message: notification.message,
            data: notification.data,
            is_critical: notification.is_critical,
            is_read: notification.is_read,
            created_at: notification.created_at,
        };

        setNotifications(prev => [newNotification, ...prev]);
        setUnreadCount(prev => prev + 1);
        previousUnreadCountRef.current += 1;

        // Show toast
        showNotificationToast(newNotification);

        // Update badge
        realtimeManager.updateBadge(previousUnreadCountRef.current);
    }, [showNotificationToast]);



    // Fetch unread count (for fallback polling)
    const fetchUnreadCount = useCallback(async () => {
        if (!isAuthReady) return;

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

            // Update badge
            realtimeManager.updateBadge(newCount);
        } catch (error) {
            console.error('Failed to fetch unread count:', error);
        }
    }, [isAuthReady, showNotificationToast]);

    // Fetch full notifications list
    const fetchNotifications = useCallback(async () => {
        if (!isAuthReady) return;

        try {
            setIsLoading(true);
            const newNotifications = await api.notifications.getAll(50, false);
            setNotifications(newNotifications);

            // Update unread count from fetched data
            const unread = newNotifications.filter(n => !n.is_read).length;
            setUnreadCount(unread);
            previousUnreadCountRef.current = unread;

            // Update badge
            realtimeManager.updateBadge(unread);
        } catch (error) {
            console.error('Failed to fetch notifications:', error);
        } finally {
            setIsLoading(false);
        }
    }, [isAuthReady]);

    // Mark single notification as read (and delete it)
    const markAsRead = useCallback(async (id: string) => {
        try {
            await api.notifications.markAsRead(id);

            // Remove notification from local state since it's deleted
            setNotifications(prev => prev.filter(n => n.id !== id));
            const newCount = Math.max(0, unreadCount - 1);
            setUnreadCount(newCount);
            previousUnreadCountRef.current = newCount;

            // Update badge
            realtimeManager.updateBadge(newCount);
        } catch (error) {
            console.error('Failed to mark notification as read:', error);
        }
    }, [unreadCount]);

    // Mark all notifications as read (delete all notifications)
    const markAllAsRead = useCallback(async () => {
        try {
            await api.notifications.markAllAsRead();

            // Clear all notifications from local state since they're all deleted
            setNotifications([]);
            setUnreadCount(0);
            previousUnreadCountRef.current = 0;

            // Clear badge
            realtimeManager.updateBadge(0);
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
        realtimeManager.updateBadge(0);
    }, []);

    // Handle connection state changes
    const handleConnectionChange = useCallback((state: ConnectionState) => {
        setConnectionState(state);

        // Adjust polling interval based on connection state
        // Always poll as safety net, just faster when SSE is down
        if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
        }

        if (isAuthReady) {
            if (state !== 'connected') {
                // SSE disconnected - poll every 3 seconds for immediate updates
                console.log('[Notifications] SSE disconnected, polling every 3s');
                pollIntervalRef.current = setInterval(fetchUnreadCount, 3000);
            } else {
                // SSE connected - poll every 15 seconds as safety net
                console.log('[Notifications] SSE connected, polling every 15s as backup');
                pollIntervalRef.current = setInterval(fetchUnreadCount, 15000);
            }
        }
    }, [isAuthReady, fetchUnreadCount]);

    // Connect to SSE when auth is ready, disconnect when not
    useEffect(() => {
        if (!isAuthReady) {
            clearNotifications();
            realtimeManager.disconnect();
            if (pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current);
                pollIntervalRef.current = null;
            }
            return;
        }

        // Subscribe to real-time notifications
        const unsubscribeNotification = realtimeManager.onNotification(handleRealtimeNotification);
        const unsubscribeConnection = realtimeManager.onConnectionChange(handleConnectionChange);

        // Connect to SSE
        realtimeManager.connect();

        // Initial fetch - get full notifications list
        fetchNotifications();

        // Start polling immediately (will be adjusted by handleConnectionChange when SSE connects)
        if (!pollIntervalRef.current) {
            pollIntervalRef.current = setInterval(fetchUnreadCount, FALLBACK_POLL_INTERVAL);
        }

        return () => {
            unsubscribeNotification();
            unsubscribeConnection();
            realtimeManager.disconnect();
            if (pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current);
                pollIntervalRef.current = null;
            }
        };
    }, [isAuthReady, handleRealtimeNotification, handleConnectionChange, fetchUnreadCount, fetchNotifications, clearNotifications]);

    // Listen for service worker messages
    useEffect(() => {
        if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
            return;
        }

        const handleMessage = (event: MessageEvent) => {
            if (event.data?.type === 'GET_UNREAD_COUNT') {
                // Service worker is requesting unread count for badge
                if (navigator.serviceWorker.controller) {
                    navigator.serviceWorker.controller.postMessage({
                        type: 'UPDATE_BADGE',
                        count: unreadCount
                    });
                }
            }
            if (event.data?.type === 'SYNC_NOTIFICATIONS') {
                // Service worker requesting notification sync
                fetchNotifications();
            }
        };

        navigator.serviceWorker.addEventListener('message', handleMessage);
        return () => navigator.serviceWorker.removeEventListener('message', handleMessage);
    }, [unreadCount, fetchNotifications]);

    const value: NotificationContextType = {
        notifications,
        unreadCount,
        isLoading,
        connectionState,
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
