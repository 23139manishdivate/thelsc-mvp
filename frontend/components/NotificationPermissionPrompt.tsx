'use client';

import React, { useState, useEffect, useCallback, useSyncExternalStore } from 'react';
import { Bell, X, Check, AlertTriangle } from 'lucide-react';
import Button from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import {
    requestNotificationPermission,
    subscribeToPushNotifications,
    getPushSubscription,
    sendSubscriptionToBackend,
} from '@/lib/push-notifications';

interface NotificationPermissionPromptProps {
    /** When to show the prompt - 'immediate' or 'delayed' (30s) or 'never' */
    timing?: 'immediate' | 'delayed' | 'never';
    /** Callback when user grants permission */
    onGranted?: () => void;
    /** Callback when user denies permission */
    onDenied?: () => void;
    /** Callback when prompt is dismissed */
    onDismissed?: () => void;
}

/**
 * Contextual notification permission prompt
 * 
 * Shows a friendly prompt explaining the benefits of notifications
 * before requesting browser permission. This improves opt-in rates.
 */
export function NotificationPermissionPrompt({
    timing = 'delayed',
    onGranted,
    onDenied,
    onDismissed,
}: NotificationPermissionPromptProps) {
    const { isAuthenticated, role } = useAuth();
    const [isVisible, setIsVisible] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>('default');

    // Check if we should show the prompt
    useEffect(() => {
        if (typeof window === 'undefined' || !isAuthenticated || timing === 'never') {
            return;
        }

        // Check browser support
        if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
            setPermissionState('unsupported');
            return;
        }

        // Check current permission
        const currentPermission = Notification.permission;
        setPermissionState(currentPermission);

        // If already granted, ensure subscription is active
        if (currentPermission === 'granted') {
            // Auto-subscribe in background, force-refresh if stale
            (async () => {
                try {
                    const { refreshPushSubscription } = await import('@/lib/push-notifications');

                    // Check if subscription needs refresh
                    const lastRefreshed = localStorage.getItem('push_subscription_refreshed_at');
                    const needsRefresh = !lastRefreshed ||
                        (Date.now() - parseInt(lastRefreshed, 10)) > 7 * 24 * 60 * 60 * 1000;

                    if (needsRefresh) {
                        console.log('[Push] Subscription stale or missing, force refreshing...');
                        await refreshPushSubscription();
                        return;
                    }

                    // Otherwise just ensure existing subscription is synced
                    const registration = await navigator.serviceWorker.ready;
                    let subscription = await getPushSubscription(registration);
                    if (!subscription) {
                        subscription = await subscribeToPushNotifications(registration);
                    }
                    if (subscription) {
                        await sendSubscriptionToBackend(subscription);
                        console.log('[Push] Auto-subscribed (permission was already granted)');
                    }
                } catch (error) {
                    console.warn('[Push] Auto-subscription failed:', error);
                }
            })();
            return;
        }

        // Don't show if denied
        if (currentPermission === 'denied') {
            return;
        }

        // Check if user has dismissed before
        const dismissed = localStorage.getItem('notification_prompt_dismissed');
        if (dismissed) {
            const dismissedTime = parseInt(dismissed, 10);
            // Don't show for 7 days after dismissal
            if (Date.now() - dismissedTime < 7 * 24 * 60 * 60 * 1000) {
                return;
            }
        }

        // Show prompt based on timing
        if (timing === 'immediate') {
            setIsVisible(true);
        } else if (timing === 'delayed') {
            // Show after 30 seconds of being authenticated
            const timer = setTimeout(() => setIsVisible(true), 30000);
            return () => clearTimeout(timer);
        }
    }, [isAuthenticated, timing]);

    // Track analytics event (best effort)
    const trackPermissionEvent = useCallback(async (eventType: 'granted' | 'denied' | 'dismissed') => {
        try {
            const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';
            await fetch(`${apiUrl}/realtime/analytics/permission?event_type=${eventType}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
            });
        } catch (error) {
            // Analytics is best effort, don't fail
            console.debug('[Analytics] Failed to track permission event:', error);
        }
    }, []);

    // Handle enabling notifications
    const handleEnable = useCallback(async () => {
        setIsLoading(true);
        try {
            const permission = await requestNotificationPermission();
            setPermissionState(permission);

            if (permission === 'granted') {
                // Track analytics
                trackPermissionEvent('granted');

                // Get service worker registration
                const registration = await navigator.serviceWorker.ready;

                // Check if already subscribed
                let subscription = await getPushSubscription(registration);

                // Subscribe if not already
                if (!subscription) {
                    subscription = await subscribeToPushNotifications(registration);
                }

                // Send to backend
                if (subscription) {
                    await sendSubscriptionToBackend(subscription);
                }

                setIsVisible(false);
                onGranted?.();
            } else if (permission === 'denied') {
                // Track analytics
                trackPermissionEvent('denied');
                setIsVisible(false);
                onDenied?.();
            }
        } catch (error) {
            console.error('Error enabling notifications:', error);
        } finally {
            setIsLoading(false);
        }
    }, [onGranted, onDenied, trackPermissionEvent]);

    // Handle dismissing the prompt
    const handleDismiss = useCallback(() => {
        // Track analytics
        trackPermissionEvent('dismissed');
        localStorage.setItem('notification_prompt_dismissed', Date.now().toString());
        setIsVisible(false);
        onDismissed?.();
    }, [onDismissed, trackPermissionEvent]);

    // Don't render if not visible or not supported
    if (!isVisible || permissionState === 'unsupported' || permissionState !== 'default') {
        return null;
    }

    // Customize message based on role
    const title = role === 'vendor'
        ? 'Never miss a new order!'
        : 'Stay updated on your orders!';

    const description = role === 'vendor'
        ? 'Get instant notifications when customers place orders, even when this tab is closed.'
        : 'Get notified when your order is accepted, ready, or delivered.';

    return (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm animate-in slide-in-from-bottom-4 fade-in duration-300">
            <div className="bg-[hsl(var(--card))] border-2 border-[hsl(var(--border))] rounded-xl shadow-2xl p-4">
                {/* Header */}
                <div className="flex items-start gap-3 mb-3">
                    <div className="flex items-center justify-center w-10 h-10 rounded-full bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))] shrink-0">
                        <Bell className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-[hsl(var(--foreground))]">
                            {title}
                        </h3>
                        <p className="text-sm text-[hsl(var(--muted-foreground))] mt-0.5">
                            {description}
                        </p>
                    </div>
                    <button
                        onClick={handleDismiss}
                        className="p-1 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors shrink-0"
                        aria-label="Dismiss"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Benefits list */}
                <ul className="space-y-1.5 mb-4 ml-1">
                    <li className="flex items-center gap-2 text-sm text-[hsl(var(--muted-foreground))]">
                        <Check className="w-3.5 h-3.5 text-green-500" />
                        <span>Works even when browser is closed</span>
                    </li>
                    <li className="flex items-center gap-2 text-sm text-[hsl(var(--muted-foreground))]">
                        <Check className="w-3.5 h-3.5 text-green-500" />
                        <span>Instant alerts for important updates</span>
                    </li>
                    <li className="flex items-center gap-2 text-sm text-[hsl(var(--muted-foreground))]">
                        <Check className="w-3.5 h-3.5 text-green-500" />
                        <span>You can turn them off anytime</span>
                    </li>
                </ul>

                {/* Actions */}
                <div className="flex gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleDismiss}
                        className="flex-1"
                        disabled={isLoading}
                    >
                        Maybe later
                    </Button>
                    <Button
                        size="sm"
                        onClick={handleEnable}
                        isLoading={isLoading}
                        className="flex-1"
                    >
                        <Bell className="w-4 h-4 mr-1.5" />
                        Enable
                    </Button>
                </div>
            </div>
        </div>
    );
}

/**
 * Blocked notification warning banner
 * 
 * Shows when notifications are blocked and user needs to enable
 * them in browser settings.
 */
export function NotificationBlockedBanner() {
    const isBlocked = useSyncExternalStore(
        () => () => { },
        () => typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'denied',
        () => false
    );
    const [isDismissed, setIsDismissed] = useState(false);

    if (!isBlocked || isDismissed) {
        return null;
    }

    return (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 border-b border-yellow-200 dark:border-yellow-800 px-4 py-2">
            <div className="flex items-center justify-between max-w-7xl mx-auto">
                <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-yellow-600 dark:text-yellow-400" />
                    <p className="text-sm text-yellow-800 dark:text-yellow-200">
                        Notifications are blocked.
                        <span className="hidden sm:inline">
                            {' '}Enable them in your browser settings to receive order updates.
                        </span>
                    </p>
                </div>
                <button
                    onClick={() => setIsDismissed(true)}
                    className="p-1 text-yellow-600 dark:text-yellow-400 hover:text-yellow-800 dark:hover:text-yellow-200"
                    aria-label="Dismiss"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}
