'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { RefreshCw, Bell, BellOff, Users, CheckCircle2, XCircle, Info, Smartphone } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

interface NotificationStats {
    total_customers: number;
    notifications_enabled: number;
    notifications_disabled: number;
    enable_rate: number;
}

interface RecentNotification {
    id: string;
    title: string;
    type: string;
    sent_at: string;
    status: 'sent' | 'delivered' | 'failed';
}

export default function NotificationAnalyticsDashboard() {
    const { getToken, isAuthenticated, isLoading: authLoading } = useAuth();
    const [stats, setStats] = useState<NotificationStats | null>(null);
    const [recentNotifications, setRecentNotifications] = useState<RecentNotification[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchData = useCallback(async () => {
        if (authLoading) return;
        if (!isAuthenticated) {
            setError('Please log in to view notification analytics');
            setLoading(false);
            return;
        }

        const token = await getToken();
        if (!token) {
            setError('Unable to authenticate');
            setLoading(false);
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const headers: HeadersInit = {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
            };

            // Fetch customer notification stats
            const response = await fetch(`${API_URL}/vendor/notification-stats`, {
                method: 'GET',
                headers,
            });

            if (response.ok) {
                const data = await response.json();
                setStats(data);
            } else if (response.status === 404) {
                // Endpoint doesn't exist yet - use mock data
                setStats({
                    total_customers: 0,
                    notifications_enabled: 0,
                    notifications_disabled: 0,
                    enable_rate: 0,
                });
            } else {
                throw new Error('Failed to fetch stats');
            }

            // For now, use empty array until we have real notification history
            setRecentNotifications([]);

        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Failed to load data';
            setError(errorMessage);
            console.error('[NotificationDashboard] Error:', err);
        } finally {
            setLoading(false);
        }
    }, [getToken, isAuthenticated, authLoading]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    if (loading) {
        return (
            <div className="animate-pulse space-y-4">
                <div className="h-8 bg-[hsl(var(--muted))] rounded w-1/4" />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="h-32 bg-[hsl(var(--muted))] rounded" />
                    <div className="h-32 bg-[hsl(var(--muted))] rounded" />
                    <div className="h-32 bg-[hsl(var(--muted))] rounded" />
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <Card className="bg-[hsl(var(--card))] border-[hsl(var(--destructive))]/30">
                <CardContent className="flex items-center justify-between py-4">
                    <div className="flex items-center gap-3">
                        <XCircle className="w-5 h-5 text-[hsl(var(--destructive))]" />
                        <div>
                            <p className="font-medium text-[hsl(var(--destructive))]">Unable to load notifications</p>
                            <p className="text-sm text-[hsl(var(--muted-foreground))]">{error}</p>
                        </div>
                    </div>
                    <Button onClick={fetchData} variant="outline" size="sm">
                        <RefreshCw className="w-4 h-4 mr-2" />
                        Retry
                    </Button>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-xl font-semibold text-[hsl(var(--foreground))]">
                        Notification Settings
                    </h2>
                    <p className="text-sm text-[hsl(var(--muted-foreground))]">
                        Manage how you receive order notifications
                    </p>
                </div>
                <Button onClick={fetchData} variant="outline" size="sm">
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Refresh
                </Button>
            </div>

            {/* Info Card */}
            <Card className="bg-linear-to-r from-[hsl(var(--primary))]/10 to-[hsl(var(--primary))]/5 border-[hsl(var(--primary))]/20">
                <CardContent className="flex items-start gap-4 py-4">
                    <div className="p-2 bg-[hsl(var(--primary))]/20 rounded-lg">
                        <Info className="w-5 h-5 text-[hsl(var(--primary))]" />
                    </div>
                    <div>
                        <h3 className="font-medium text-[hsl(var(--foreground))] mb-1">
                            Push Notifications Enabled
                        </h3>
                        <p className="text-sm text-[hsl(var(--muted-foreground))]">
                            You will receive push notifications when:
                        </p>
                        <ul className="text-sm text-[hsl(var(--muted-foreground))] mt-2 space-y-1">
                            <li className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-[hsl(var(--primary))]" />
                                A new order is placed
                            </li>
                            <li className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-[hsl(var(--primary))]" />
                                An order is about to reach cutoff time
                            </li>
                            <li className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-[hsl(var(--primary))]" />
                                A customer cancels an order
                            </li>
                        </ul>
                    </div>
                </CardContent>
            </Card>

            {/* Customer Stats - only show if we have data */}
            {stats && stats.total_customers > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card className="bg-[hsl(var(--card))] border-[hsl(var(--border))]">
                        <CardContent className="pt-6">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-sm text-[hsl(var(--muted-foreground))]">Total Customers</p>
                                    <p className="text-2xl font-bold text-[hsl(var(--foreground))]">
                                        {stats.total_customers}
                                    </p>
                                </div>
                                <div className="p-3 bg-[hsl(var(--muted))] rounded-lg">
                                    <Users className="w-6 h-6 text-[hsl(var(--muted-foreground))]" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="bg-[hsl(var(--card))] border-[hsl(var(--border))]">
                        <CardContent className="pt-6">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-sm text-[hsl(var(--muted-foreground))]">Notifications On</p>
                                    <p className="text-2xl font-bold text-[hsl(var(--primary))]">
                                        {stats.notifications_enabled}
                                    </p>
                                    <p className="text-xs text-[hsl(var(--muted-foreground))]">
                                        {stats.enable_rate}% of customers
                                    </p>
                                </div>
                                <div className="p-3 bg-[hsl(var(--primary))]/20 rounded-lg">
                                    <Bell className="w-6 h-6 text-[hsl(var(--primary))]" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="bg-[hsl(var(--card))] border-[hsl(var(--border))]">
                        <CardContent className="pt-6">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-sm text-[hsl(var(--muted-foreground))]">Notifications Off</p>
                                    <p className="text-2xl font-bold text-[hsl(var(--muted-foreground))]">
                                        {stats.notifications_disabled}
                                    </p>
                                </div>
                                <div className="p-3 bg-[hsl(var(--muted))] rounded-lg">
                                    <BellOff className="w-6 h-6 text-[hsl(var(--muted-foreground))]" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Notification Device Section */}
            <Card className="bg-[hsl(var(--card))] border-[hsl(var(--border))]">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Smartphone className="w-5 h-5" />
                        Your Notification Devices
                    </CardTitle>
                    <CardDescription>
                        Devices registered to receive push notifications
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center gap-4 p-4 bg-[hsl(var(--muted))]/50 rounded-lg">
                        <div className="p-2 bg-[hsl(var(--primary))]/20 rounded-lg">
                            <Smartphone className="w-5 h-5 text-[hsl(var(--primary))]" />
                        </div>
                        <div>
                            <p className="font-medium text-[hsl(var(--foreground))]">This Device</p>
                            <p className="text-sm text-[hsl(var(--muted-foreground))]">
                                Push notifications are enabled on this device
                            </p>
                        </div>
                        <div className="ml-auto">
                            <span className="px-2 py-1 text-xs font-medium bg-[hsl(var(--primary))]/20 text-[hsl(var(--primary))] rounded-full">
                                Active
                            </span>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Recent Notifications History */}
            <Card className="bg-[hsl(var(--card))] border-[hsl(var(--border))]">
                <CardHeader>
                    <CardTitle>Recent History</CardTitle>
                    <CardDescription>
                        Latest notifications sent to your devices
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {recentNotifications.length > 0 ? (
                        <div className="space-y-4">
                            {recentNotifications.map((notification) => (
                                <div key={notification.id} className="flex items-center justify-between p-3 bg-[hsl(var(--muted))]/30 rounded-lg">
                                    <div>
                                        <p className="font-medium text-[hsl(var(--foreground))]">{notification.title}</p>
                                        <p className="text-xs text-[hsl(var(--muted-foreground))]">
                                            {new Date(notification.sent_at).toLocaleDateString()}
                                        </p>
                                    </div>
                                    <div className="text-xs capitalize px-2 py-1 rounded bg-[hsl(var(--secondary))]/20">
                                        {notification.status}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-[hsl(var(--muted-foreground))] text-center py-4">
                            No recent notifications found
                        </p>
                    )}
                </CardContent>
            </Card>

            {/* Quick Actions */}
            <Card className="bg-[hsl(var(--card))] border-[hsl(var(--border))]">
                <CardHeader>
                    <CardTitle>Quick Actions</CardTitle>
                    <CardDescription>
                        Test your notification setup
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                    <Button
                        onClick={() => {
                            if ('Notification' in window && Notification.permission === 'granted') {
                                new Notification('Test Notification', {
                                    body: 'Your notifications are working correctly!',
                                    icon: '/icons/icon-192x192.png',
                                });
                            } else {
                                alert('Please enable notifications first');
                            }
                        }}
                        variant="outline"
                        className="w-full justify-start"
                    >
                        <Bell className="w-4 h-4 mr-2" />
                        Send Test Notification
                    </Button>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] px-1">
                        Click to receive a test notification on this device
                    </p>
                </CardContent>
            </Card>
        </div>
    );
}
