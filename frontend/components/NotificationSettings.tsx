'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Bell, BellOff, Smartphone, Monitor, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import Button from '@/components/ui/button';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
    requestNotificationPermission,
    subscribeToPushNotifications,
    getPushSubscription,
    unsubscribeFromPushNotifications,
    sendSubscriptionToBackend,
} from '@/lib/push-notifications';
import type { NotificationPreferences } from '@/lib/types';

interface ToggleSwitchProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
}

function ToggleSwitch({ checked, onChange, disabled }: ToggleSwitchProps) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked ? 'true' : 'false'}
            aria-label={checked ? 'Enabled' : 'Disabled'}
            title={checked ? 'Click to disable' : 'Click to enable'}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={`
                relative inline-flex h-6 w-11 items-center rounded-full transition-colors
                ${checked ? 'bg-[hsl(var(--primary))]' : 'bg-[hsl(var(--muted))]'}
                ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
            `}
        >
            <span
                className={`
                    inline-block h-4 w-4 transform rounded-full bg-white transition-transform
                    ${checked ? 'translate-x-6' : 'translate-x-1'}
                `}
            />
        </button>
    );
}

export default function NotificationSettings() {
    const { isAuthenticated, isLoading: authLoading } = useAuth();
    const [preferences, setPreferences] = useState<NotificationPreferences>({
        push_enabled: true,
        in_app_enabled: true,
    });
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [pushStatus, setPushStatus] = useState<'loading' | 'supported' | 'unsupported' | 'denied' | 'subscribed'>('loading');
    const [serviceWorkerRegistration, setServiceWorkerRegistration] = useState<ServiceWorkerRegistration | null>(null);

    // Check push notification support and status
    const checkPushStatus = useCallback(async () => {
        // Check if push notifications are supported
        if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
            setPushStatus('unsupported');
            return;
        }

        // Check permission status
        if (Notification.permission === 'denied') {
            setPushStatus('denied');
            return;
        }

        // Get service worker registration
        try {
            const registration = await navigator.serviceWorker.ready;
            setServiceWorkerRegistration(registration);

            // Check if already subscribed
            const subscription = await getPushSubscription(registration);
            if (subscription) {
                setPushStatus('subscribed');
            } else {
                setPushStatus('supported');
            }
        } catch (error) {
            console.error('Error checking push status:', error);
            setPushStatus('unsupported');
        }
    }, []);

    // Load preferences - only when authenticated
    useEffect(() => {
        // Don't load if not authenticated or still loading auth
        if (authLoading || !isAuthenticated) {
            setIsLoading(false);
            return;
        }

        let isMounted = true;

        const loadPreferences = async () => {
            try {
                const prefs = await api.notifications.getPreferences();
                if (isMounted) {
                    setPreferences(prefs);
                }
            } catch (error) {
                // Only log error if component is still mounted and we're authenticated
                if (isMounted && isAuthenticated) {
                    console.error('Failed to load preferences:', error);
                }
            } finally {
                if (isMounted) {
                    setIsLoading(false);
                }
            }
        };

        loadPreferences();
        checkPushStatus();

        return () => {
            isMounted = false;
        };
    }, [checkPushStatus, isAuthenticated, authLoading]);

    // Handle enabling push notifications
    const handleEnablePush = async () => {
        setIsSaving(true);
        try {
            // Request permission
            const permission = await requestNotificationPermission();

            if (permission === 'denied') {
                setPushStatus('denied');
                toast.error('Notification permission denied. Please enable it in your browser settings.');
                return;
            }

            if (permission !== 'granted') {
                toast.error('Please allow notifications to enable push notifications.');
                return;
            }

            // Get service worker registration
            const registration = serviceWorkerRegistration || await navigator.serviceWorker.ready;
            setServiceWorkerRegistration(registration);

            // Subscribe to push
            const subscription = await subscribeToPushNotifications(registration);

            if (!subscription) {
                toast.error('Failed to subscribe to push notifications. Push may not be configured on the server.');
                return;
            }

            // Send subscription to backend
            const success = await sendSubscriptionToBackend(subscription);

            if (success) {
                setPushStatus('subscribed');
                toast.success('Push notifications enabled successfully!');

                // Update preferences
                await api.notifications.updatePreferences({ push_enabled: true });
                setPreferences(prev => ({ ...prev, push_enabled: true }));
            } else {
                toast.error('Failed to save subscription. Please try again.');
            }
        } catch (error) {
            console.error('Error enabling push:', error);
            toast.error('Failed to enable push notifications.');
        } finally {
            setIsSaving(false);
        }
    };

    // Handle disabling push notifications
    const handleDisablePush = async () => {
        setIsSaving(true);
        try {
            if (serviceWorkerRegistration) {
                await unsubscribeFromPushNotifications(serviceWorkerRegistration);
            }

            // Remove subscription from backend
            await api.push.unsubscribe();

            setPushStatus('supported');
            toast.success('Push notifications disabled.');

            // Update preferences
            await api.notifications.updatePreferences({ push_enabled: false });
            setPreferences(prev => ({ ...prev, push_enabled: false }));
        } catch (error) {
            console.error('Error disabling push:', error);
            toast.error('Failed to disable push notifications.');
        } finally {
            setIsSaving(false);
        }
    };

    // Handle in-app notification toggle
    const handleInAppToggle = async (enabled: boolean) => {
        setIsSaving(true);
        try {
            await api.notifications.updatePreferences({ in_app_enabled: enabled });
            setPreferences(prev => ({ ...prev, in_app_enabled: enabled }));
            toast.success(`In-app notifications ${enabled ? 'enabled' : 'disabled'}.`);
        } catch (error) {
            console.error('Error updating preferences:', error);
            toast.error('Failed to update preferences.');
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Bell className="h-5 w-5" />
                        Notification Settings
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center justify-center py-8">
                        <Loader2 className="h-6 w-6 animate-spin text-[hsl(var(--muted-foreground))]" />
                    </div>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Bell className="h-5 w-5" />
                    Notification Settings
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
                {/* Push Notifications */}
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="flex items-center justify-center w-10 h-10 rounded-full bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]">
                                <Smartphone className="w-5 h-5" />
                            </div>
                            <div>
                                <p className="font-medium text-[hsl(var(--foreground))]">Push Notifications</p>
                                <p className="text-sm text-[hsl(var(--muted-foreground))]">
                                    Receive notifications even when the app is closed
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            {pushStatus === 'loading' && (
                                <Loader2 className="h-5 w-5 animate-spin text-[hsl(var(--muted-foreground))]" />
                            )}
                            {pushStatus === 'subscribed' && (
                                <CheckCircle2 className="h-5 w-5 text-green-500" />
                            )}
                            {pushStatus === 'denied' && (
                                <XCircle className="h-5 w-5 text-red-500" />
                            )}
                        </div>
                    </div>

                    {/* Push Status Messages */}
                    {pushStatus === 'unsupported' && (
                        <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg text-sm text-yellow-800 dark:text-yellow-200">
                            Push notifications are not supported in this browser.
                        </div>
                    )}

                    {pushStatus === 'denied' && (
                        <div className="p-3 bg-red-50 dark:bg-red-900/20 rounded-lg text-sm text-red-800 dark:text-red-200">
                            Notification permission was denied. Please enable it in your browser settings to receive push notifications.
                        </div>
                    )}

                    {pushStatus === 'supported' && (
                        <Button
                            onClick={handleEnablePush}
                            isLoading={isSaving}
                            className="w-full"
                        >
                            <Bell className="h-4 w-4 mr-2" />
                            Enable Push Notifications
                        </Button>
                    )}

                    {pushStatus === 'subscribed' && (
                        <Button
                            variant="outline"
                            onClick={handleDisablePush}
                            isLoading={isSaving}
                            className="w-full"
                        >
                            <BellOff className="h-4 w-4 mr-2" />
                            Disable Push Notifications
                        </Button>
                    )}
                </div>

                {/* Divider */}
                <div className="border-t border-[hsl(var(--border))]" />

                {/* In-App Notifications */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-10 h-10 rounded-full bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]">
                            <Monitor className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="font-medium text-[hsl(var(--foreground))]">In-App Notifications</p>
                            <p className="text-sm text-[hsl(var(--muted-foreground))]">
                                Show toast notifications while using the app
                            </p>
                        </div>
                    </div>
                    <ToggleSwitch
                        checked={preferences.in_app_enabled}
                        onChange={handleInAppToggle}
                        disabled={isSaving}
                    />
                </div>

                {/* Info text */}
                <p className="text-xs text-[hsl(var(--muted-foreground))] pt-2">
                    Critical notifications like order cancellations will always be delivered regardless of these settings.
                </p>
            </CardContent>
        </Card>
    );
}











