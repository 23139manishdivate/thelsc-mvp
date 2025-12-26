'use client';

import React, { useState, useEffect } from 'react';
import api from '@/lib/api';
import type { Order } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import Badge, { getOrderStatusBadge } from '@/components/ui/badge';
import Button from '@/components/ui/button';
import Layout from '@/components/Layout';
import { ClipboardList, Package, Calendar, X } from 'lucide-react';
import { getISTDateString, toISTDateString } from '@/lib/dateUtils';
import { useAuth } from '@/contexts/AuthContext';

export default function OrdersPage() {
    const { isSynced } = useAuth();
    const [allOrders, setAllOrders] = useState<Order[]>([]);
    const [filteredOrders, setFilteredOrders] = useState<Order[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [mounted, setMounted] = useState(false);
    // Initialize with IST date to match order date comparison
    const [selectedDate, setSelectedDate] = useState(() => getISTDateString());
    const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [orderToCancel, setOrderToCancel] = useState<Order | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setMounted(true);
        // Only load orders once user is synced (token is available)
        if (isSynced) {
            loadOrders();
        }
    }, [isSynced]);

    // Refresh orders when page becomes visible (e.g., after navigation from order placement)
    useEffect(() => {
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                loadOrders();
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }, []);

    useEffect(() => {
        filterOrdersByDate();
    }, [selectedDate, allOrders]);

    const loadOrders = async () => {
        // Only show loading spinner on initial load
        if (allOrders.length === 0) {
            setIsLoading(true);
        }
        setError(null);
        try {
            const ordersData = await api.customer.getOrders();
            setAllOrders(ordersData);
        } catch (error: any) {
            console.error('Error loading orders:', error);
            // Handle Pydantic validation errors (which come as an array)
            const detail = error?.response?.data?.detail;
            let errorMessage = 'Failed to load orders';
            if (typeof detail === 'string') {
                errorMessage = detail;
            } else if (Array.isArray(detail) && detail.length > 0) {
                // Pydantic validation errors are arrays with {type, loc, msg, input}
                errorMessage = detail.map((e: any) => e.msg || e.message || String(e)).join(', ');
            } else if (error?.message) {
                errorMessage = error.message;
            }
            setError(errorMessage);
        } finally {
            setIsLoading(false);
        }
    };

    const filterOrdersByDate = () => {
        if (!selectedDate) {
            setFilteredOrders(allOrders);
            return;
        }

        const filtered = allOrders.filter(order => {
            // Convert order date to IST date string for comparison
            const orderDateIST = toISTDateString(order.order_date);
            return orderDateIST === selectedDate;
        });
        setFilteredOrders(filtered);
    };

    const canCancelOrder = (order: Order): boolean => {
        // Cannot cancel if delivered or already cancelled
        if (order.status === 'delivered' || order.status === 'cancelled_by_customer' || order.status === 'cancelled_by_vendor') {
            return false;
        }

        // Check if current time is before cutoff time
        if (!order.vendor) return true; // If no vendor info, allow cancellation

        const cutoffTime = order.meal_type === 'lunch'
            ? order.vendor.lunch_cutoff_time
            : order.vendor.dinner_cutoff_time;

        if (!cutoffTime) return true; // If no cutoff time set, allow cancellation

        // Get current time in IST
        const now = new Date();
        const [hours, minutes] = cutoffTime.split(':').map(Number);
        const cutoffDate = new Date();
        cutoffDate.setHours(hours, minutes, 0, 0);

        return now < cutoffDate;
    };

    const handleCancelClick = (order: Order) => {
        setOrderToCancel(order);
        setShowCancelDialog(true);
    };

    const confirmCancel = async () => {
        if (!orderToCancel) return;

        setCancellingOrderId(orderToCancel.id);
        setShowCancelDialog(false);

        try {
            await api.customer.cancelOrder(orderToCancel.id);
            await loadOrders(); // Refresh orders list
            alert('Order cancelled successfully');
        } catch (error: any) {
            console.error('Error cancelling order:', error);
            const errorMessage = error.response?.data?.detail || 'Failed to cancel order';
            alert(errorMessage);
        } finally {
            setCancellingOrderId(null);
            setOrderToCancel(null);
        }
    };

    const formatTimeOnly = (dateString: string) => {
        if (!mounted) return '';
        const date = new Date(dateString);
        return date.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
        });
    };

    const formatSelectedDate = () => {
        if (!mounted || !selectedDate) return '';
        return new Date(selectedDate).toLocaleDateString('en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
    };

    return (
        <Layout>
            <div className="max-w-5xl mx-auto">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-[hsl(var(--foreground))] font-[var(--font-display)]">
                        Order Management
                    </h1>
                    <p className="text-[hsl(var(--muted-foreground))] mt-1">
                        Track all your orders and their current status
                    </p>
                </div>

                {/* Date Selector */}
                <Card className="mb-6">
                    <CardContent className="pt-6">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                            <div className="flex items-center gap-2">
                                <label htmlFor="order-date-filter" className="sr-only">Select date to filter orders</label>
                                <Calendar className="w-5 h-5 text-[hsl(var(--muted-foreground))] flex-shrink-0" />
                                <input
                                    id="order-date-filter"
                                    type="date"
                                    value={selectedDate}
                                    onChange={(e) => setSelectedDate(e.target.value)}
                                    aria-label="Select date to filter orders"
                                    title="Select date"
                                    className="flex-1 px-3 py-2 rounded-lg border-2 border-[hsl(var(--border))] focus:border-[hsl(var(--primary))] focus:ring-2 focus:ring-[hsl(var(--primary))] focus:ring-opacity-20 transition-all"
                                />
                            </div>
                            <Button size="sm" onClick={loadOrders} disabled={isLoading} className="w-full sm:w-auto">
                                Refresh
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                {/* Orders for Selected Date */}
                <div>
                    <h3 className="text-lg font-semibold text-[hsl(var(--foreground))] mb-4">
                        Orders for {formatSelectedDate()}
                    </h3>

                    {error ? (
                        <Card>
                            <CardContent className="p-12 text-center">
                                <div className="text-red-500 text-4xl mb-4">⚠️</div>
                                <h3 className="text-lg font-semibold text-[hsl(var(--foreground))] mb-2">
                                    Failed to Load Orders
                                </h3>
                                <p className="text-[hsl(var(--muted-foreground))] mb-4">
                                    {error}
                                </p>
                                <Button onClick={loadOrders}>
                                    Retry
                                </Button>
                            </CardContent>
                        </Card>
                    ) : isLoading ? (
                        <div className="text-center py-12">
                            <div className="w-12 h-12 border-4 border-[hsl(var(--primary))] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                            <p className="text-[hsl(var(--muted-foreground))]">Loading orders...</p>
                        </div>
                    ) : filteredOrders.length === 0 ? (
                        <Card>
                            <CardContent className="p-12 text-center">
                                <ClipboardList className="w-16 h-16 mx-auto mb-4 opacity-30 text-[hsl(var(--muted-foreground))]" />
                                <h3 className="text-lg font-semibold text-[hsl(var(--foreground))] mb-2">
                                    No Orders for This Date
                                </h3>
                                <p className="text-[hsl(var(--muted-foreground))]">
                                    No orders were placed on {formatSelectedDate()}.
                                </p>
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="space-y-4">
                            {filteredOrders.map((order) => (
                                <Card key={order.id} className="hover:shadow-md transition-shadow">
                                    <CardContent className="p-4 sm:p-6">
                                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4 mb-4">
                                            {/* Order Header */}
                                            <div className="flex-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-2">
                                                    <Package className="w-5 h-5 text-[hsl(var(--primary))] flex-shrink-0" />
                                                    <h3 className="font-semibold text-[hsl(var(--foreground))] truncate">
                                                        Order #{order.id.slice(0, 8).toUpperCase()}
                                                    </h3>
                                                    <Badge variant={getOrderStatusBadge(order.status)}>
                                                        {order.status.toUpperCase()}
                                                    </Badge>
                                                </div>
                                                <p className="text-sm text-[hsl(var(--muted-foreground))] break-words">
                                                    {order.vendor_name || order.vendor?.business_name || 'Vendor'} • {order.meal_type.charAt(0).toUpperCase() + order.meal_type.slice(1)}
                                                </p>
                                            </div>

                                            {/* Amount and Time */}
                                            <div className="text-left sm:text-right flex-shrink-0">
                                                <p className="text-2xl font-bold text-[hsl(var(--primary))]">
                                                    ₹{Number(order.total_amount).toFixed(2)}
                                                </p>
                                                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                                                    {formatTimeOnly(order.order_date)}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Order Items */}
                                        <div className="bg-[hsl(var(--muted))] rounded-lg p-4 mb-4">
                                            <p className="text-xs font-medium text-[hsl(var(--foreground))] mb-2">
                                                Items:
                                            </p>
                                            <div className="space-y-1">
                                                {order.items.map((item, idx) => (
                                                    <div key={idx} className="flex justify-between text-sm">
                                                        <span className="text-[hsl(var(--muted-foreground))]">
                                                            {item.quantity}x {item.item_name || item.menu_item?.item_name || 'Item'}
                                                        </span>
                                                        <span className="text-[hsl(var(--foreground))] font-medium">
                                                            ₹{Number(item.price_at_time || 0).toFixed(2)}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>

                                        {/* Cancel Button - Minimalistic & Tasteful */}
                                        {canCancelOrder(order) && (
                                            <div className="flex justify-end pt-2 border-t border-[hsl(var(--border))]/50">
                                                <button
                                                    onClick={() => handleCancelClick(order)}
                                                    disabled={cancellingOrderId === order.id}
                                                    className="group inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 transition-all duration-200 disabled:opacity-50"
                                                >
                                                    {cancellingOrderId === order.id ? (
                                                        <>
                                                            <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                                                            <span>Cancelling...</span>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <X className="w-4 h-4 transition-transform group-hover:scale-110" />
                                                            <span>Cancel</span>
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    )}
                </div>

                {/* Cancel Confirmation Dialog */}
                {showCancelDialog && orderToCancel && (
                    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                        <Card className="max-w-md w-full mx-4">
                            <CardHeader>
                                <CardTitle>Cancel Order?</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <p className="text-[hsl(var(--muted-foreground))] mb-6">
                                    Are you sure you want to cancel order #{orderToCancel.id.slice(0, 8).toUpperCase()}?
                                    This action cannot be undone.
                                </p>
                                <div className="flex flex-col-reverse sm:flex-row gap-2 sm:gap-3 sm:justify-end">
                                    <Button
                                        variant="outline"
                                        onClick={() => {
                                            setShowCancelDialog(false);
                                            setOrderToCancel(null);
                                        }}
                                        className="w-full sm:w-auto"
                                    >
                                        Keep Order
                                    </Button>
                                    <Button
                                        variant="destructive"
                                        onClick={confirmCancel}
                                        className="bg-red-600 hover:bg-red-700 w-full sm:w-auto"
                                    >
                                        Yes, Cancel Order
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                )}
            </div>
        </Layout>
    );
}
