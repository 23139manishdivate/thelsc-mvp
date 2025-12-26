'use client';

import React, { useState, useEffect } from 'react';
import api from '@/lib/api';
import type { Order, OrderStatus, UpdateOrderStatusRequest } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import Button from '@/components/ui/button';
import Badge, { getOrderStatusBadge } from '@/components/ui/badge';
import Input from '@/components/ui/input';
import { Calendar, Package, UserX, CheckCircle, Truck, XCircle } from 'lucide-react';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';

import { getISTDateString } from '@/lib/dateUtils';

type MealType = 'lunch' | 'dinner';

export default function OrderList() {
    const { isSynced } = useAuth();
    const [orders, setOrders] = useState<Order[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedDate, setSelectedDate] = useState(getISTDateString());
    const [selectedMealType, setSelectedMealType] = useState<MealType>('lunch');
    const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [orderToCancel, setOrderToCancel] = useState<Order | null>(null);
    const [cancellationReason, setCancellationReason] = useState('');

    useEffect(() => {
        loadOrders();
    }, [selectedDate]);

    const loadOrders = async () => {
        if (orders.length === 0) {
            setIsLoading(true);
        }
        try {
            const data = await api.vendor.getOrders(selectedDate);
            setOrders(data);
        } catch (error) {
            console.error('Error loading orders:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleStatusUpdate = async (orderId: string, newStatus: OrderStatus) => {
        setUpdatingOrderId(orderId);
        try {
            const updateData: UpdateOrderStatusRequest = {
                status: newStatus
            };
            if (newStatus === 'cancelled_by_vendor') {
                updateData.cancellation_reason = cancellationReason || 'Order cancelled by vendor';
            }
            await api.vendor.updateOrderStatus(orderId, updateData);
            await loadOrders();
            setShowCancelDialog(false);
            setOrderToCancel(null);
            setCancellationReason('');
        } catch (error: any) {
            console.error('Error updating order:', error);
            const errorMessage = error?.response?.data?.detail || 'Failed to update order status';
            alert(errorMessage);
        } finally {
            setUpdatingOrderId(null);
        }
    };

    const handleCancelClick = (order: Order) => {
        setOrderToCancel(order);
        setShowCancelDialog(true);
    };

    const confirmCancel = () => {
        if (orderToCancel) {
            handleStatusUpdate(orderToCancel.id, 'cancelled_by_vendor');
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'pending':
                return 'text-yellow-600';
            case 'accepted':
                return 'text-blue-600';
            case 'delivered':
                return 'text-green-600';
            case 'cancelled_by_customer':
            case 'cancelled_by_vendor':
                return 'text-red-600';
            default:
                return 'text-gray-600';
        }
    };

    const filteredOrders = orders.filter(order => order.meal_type === selectedMealType);

    return (
        <div className="space-y-6">
            <Card>
                <CardContent className="pt-6">
                    <div className="flex items-center gap-4">
                        <Calendar className="w-5 h-5 text-[hsl(var(--muted-foreground))]" />
                        <input
                            type="date"
                            aria-label="Select date"
                            value={selectedDate}
                            onChange={(e) => setSelectedDate(e.target.value)}
                            className="px-3 py-2 rounded-lg border-2 border-[hsl(var(--border))] focus:border-[hsl(var(--primary))] focus:ring-2 focus:ring-[hsl(var(--primary))] focus:ring-opacity-20 transition-all"
                        />
                        <Button size="sm" onClick={loadOrders} disabled={isLoading}>
                            Refresh
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <div className="flex gap-2">
                <Button
                    variant={selectedMealType === 'lunch' ? 'primary' : 'outline'}
                    onClick={() => setSelectedMealType('lunch')}
                    className="flex-1"
                >
                    Lunch Orders ({orders.filter(o => o.meal_type === 'lunch').length})
                </Button>
                <Button
                    variant={selectedMealType === 'dinner' ? 'primary' : 'outline'}
                    onClick={() => setSelectedMealType('dinner')}
                    className="flex-1"
                >
                    Dinner Orders ({orders.filter(o => o.meal_type === 'dinner').length})
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="capitalize">
                        {selectedMealType} Orders - {new Date(selectedDate).toLocaleDateString('en-IN', { dateStyle: 'long' })}
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="text-center py-12">
                            <div className="w-12 h-12 border-4 border-[hsl(var(--primary))] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                            <p className="text-[hsl(var(--muted-foreground))]">Loading orders...</p>
                        </div>
                    ) : filteredOrders.length === 0 ? (
                        <div className="py-12 text-center text-[hsl(var(--muted-foreground))]">
                            <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
                            <p>No {selectedMealType} orders for this date</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b border-[hsl(var(--border))]">
                                        <th className="text-left py-3 px-4 text-sm font-semibold text-[hsl(var(--foreground))]">
                                            Order ID
                                        </th>
                                        <th className="text-left py-3 px-4 text-sm font-semibold text-[hsl(var(--foreground))]">
                                            Customer Name
                                        </th>
                                        <th className="text-left py-3 px-4 text-sm font-semibold text-[hsl(var(--foreground))]">
                                            Type
                                        </th>
                                        <th className="text-left py-3 px-4 text-sm font-semibold text-[hsl(var(--foreground))]">
                                            Status
                                        </th>
                                        <th className="text-right py-3 px-4 text-sm font-semibold text-[hsl(var(--foreground))]">
                                            Amount
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredOrders.map((order) => (
                                        <tr
                                            key={order.id}
                                            className="border-b border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))]/50 transition-colors"
                                        >
                                            <td className="py-3 px-4 text-sm text-[hsl(var(--muted-foreground))]">
                                                {order.id.substring(0, 8)}...
                                            </td>
                                            <td className="py-3 px-4">
                                                <div>
                                                    <p className="text-sm font-medium text-[hsl(var(--foreground))]">
                                                        {order.customer_name || 'Unknown'}
                                                    </p>
                                                    <p className="text-xs text-[hsl(var(--muted-foreground))]">
                                                        {new Date(order.order_date).toLocaleTimeString('en-IN', {
                                                            hour: '2-digit',
                                                            minute: '2-digit'
                                                        })}
                                                    </p>
                                                </div>
                                            </td>
                                            <td className="py-3 px-4">
                                                <span className="text-sm capitalize text-[hsl(var(--foreground))]">
                                                    {order.meal_type}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4">
                                                {updatingOrderId === order.id ? (
                                                    <div className="w-5 h-5 border-2 border-[hsl(var(--primary))] border-t-transparent rounded-full animate-spin" />
                                                ) : order.status === 'cancelled_by_customer' || order.status === 'cancelled_by_vendor' ? (
                                                    <div className="flex items-center gap-2">
                                                        <Badge variant="error" className="text-xs">
                                                            {order.status === 'cancelled_by_customer' ? 'CANCELLED BY CUSTOMER' : 'CANCELLED BY VENDOR'}
                                                        </Badge>
                                                        <div className="flex items-center gap-1 text-xs text-red-600 dark:text-red-400" title={order.status === 'cancelled_by_customer' ? 'Cancelled by customer' : 'Cancelled by vendor'}>
                                                            <UserX className="w-4 h-4" />
                                                        </div>
                                                    </div>
                                                ) : order.status === 'delivered' ? (
                                                    <Badge variant={getOrderStatusBadge('delivered')} className="text-xs">
                                                        DELIVERED
                                                    </Badge>
                                                ) : (
                                                    <div className="flex gap-1">
                                                        <Button
                                                            size="sm"
                                                            variant={order.status === 'accepted' ? 'primary' : 'outline'}
                                                            onClick={() => handleStatusUpdate(order.id, 'accepted')}
                                                            disabled={updatingOrderId === order.id || order.status === 'accepted'}
                                                            className="p-2"
                                                            title="Accept"
                                                        >
                                                            <CheckCircle className="w-4 h-4" />
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => handleStatusUpdate(order.id, 'delivered')}
                                                            disabled={updatingOrderId === order.id || order.status === 'pending'}
                                                            className="p-2"
                                                            title={order.status === 'pending' ? 'Accept the order first' : 'Delivered'}
                                                        >
                                                            <Truck className="w-4 h-4" />
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => handleCancelClick(order)}
                                                            disabled={updatingOrderId === order.id}
                                                            className="p-2"
                                                            title="Cancel"
                                                        >
                                                            <XCircle className="w-4 h-4" />
                                                        </Button>
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-3 px-4 text-right">
                                                <span className="text-sm font-semibold text-[hsl(var(--primary))]">
                                                    ₹{Number(order.total_amount || 0).toFixed(2)}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Cancel Order Dialog */}
            {showCancelDialog && orderToCancel && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <Card className="max-w-md w-full mx-4">
                        <CardHeader>
                            <CardTitle>Cancel Order?</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <p className="text-[hsl(var(--muted-foreground))]">
                                Are you sure you want to cancel order #{orderToCancel.id.slice(0, 8).toUpperCase()}?
                            </p>
                            <div>
                                <label className="block text-sm font-medium text-[hsl(var(--foreground))] mb-2">
                                    Cancellation Reason (required)
                                </label>
                                <Input
                                    value={cancellationReason}
                                    onChange={(e) => setCancellationReason(e.target.value)}
                                    placeholder="Enter reason for cancellation"
                                    className="w-full"
                                />
                            </div>
                            <div className="flex flex-col-reverse sm:flex-row gap-2 sm:gap-3 sm:justify-end">
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        setShowCancelDialog(false);
                                        setOrderToCancel(null);
                                        setCancellationReason('');
                                    }}
                                    className="w-full sm:w-auto"
                                >
                                    Keep Order
                                </Button>
                                <Button
                                    variant="primary"
                                    onClick={confirmCancel}
                                    disabled={!cancellationReason.trim() || updatingOrderId === orderToCancel.id}
                                    className="bg-red-600 hover:bg-red-700 w-full sm:w-auto"
                                >
                                    {updatingOrderId === orderToCancel.id ? 'Cancelling...' : 'Yes, Cancel Order'}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}
        </div>
    );
}
