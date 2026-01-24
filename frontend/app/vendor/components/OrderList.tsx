'use client';

/**
 * OrderList - Main order management container component
 * 
 * This is a refactored version of the original 863-line component.
 * It now uses decomposed sub-components for better maintainability:
 * 
 * - OrderControlBar: Date picker, meal type toggle, bulk actions
 * - OrderQuickStats: Quick stat cards with filter functionality
 * - OrderFilters: Search and status filter controls
 * - OrderTable: Order list with selection and actions
 * - OrderCancelModal: Cancellation confirmation dialog
 * 
 * @module app/vendor/components/OrderList
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import api from '@/lib/api';
import type { Order, OrderStatus, UpdateOrderStatusRequest } from '@/lib/types';
import { useAuth } from '@/contexts/AuthContext';
import { getISTDateString } from '@/lib/dateUtils';

// Import decomposed components
import {
    OrderControlBar,
    OrderQuickStats,
    OrderFilters,
    OrderTable,
    OrderCancelModal,
    calculateQuickStats,
    filterOrders,
    exportOrdersToCSV,
    type MealType,
    type StatusFilter,
} from './orders';

export default function OrderList() {
    const { isSynced } = useAuth();

    // Core state
    const [orders, setOrders] = useState<Order[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedDate, setSelectedDate] = useState(getISTDateString());
    const [selectedMealType, setSelectedMealType] = useState<MealType>('lunch');

    // Status update state
    const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

    // Cancel dialog state
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [orderToCancel, setOrderToCancel] = useState<Order | null>(null);
    const [cancellationReason, setCancellationReason] = useState('');

    // Filter state
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

    // Selection state
    const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
    const [isBulkUpdating, setIsBulkUpdating] = useState(false);

    /**
     * Load orders from API
     */
    const loadOrders = useCallback(async (silent = false) => {
        if (!isSynced) return;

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
    }, [selectedDate, orders.length, isSynced]);

    // Load orders on mount and when date changes
    useEffect(() => {
        loadOrders();

        // Poll every 10 seconds for updates
        const timer = setInterval(() => {
            if (document.visibilityState === 'visible') {
                loadOrders(true); // Silent refresh
            }
        }, 10000);

        return () => clearInterval(timer);
    }, [loadOrders, selectedDate]);

    // Calculate quick stats
    const quickStats = useMemo(
        () => calculateQuickStats(orders, selectedMealType),
        [orders, selectedMealType]
    );

    // Filter orders
    const filteredOrders = useMemo(
        () => filterOrders(orders, selectedMealType, searchQuery, statusFilter),
        [orders, selectedMealType, searchQuery, statusFilter]
    );

    // Get actionable orders for bulk actions
    const pendingOrders = useMemo(
        () => filteredOrders.filter(o => o.status === 'pending'),
        [filteredOrders]
    );

    const acceptedOrders = useMemo(
        () => filteredOrders.filter(o => o.status === 'accepted'),
        [filteredOrders]
    );

    /**
     * Update order status with OPTIMISTIC UI
     * Updates UI immediately, reverts on failure
     */
    const handleStatusUpdate = useCallback(async (orderId: string, newStatus: OrderStatus) => {
        // Find the order and store previous state for potential rollback
        const previousOrder = orders.find(o => o.id === orderId);
        if (!previousOrder) return;

        const previousStatus = previousOrder.status;

        // 1. OPTIMISTIC UPDATE - Update UI immediately
        setOrders(prev => prev.map(order =>
            order.id === orderId
                ? { ...order, status: newStatus }
                : order
        ));
        setUpdatingOrderId(orderId);

        try {
            // 2. Make API call
            const updateData: UpdateOrderStatusRequest = { status: newStatus };
            if (newStatus === 'cancelled_by_vendor') {
                updateData.cancellation_reason = cancellationReason || 'Order cancelled by vendor';
            }
            await api.vendor.updateOrderStatus(orderId, updateData);

            // 3. SUCCESS - Confirm update and refresh to sync with server
            setShowCancelDialog(false);
            setOrderToCancel(null);
            setCancellationReason('');

            // Silent refresh to ensure sync with server state
            loadOrders(true);
        } catch (error: unknown) {
            // 4. FAILURE - Revert to previous state
            console.error('Error updating order:', error);
            setOrders(prev => prev.map(order =>
                order.id === orderId
                    ? { ...order, status: previousStatus }
                    : order
            ));

            const errorMessage = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail
                || 'Failed to update order status';
            alert(errorMessage);
        } finally {
            setUpdatingOrderId(null);
        }
    }, [cancellationReason, loadOrders, orders]);

    /**
     * Bulk accept pending orders with OPTIMISTIC UI
     */
    const handleBulkAccept = useCallback(async () => {
        const orderIds = selectedOrderIds.size > 0
            ? Array.from(selectedOrderIds).filter(id =>
                orders.find(o => o.id === id)?.status === 'pending'
            )
            : pendingOrders.map(o => o.id);

        if (orderIds.length === 0) {
            alert('No pending orders to accept');
            return;
        }

        // Store previous states for rollback
        const previousOrders = [...orders];

        // 1. OPTIMISTIC UPDATE - Update UI immediately
        setOrders(prev => prev.map(order =>
            orderIds.includes(order.id)
                ? { ...order, status: 'accepted' as OrderStatus }
                : order
        ));
        setIsBulkUpdating(true);

        try {
            // 2. Make API call
            const result = await api.vendor.bulkUpdateOrderStatus(orderIds, 'accepted');

            // 3. SUCCESS - Handle partial failures
            if (result.failed_count > 0) {
                alert(`Accepted ${result.updated_count} orders. ${result.failed_count} failed.`);
                // Refresh to get accurate state for failed orders
                loadOrders(true);
            }
            setSelectedOrderIds(new Set());
        } catch (error: unknown) {
            // 4. FAILURE - Revert to previous state
            console.error('Bulk accept error:', error);
            setOrders(previousOrders);
            const errorMessage = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail
                || 'Failed to accept orders';
            alert(errorMessage);
        } finally {
            setIsBulkUpdating(false);
        }
    }, [selectedOrderIds, orders, pendingOrders, loadOrders]);

    /**
     * Bulk deliver accepted orders with OPTIMISTIC UI
     */
    const handleBulkDeliver = useCallback(async () => {
        const orderIds = selectedOrderIds.size > 0
            ? Array.from(selectedOrderIds).filter(id =>
                orders.find(o => o.id === id)?.status === 'accepted'
            )
            : acceptedOrders.map(o => o.id);

        if (orderIds.length === 0) {
            alert('No accepted orders to deliver');
            return;
        }

        // Store previous states for rollback
        const previousOrders = [...orders];

        // 1. OPTIMISTIC UPDATE - Update UI immediately
        setOrders(prev => prev.map(order =>
            orderIds.includes(order.id)
                ? { ...order, status: 'delivered' as OrderStatus }
                : order
        ));
        setIsBulkUpdating(true);

        try {
            // 2. Make API call
            const result = await api.vendor.bulkUpdateOrderStatus(orderIds, 'delivered');

            // 3. SUCCESS - Handle partial failures
            if (result.failed_count > 0) {
                alert(`Delivered ${result.updated_count} orders. ${result.failed_count} failed.`);
                // Refresh to get accurate state for failed orders
                loadOrders(true);
            }
            setSelectedOrderIds(new Set());
        } catch (error: unknown) {
            // 4. FAILURE - Revert to previous state
            console.error('Bulk deliver error:', error);
            setOrders(previousOrders);
            const errorMessage = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail
                || 'Failed to deliver orders';
            alert(errorMessage);
        } finally {
            setIsBulkUpdating(false);
        }
    }, [selectedOrderIds, orders, acceptedOrders, loadOrders]);

    /**
     * Toggle order selection
     */
    const toggleOrderSelection = useCallback((orderId: string) => {
        setSelectedOrderIds(prev => {
            const newSelected = new Set(prev);
            if (newSelected.has(orderId)) {
                newSelected.delete(orderId);
            } else {
                newSelected.add(orderId);
            }
            return newSelected;
        });
    }, []);

    /**
     * Toggle select all
     */
    const toggleSelectAll = useCallback(() => {
        const selectableOrders = filteredOrders.filter(o =>
            o.status === 'pending' || o.status === 'accepted'
        );
        if (selectedOrderIds.size === selectableOrders.length && selectableOrders.length > 0) {
            setSelectedOrderIds(new Set());
        } else {
            setSelectedOrderIds(new Set(selectableOrders.map(o => o.id)));
        }
    }, [filteredOrders, selectedOrderIds.size]);

    /**
     * Handle cancel click
     */
    const handleCancelClick = useCallback((order: Order) => {
        setOrderToCancel(order);
        setShowCancelDialog(true);
    }, []);

    /**
     * Confirm cancellation
     */
    const confirmCancel = useCallback(() => {
        if (orderToCancel) {
            handleStatusUpdate(orderToCancel.id, 'cancelled_by_vendor');
        }
    }, [orderToCancel, handleStatusUpdate]);

    /**
     * Clear filters
     */
    const clearFilters = useCallback(() => {
        setSearchQuery('');
        setStatusFilter('all');
    }, []);

    /**
     * Export orders to CSV
     */
    const handleExport = useCallback(() => {
        exportOrdersToCSV(filteredOrders, selectedDate, selectedMealType);
    }, [filteredOrders, selectedDate, selectedMealType]);

    return (
        <div className="space-y-6">
            {/* Control Bar */}
            <OrderControlBar
                selectedDate={selectedDate}
                onDateChange={setSelectedDate}
                selectedMealType={selectedMealType}
                onMealTypeChange={setSelectedMealType}
                lunchCount={orders.filter(o => o.meal_type === 'lunch').length}
                dinnerCount={orders.filter(o => o.meal_type === 'dinner').length}
                pendingCount={pendingOrders.length}
                acceptedCount={acceptedOrders.length}
                selectedCount={selectedOrderIds.size}
                onBulkAccept={handleBulkAccept}
                onBulkDeliver={handleBulkDeliver}
                onRefresh={() => loadOrders(false)}
                onExport={handleExport}
                isLoading={isLoading}
                isBulkUpdating={isBulkUpdating}
                hasFilteredOrders={filteredOrders.length > 0}
            />

            {/* Quick Stats */}
            <OrderQuickStats
                stats={quickStats}
                statusFilter={statusFilter}
                onStatusFilterChange={setStatusFilter}
            />

            {/* Search and Filters */}
            <OrderFilters
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                statusFilter={statusFilter}
                onStatusFilterChange={setStatusFilter}
                onClearFilters={clearFilters}
            />

            {/* Orders Table */}
            <OrderTable
                orders={filteredOrders}
                selectedDate={selectedDate}
                selectedMealType={selectedMealType}
                selectedOrderIds={selectedOrderIds}
                updatingOrderId={updatingOrderId}
                isBulkUpdating={isBulkUpdating}
                isLoading={isLoading}
                onToggleSelection={toggleOrderSelection}
                onToggleSelectAll={toggleSelectAll}
                onStatusUpdate={handleStatusUpdate}
                onCancelClick={handleCancelClick}
            />

            {/* Cancel Confirmation Modal */}
            <OrderCancelModal
                isOpen={showCancelDialog}
                order={orderToCancel}
                reason={cancellationReason}
                onReasonChange={setCancellationReason}
                onConfirm={confirmCancel}
                onCancel={() => {
                    setShowCancelDialog(false);
                    setOrderToCancel(null);
                    setCancellationReason('');
                }}
                isUpdating={orderToCancel ? updatingOrderId === orderToCancel.id : false}
            />
        </div>
    );
}
