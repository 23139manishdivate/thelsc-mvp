'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { format } from 'date-fns';
import api from '@/lib/api';
import type { Order, OrderStatus, UpdateOrderStatusRequest } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Badge, { getOrderStatusBadge } from '@/components/ui/badge';
import Input from '@/components/ui/input';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
    Calendar as CalendarIcon,
    Package,
    UserX,
    CheckCircle,
    Truck,
    XCircle,
    Search,
    Download,
    CheckSquare,
    Square,
    Filter,
    Clock,
    IndianRupee,
    RefreshCw,
    ChevronDown
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getISTDateString } from '@/lib/dateUtils';
import { cn } from '@/lib/utils';

type MealType = 'lunch' | 'dinner';
type StatusFilter = 'all' | 'pending' | 'accepted' | 'delivered' | 'cancelled';

interface QuickStats {
    pending: number;
    accepted: number;
    delivered: number;
    cancelled: number;
    totalRevenue: number;
}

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

    // New state for enhanced features
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
    const [isBulkUpdating, setIsBulkUpdating] = useState(false);
    const [calendarOpen, setCalendarOpen] = useState(false);

    useEffect(() => {
        loadOrders();

        // Poll every 10 seconds for quick updates during development
        const timer = setInterval(() => {
            if (document.visibilityState === 'visible') {
                loadOrders(true); // Silent refresh to avoid UI flicker
            }
        }, 10000);

        return () => clearInterval(timer);
    }, [selectedDate]);

    const loadOrders = async (silent = false) => {
        if (orders.length === 0 && !silent) {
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

    // Calculate quick stats
    const quickStats = useMemo((): QuickStats => {
        const mealOrders = orders.filter(o => o.meal_type === selectedMealType);
        return {
            pending: mealOrders.filter(o => o.status === 'pending').length,
            accepted: mealOrders.filter(o => o.status === 'accepted').length,
            delivered: mealOrders.filter(o => o.status === 'delivered').length,
            cancelled: mealOrders.filter(o =>
                o.status === 'cancelled_by_customer' || o.status === 'cancelled_by_vendor'
            ).length,
            totalRevenue: mealOrders
                .filter(o => o.status !== 'cancelled_by_customer' && o.status !== 'cancelled_by_vendor')
                .reduce((sum, o) => sum + Number(o.total_amount || 0), 0)
        };
    }, [orders, selectedMealType]);

    // Filter orders based on meal type, search, and status
    const filteredOrders = useMemo(() => {
        let result = orders.filter(order => order.meal_type === selectedMealType);

        // Apply search filter
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            result = result.filter(order =>
                order.customer_name?.toLowerCase().includes(query) ||
                order.id.toLowerCase().includes(query)
            );
        }

        // Apply status filter
        if (statusFilter !== 'all') {
            if (statusFilter === 'cancelled') {
                result = result.filter(o =>
                    o.status === 'cancelled_by_customer' || o.status === 'cancelled_by_vendor'
                );
            } else {
                result = result.filter(o => o.status === statusFilter);
            }
        }

        // Sort by date descending (newest first)
        return result.sort((a, b) => new Date(b.order_date).getTime() - new Date(a.order_date).getTime());
    }, [orders, selectedMealType, searchQuery, statusFilter]);

    // Get actionable orders for bulk actions
    const pendingOrders = useMemo(() =>
        filteredOrders.filter(o => o.status === 'pending'),
        [filteredOrders]
    );

    const acceptedOrders = useMemo(() =>
        filteredOrders.filter(o => o.status === 'accepted'),
        [filteredOrders]
    );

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

    // Bulk actions
    const handleBulkAccept = async () => {
        const orderIds = selectedOrderIds.size > 0
            ? Array.from(selectedOrderIds).filter(id =>
                orders.find(o => o.id === id)?.status === 'pending'
            )
            : pendingOrders.map(o => o.id);

        if (orderIds.length === 0) {
            alert('No pending orders to accept');
            return;
        }

        setIsBulkUpdating(true);
        try {
            const result = await api.vendor.bulkUpdateOrderStatus(orderIds, 'accepted');
            if (result.failed_count > 0) {
                alert(`Accepted ${result.updated_count} orders. ${result.failed_count} failed.`);
            }
            await loadOrders();
            setSelectedOrderIds(new Set());
        } catch (error: any) {
            console.error('Bulk accept error:', error);
            alert(error?.response?.data?.detail || 'Failed to accept orders');
        } finally {
            setIsBulkUpdating(false);
        }
    };

    const handleBulkDeliver = async () => {
        const orderIds = selectedOrderIds.size > 0
            ? Array.from(selectedOrderIds).filter(id =>
                orders.find(o => o.id === id)?.status === 'accepted'
            )
            : acceptedOrders.map(o => o.id);

        if (orderIds.length === 0) {
            alert('No accepted orders to deliver');
            return;
        }

        setIsBulkUpdating(true);
        try {
            const result = await api.vendor.bulkUpdateOrderStatus(orderIds, 'delivered');
            if (result.failed_count > 0) {
                alert(`Delivered ${result.updated_count} orders. ${result.failed_count} failed.`);
            }
            await loadOrders();
            setSelectedOrderIds(new Set());
        } catch (error: any) {
            console.error('Bulk deliver error:', error);
            alert(error?.response?.data?.detail || 'Failed to deliver orders');
        } finally {
            setIsBulkUpdating(false);
        }
    };

    // Selection handlers
    const toggleOrderSelection = (orderId: string) => {
        const newSelected = new Set(selectedOrderIds);
        if (newSelected.has(orderId)) {
            newSelected.delete(orderId);
        } else {
            newSelected.add(orderId);
        }
        setSelectedOrderIds(newSelected);
    };

    const toggleSelectAll = () => {
        const selectableOrders = filteredOrders.filter(o =>
            o.status === 'pending' || o.status === 'accepted'
        );
        if (selectedOrderIds.size === selectableOrders.length && selectableOrders.length > 0) {
            setSelectedOrderIds(new Set());
        } else {
            setSelectedOrderIds(new Set(selectableOrders.map(o => o.id)));
        }
    };

    // Export to CSV
    const exportToCSV = () => {
        const headers = ['Order ID', 'Customer Name', 'Meal Type', 'Status', 'Amount', 'Order Time'];
        const rows = filteredOrders.map(order => [
            order.id,
            order.customer_name || 'Unknown',
            order.meal_type,
            order.status,
            `₹${Number(order.total_amount || 0).toFixed(2)}`,
            new Date(order.order_date).toLocaleString('en-IN')
        ]);

        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `orders_${selectedDate}_${selectedMealType}.csv`;
        a.click();
        URL.revokeObjectURL(url);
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

    const selectableOrdersCount = filteredOrders.filter(o =>
        o.status === 'pending' || o.status === 'accepted'
    ).length;

    // Format date for display
    const formatDateDisplay = (dateStr: string) => {
        const date = new Date(dateStr);
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        const dateOnly = (d: Date) => d.toISOString().split('T')[0];

        if (dateOnly(date) === dateOnly(today)) return 'Today';
        if (dateOnly(date) === dateOnly(yesterday)) return 'Yesterday';
        if (dateOnly(date) === dateOnly(tomorrow)) return 'Tomorrow';

        return format(date, 'EEE, d MMM');
    };

    // Handle date selection from calendar
    const handleDateSelect = (date: Date | undefined) => {
        if (date) {
            const dateStr = format(date, 'yyyy-MM-dd');
            setSelectedDate(dateStr);
            setCalendarOpen(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Unified Control Bar */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-zinc-900/80 via-zinc-900/60 to-zinc-800/40 border border-white/10 backdrop-blur-xl shadow-2xl">
                {/* Subtle gradient overlay */}
                <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/5 via-transparent to-amber-500/5 pointer-events-none" />

                <div className="relative p-3 md:p-4">
                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">

                        {/* Left Group: Date & Meal Type */}
                        <div className="flex flex-col md:flex-row gap-3 w-full xl:w-auto">
                            {/* Mobile Row: Date + Utils */}
                            <div className="flex gap-2 w-full md:w-auto min-w-0">
                                {/* Date Picker */}
                                <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            className={cn(
                                                "h-11 justify-start text-left font-normal flex-1 md:w-[240px] bg-zinc-900/50 border-zinc-700 hover:bg-zinc-800 hover:text-white rounded-2xl min-w-0",
                                                !selectedDate && "text-muted-foreground"
                                            )}
                                        >
                                            <CalendarIcon className="mr-2 h-4 w-4 text-emerald-500 shrink-0" />
                                            <span className="flex-1 truncate">
                                                {selectedDate
                                                    ? format(new Date(selectedDate), 'MMM do, yyyy')
                                                    : <span>Pick a date</span>
                                                }
                                            </span>
                                            <ChevronDown className="ml-2 h-4 w-4 opacity-50 shrink-0" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0 bg-zinc-900 border-zinc-800" align="start">
                                        <Calendar
                                            mode="single"
                                            selected={selectedDate ? new Date(selectedDate) : undefined}
                                            onSelect={handleDateSelect}
                                            initialFocus
                                            className="rounded-md border-zinc-800"
                                        />
                                    </PopoverContent>
                                </Popover>

                                {/* Mobile Utils */}
                                <Button
                                    variant="outline"
                                    onClick={() => loadOrders(false)}
                                    disabled={isLoading}
                                    className="h-11 w-11 p-0 border-zinc-700 bg-zinc-900 hover:bg-zinc-800 hover:text-white shrink-0 rounded-2xl md:hidden"
                                    title="Refresh orders"
                                >
                                    <RefreshCw className={cn("w-4 h-4", isLoading && "animate-spin")} />
                                </Button>
                                <Button
                                    variant="outline"
                                    onClick={exportToCSV}
                                    disabled={filteredOrders.length === 0}
                                    className="h-11 w-11 p-0 border-zinc-700 bg-zinc-900 hover:bg-zinc-800 hover:text-white shrink-0 rounded-2xl md:hidden"
                                >
                                    <Download className="w-4 h-4" />
                                </Button>
                            </div>

                            {/* Meal Type Toggle */}
                            <div className="flex bg-zinc-950/50 p-1.5 rounded-2xl border border-zinc-800 w-full md:w-auto h-11 items-center">
                                <button
                                    onClick={() => setSelectedMealType('lunch')}
                                    className={cn(
                                        "flex-1 md:flex-none px-4 py-1.5 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-2",
                                        selectedMealType === 'lunch'
                                            ? "bg-emerald-500/10 text-emerald-500 shadow-sm border border-emerald-500/20"
                                            : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50"
                                    )}
                                >
                                    <span>Lunch</span>
                                    <span className={cn(
                                        "ml-1 text-[10px] px-1.5 py-0.5 rounded-full",
                                        selectedMealType === 'lunch' ? "bg-emerald-500/20" : "bg-zinc-800"
                                    )}>
                                        {orders.filter(o => o.meal_type === 'lunch').length}
                                    </span>
                                </button>
                                <div className="w-px h-5 bg-zinc-800 mx-1" />
                                <button
                                    onClick={() => setSelectedMealType('dinner')}
                                    className={cn(
                                        "flex-1 md:flex-none px-4 py-1.5 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-2",
                                        selectedMealType === 'dinner'
                                            ? "bg-amber-500/10 text-amber-500 shadow-sm border border-amber-500/20"
                                            : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50"
                                    )}
                                >
                                    <span>Dinner</span>
                                    <span className={cn(
                                        "ml-1 text-[10px] px-1.5 py-0.5 rounded-full",
                                        selectedMealType === 'dinner' ? "bg-amber-500/20" : "bg-zinc-800"
                                    )}>
                                        {orders.filter(o => o.meal_type === 'dinner').length}
                                    </span>
                                </button>
                            </div>
                        </div>

                        {/* Right Group: Actions */}
                        <div className="flex items-center gap-2 w-full xl:w-auto overflow-x-auto pb-1 xl:pb-0">
                            {pendingOrders.length > 0 && (
                                <Button
                                    onClick={handleBulkAccept}
                                    disabled={isBulkUpdating}
                                    className="h-11 bg-blue-600 hover:bg-blue-500 text-white border-0 gap-2 whitespace-nowrap rounded-2xl flex-1 md:flex-none"
                                >
                                    <CheckCircle className="w-4 h-4" />
                                    Accept All
                                    <Badge variant="secondary" className="bg-white/20 hover:bg-white/30 text-white ml-1">
                                        {selectedOrderIds.size > 0 ? selectedOrderIds.size : pendingOrders.length}
                                    </Badge>
                                </Button>
                            )}

                            {acceptedOrders.length > 0 && (
                                <Button
                                    onClick={handleBulkDeliver}
                                    disabled={isBulkUpdating}
                                    className="h-11 bg-emerald-600 hover:bg-emerald-500 text-white border-0 gap-2 whitespace-nowrap rounded-2xl flex-1 md:flex-none"
                                >
                                    <Truck className="w-4 h-4" />
                                    Deliver All
                                    <Badge variant="secondary" className="bg-white/20 hover:bg-white/30 text-white ml-1">
                                        {selectedOrderIds.size > 0 ? selectedOrderIds.size : acceptedOrders.length}
                                    </Badge>
                                </Button>
                            )}

                            <div className="w-px h-8 bg-zinc-800 mx-2 hidden md:block" />

                            <Button
                                variant="outline"
                                onClick={() => loadOrders(false)}
                                disabled={isLoading}
                                className="h-11 w-11 p-0 border-zinc-700 bg-zinc-900 hover:bg-zinc-800 hover:text-white shrink-0 rounded-2xl hidden md:flex"
                                title="Refresh orders"
                            >
                                <RefreshCw className={cn("w-4 h-4", isLoading && "animate-spin")} />
                            </Button>

                            <Button
                                variant="outline"
                                onClick={exportToCSV}
                                disabled={filteredOrders.length === 0}
                                className="h-11 border-zinc-700 bg-zinc-900 hover:bg-zinc-800 hover:text-white gap-2 rounded-2xl hidden md:flex"
                            >
                                <Download className="w-4 h-4" />
                                <span className="hidden sm:inline">Export</span>
                            </Button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Quick Stats Bar - Premium Scrollable on Mobile, Grid on Desktop */}
            <div className="flex overflow-x-auto pb-2 md:pb-0 gap-3 md:grid md:grid-cols-5 smart-scroll snap-x">
                <button
                    onClick={() => setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending')}
                    className={`relative overflow-hidden p-4 rounded-2xl border transition-all group min-w-[150px] snap-start flex-shrink-0 text-left ${statusFilter === 'pending'
                        ? 'border-yellow-500/50 bg-yellow-500/10'
                        : 'border-white/10 bg-zinc-900/30 hover:border-yellow-500/30 hover:bg-yellow-500/5'
                        }`}
                >
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-yellow-500/20">
                            <Clock className="w-4 h-4 text-yellow-400" />
                        </div>
                        <span className="text-xs font-medium text-white/60 uppercase tracking-wider">Pending</span>
                    </div>
                    <p className="text-3xl font-bold text-yellow-400 mt-2">{quickStats.pending}</p>
                </button>

                <button
                    onClick={() => setStatusFilter(statusFilter === 'accepted' ? 'all' : 'accepted')}
                    className={`relative overflow-hidden p-4 rounded-2xl border transition-all group min-w-[150px] snap-start flex-shrink-0 text-left ${statusFilter === 'accepted'
                        ? 'border-blue-500/50 bg-blue-500/10'
                        : 'border-white/10 bg-zinc-900/30 hover:border-blue-500/30 hover:bg-blue-500/5'
                        }`}
                >
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-blue-500/20">
                            <CheckCircle className="w-4 h-4 text-blue-400" />
                        </div>
                        <span className="text-xs font-medium text-white/60 uppercase tracking-wider">Accepted</span>
                    </div>
                    <p className="text-3xl font-bold text-blue-400 mt-2">{quickStats.accepted}</p>
                </button>

                <button
                    onClick={() => setStatusFilter(statusFilter === 'delivered' ? 'all' : 'delivered')}
                    className={`relative overflow-hidden p-4 rounded-2xl border transition-all group min-w-[150px] snap-start flex-shrink-0 text-left ${statusFilter === 'delivered'
                        ? 'border-emerald-500/50 bg-emerald-500/10'
                        : 'border-white/10 bg-zinc-900/30 hover:border-emerald-500/30 hover:bg-emerald-500/5'
                        }`}
                >
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-emerald-500/20">
                            <Truck className="w-4 h-4 text-emerald-400" />
                        </div>
                        <span className="text-xs font-medium text-white/60 uppercase tracking-wider">Delivered</span>
                    </div>
                    <p className="text-3xl font-bold text-emerald-400 mt-2">{quickStats.delivered}</p>
                </button>

                <button
                    onClick={() => setStatusFilter(statusFilter === 'cancelled' ? 'all' : 'cancelled')}
                    className={`relative overflow-hidden p-4 rounded-2xl border transition-all group min-w-[150px] snap-start flex-shrink-0 text-left ${statusFilter === 'cancelled'
                        ? 'border-red-500/50 bg-red-500/10'
                        : 'border-white/10 bg-zinc-900/30 hover:border-red-500/30 hover:bg-red-500/5'
                        }`}
                >
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-red-500/20">
                            <XCircle className="w-4 h-4 text-red-400" />
                        </div>
                        <span className="text-xs font-medium text-white/60 uppercase tracking-wider">Cancelled</span>
                    </div>
                    <p className="text-3xl font-bold text-red-400 mt-2">{quickStats.cancelled}</p>
                </button>

                <div className="relative overflow-hidden p-4 rounded-2xl border border-white/10 bg-gradient-to-br from-emerald-900/20 via-zinc-900/30 to-amber-900/20 min-w-[150px] snap-start flex-shrink-0 text-left">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-emerald-500/5 via-transparent to-amber-500/5" />
                    <div className="relative">
                        <div className="flex items-center gap-2">
                            <div className="p-1.5 rounded-lg bg-gradient-to-r from-emerald-500/20 to-amber-500/20">
                                <IndianRupee className="w-4 h-4 text-emerald-400" />
                            </div>
                            <span className="text-xs font-medium text-white/60 uppercase tracking-wider">Revenue</span>
                        </div>
                        <p className="text-3xl font-bold bg-gradient-to-r from-emerald-400 to-amber-400 bg-clip-text text-transparent mt-2">
                            ₹{quickStats.totalRevenue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        </p>
                    </div>
                </div>
            </div>

            {/* Search and Filters - Premium Dark Design */}
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/30 backdrop-blur-sm">
                <div className="p-4">
                    <div className="flex flex-col sm:flex-row gap-3">
                        {/* Search */}
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                            <input
                                type="text"
                                placeholder="Search by customer name or order ID..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/10 bg-white/5 placeholder:text-white/30 text-white focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all text-sm"
                            />
                        </div>

                        {/* Clear Filters */}
                        {(searchQuery || statusFilter !== 'all') && (
                            <button
                                onClick={() => {
                                    setSearchQuery('');
                                    setStatusFilter('all');
                                }}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-white/60 hover:text-white text-sm font-medium transition-all"
                            >
                                <XCircle className="w-4 h-4" />
                                Clear Filters
                            </button>
                        )}
                    </div>

                    {/* Active Filter Indicator */}
                    {statusFilter !== 'all' && (
                        <div className="mt-3 flex items-center gap-2">
                            <span className="text-xs text-white/40">Filtering by:</span>
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${statusFilter === 'pending' ? 'bg-yellow-500/20 text-yellow-400' :
                                statusFilter === 'accepted' ? 'bg-blue-500/20 text-blue-400' :
                                    statusFilter === 'delivered' ? 'bg-emerald-500/20 text-emerald-400' :
                                        'bg-red-500/20 text-red-400'
                                }`}>
                                {statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1)}
                            </span>
                        </div>
                    )}
                </div>
            </div>

            {/* Redesigned Orders List */}
            <div className="space-y-4">
                {/* Section Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-2">
                    <h2 className="text-2xl md:text-3xl font-bold text-white tracking-tight">
                        <span className="block md:inline">{selectedMealType.charAt(0).toUpperCase() + selectedMealType.slice(1)} Orders</span>
                        <span className="text-zinc-500 text-lg md:text-xl font-medium block md:inline md:ml-4 mt-1 md:mt-0">
                            {format(new Date(selectedDate), 'd MMMM yyyy')}
                        </span>
                    </h2>
                    {selectableOrdersCount > 0 && (
                        <div className="text-sm text-zinc-500 self-start md:self-auto">
                            {selectedOrderIds.size > 0
                                ? <span className="text-emerald-500 font-medium">{selectedOrderIds.size} selected</span>
                                : 'Select orders for bulk actions'}
                        </div>
                    )}
                </div>

                {isLoading ? (
                    <div className="flex flex-col items-center justify-center py-20 bg-zinc-900/30 rounded-3xl border border-white/5">
                        <div className="w-10 h-10 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4" />
                        <p className="text-zinc-500 animate-pulse">Loading orders...</p>
                    </div>
                ) : filteredOrders.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 bg-zinc-900/30 rounded-3xl border border-white/5 text-zinc-500">
                        <Package className="w-12 h-12 mb-4 opacity-20" />
                        <p>No orders found for this selection</p>
                    </div>
                ) : (
                    <div className="bg-zinc-900/30 rounded-3xl border border-zinc-700 overflow-hidden">
                        {/* Table Headers (Desktop) */}
                        <div className="hidden md:grid grid-cols-[50px_1.5fr_2fr_1.5fr_1fr] gap-6 px-8 py-5 border-b border-zinc-700 text-xs font-bold text-white uppercase tracking-widest bg-zinc-900/50">
                            <div className="pt-0.5">
                                {selectableOrdersCount > 0 && (
                                    <button
                                        onClick={toggleSelectAll}
                                        className="hover:text-white transition-colors"
                                    >
                                        {selectedOrderIds.size === selectableOrdersCount && selectableOrdersCount > 0 ? (
                                            <CheckSquare className="w-4 h-4 text-emerald-500" />
                                        ) : (
                                            <Square className="w-4 h-4" />
                                        )}
                                    </button>
                                )}
                            </div>
                            <div className="flex items-center">Order ID</div>
                            <div className="flex items-center">Customer Name</div>
                            <div className="flex items-center">Status</div>
                            <div className="flex items-center justify-end">Amount</div>
                        </div>

                        {/* List Items */}
                        <div className="divide-y divide-zinc-700">
                            {filteredOrders.map((order) => {
                                const isSelectable = order.status === 'pending' || order.status === 'accepted';
                                const isSelected = selectedOrderIds.has(order.id);
                                const timeString = new Date(order.order_date).toLocaleTimeString('en-IN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: true
                                }).toLowerCase();

                                return (
                                    <div
                                        key={order.id}
                                        className={cn(
                                            "group flex flex-col md:grid md:grid-cols-[50px_1.5fr_2fr_1.5fr_1fr] gap-y-4 md:gap-6 px-6 py-5 md:py-6 transition-all duration-200",
                                            isSelected ? "bg-emerald-500/5 hover:bg-emerald-500/10" : "hover:bg-zinc-800/30"
                                        )}
                                    >
                                        {/* Mobile Top Row: Checkbox + ID + Amount */}
                                        <div className="flex md:hidden items-center justify-between mb-2">
                                            <div className="flex items-center gap-3">
                                                {isSelectable && (
                                                    <button onClick={() => toggleOrderSelection(order.id)}>
                                                        {isSelected ? (
                                                            <CheckSquare className="w-4 h-4 text-emerald-500" />
                                                        ) : (
                                                            <Square className="w-4 h-4 text-zinc-600" />
                                                        )}
                                                    </button>
                                                )}
                                                <span className="text-xs font-medium text-zinc-500">
                                                    #{order.id.substring(0, 8)}...
                                                </span>
                                            </div>
                                            <span className="font-bold text-white text-sm tracking-wide">
                                                ₹{Number(order.total_amount || 0).toFixed(2)}
                                            </span>
                                        </div>

                                        {/* Desktop Checkbox Column */}
                                        <div className="hidden md:flex items-center">
                                            {isSelectable && (
                                                <button
                                                    onClick={() => toggleOrderSelection(order.id)}
                                                    className="text-zinc-600 hover:text-white transition-colors"
                                                >
                                                    {isSelected ? (
                                                        <CheckSquare className="w-4 h-4 text-emerald-500" />
                                                    ) : (
                                                        <Square className="w-4 h-4" />
                                                    )}
                                                </button>
                                            )}
                                        </div>

                                        {/* Order ID (Desktop) */}
                                        <div className="hidden md:flex items-center">
                                            <span className="text-sm font-medium text-zinc-400 group-hover:text-zinc-300 transition-colors truncate">
                                                {order.id.substring(0, 10)}...
                                            </span>
                                        </div>

                                        {/* Customer Name + Time */}
                                        <div className="flex flex-col justify-center min-w-0">
                                            <span className="text-sm font-bold text-white group-hover:text-emerald-50 transition-colors truncate mb-1">
                                                {order.customer_name || 'Unknown User'}
                                            </span>
                                            <span className="text-[11px] font-medium text-zinc-500">
                                                {timeString}
                                            </span>
                                        </div>

                                        {/* Status & Actions */}
                                        <div className="flex items-center">
                                            {/* Loading State */}
                                            {updatingOrderId === order.id || (isBulkUpdating && isSelected) ? (
                                                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-800/50 border border-zinc-700">
                                                    <div className="w-3 h-3 border-2 border-zinc-500 border-t-transparent rounded-full animate-spin" />
                                                    <span className="text-xs text-zinc-400">Updating...</span>
                                                </div>
                                            ) : (
                                                <div className="flex items-center gap-3">
                                                    {/* Status Badge - Matching Screenshot */}
                                                    {order.status === 'delivered' && (
                                                        <span className="inline-flex items-center justify-center px-4 py-1.5 rounded-full text-[11px] font-bold bg-[#1a2e26] text-[#4ade80] border border-[#234f3a] tracking-wider uppercase shadow-[0_0_10px_rgba(74,222,128,0.1)]">
                                                            Delivered
                                                        </span>
                                                    )}
                                                    {order.status === 'cancelled_by_customer' && (
                                                        <span className="inline-flex items-center justify-center px-4 py-1.5 rounded-full text-[11px] font-bold bg-zinc-800/80 text-zinc-500 border border-zinc-700 tracking-wider uppercase">
                                                            Cancelled
                                                        </span>
                                                    )}
                                                    {order.status === 'cancelled_by_vendor' && (
                                                        <span className="inline-flex items-center justify-center px-4 py-1.5 rounded-full text-[11px] font-bold bg-red-950/30 text-red-500 border border-red-900/40 tracking-wider uppercase">
                                                            Cancelled
                                                        </span>
                                                    )}
                                                    {order.status === 'pending' && (
                                                        <div className="flex items-center gap-2">
                                                            <Button
                                                                size="sm"
                                                                onClick={() => handleStatusUpdate(order.id, 'accepted')}
                                                                className="h-8 px-4 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-lg shadow-blue-500/20 tracking-wide"
                                                            >
                                                                Accept
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                onClick={() => handleCancelClick(order)}
                                                                variant="destructive"
                                                                className="h-8 px-4 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold shadow-lg shadow-red-500/20 tracking-wide"
                                                            >
                                                                Cancel
                                                            </Button>
                                                        </div>
                                                    )}
                                                    {order.status === 'accepted' && (
                                                        <div className="flex items-center gap-2">
                                                            <Button
                                                                size="sm"
                                                                onClick={() => handleStatusUpdate(order.id, 'delivered')}
                                                                className="h-8 px-4 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-lg shadow-emerald-500/20 tracking-wide"
                                                            >
                                                                Deliver
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                onClick={() => handleCancelClick(order)}
                                                                variant="destructive"
                                                                className="h-8 px-4 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold shadow-lg shadow-red-500/20 tracking-wide"
                                                            >
                                                                Cancel
                                                            </Button>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {/* Amount (Desktop) */}
                                        <div className="hidden md:flex items-center justify-end text-sm font-bold text-white tracking-wide tabular-nums">
                                            ₹{Number(order.total_amount || 0).toFixed(2)}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            {/* Cancel Order Dialog */}
            {
                showCancelDialog && orderToCancel && (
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
                                        variant="destructive"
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
                )
            }
        </div >
    );
}
