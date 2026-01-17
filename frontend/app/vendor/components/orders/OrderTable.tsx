'use client';

import React from 'react';
import { format } from 'date-fns';
import { Package, CheckSquare, Square } from 'lucide-react';
import type { Order, OrderStatus } from '@/lib/types';
import { OrderTableRow } from './OrderTableRow';
import type { MealType } from './types';

interface OrderTableProps {
    orders: Order[];
    selectedDate: string;
    selectedMealType: MealType;
    selectedOrderIds: Set<string>;
    updatingOrderId: string | null;
    isBulkUpdating: boolean;
    isLoading: boolean;
    onToggleSelection: (orderId: string) => void;
    onToggleSelectAll: () => void;
    onStatusUpdate: (orderId: string, status: OrderStatus) => void;
    onCancelClick: (order: Order) => void;
}

/**
 * OrderTable - Displays list of orders with headers and rows
 * 
 * Features:
 * - Table header with select all checkbox
 * - Loading and empty states
 * - Responsive table/card layout
 * - Integration with OrderTableRow
 */
export function OrderTable({
    orders,
    selectedDate,
    selectedMealType,
    selectedOrderIds,
    updatingOrderId,
    isBulkUpdating,
    isLoading,
    onToggleSelection,
    onToggleSelectAll,
    onStatusUpdate,
    onCancelClick,
}: OrderTableProps) {
    const selectableOrders = orders.filter(o =>
        o.status === 'pending' || o.status === 'accepted'
    );
    const selectableCount = selectableOrders.length;
    const allSelected = selectedOrderIds.size === selectableCount && selectableCount > 0;

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center py-20 bg-zinc-900/30 rounded-3xl border border-white/5">
                <div className="w-10 h-10 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4" />
                <p className="text-zinc-500 animate-pulse">Loading orders...</p>
            </div>
        );
    }

    if (orders.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-24 bg-zinc-900/30 rounded-3xl border border-white/5 text-zinc-500">
                <Package className="w-12 h-12 mb-4 opacity-20" aria-hidden="true" />
                <p>No orders found for this selection</p>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {/* Section Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-2">
                <h2 className="text-2xl md:text-3xl font-bold text-white tracking-tight">
                    <span className="block md:inline">
                        {selectedMealType.charAt(0).toUpperCase() + selectedMealType.slice(1)} Orders
                    </span>
                    <span className="text-zinc-500 text-lg md:text-xl font-medium block md:inline md:ml-4 mt-1 md:mt-0">
                        {format(new Date(selectedDate), 'd MMMM yyyy')}
                    </span>
                </h2>
                {selectableCount > 0 && (
                    <div className="text-sm text-zinc-500 self-start md:self-auto">
                        {selectedOrderIds.size > 0
                            ? <span className="text-emerald-500 font-medium">{selectedOrderIds.size} selected</span>
                            : 'Select orders for bulk actions'}
                    </div>
                )}
            </div>

            {/* Table */}
            <div className="bg-zinc-900/30 rounded-3xl border border-zinc-700 overflow-hidden">
                {/* Table Headers (Desktop) */}
                <div className="hidden md:grid grid-cols-[50px_1.5fr_2fr_1.5fr_1fr] gap-6 px-8 py-5 border-b border-zinc-700 text-xs font-bold text-white uppercase tracking-widest bg-zinc-900/50">
                    <div className="pt-0.5">
                        {selectableCount > 0 && (
                            <button
                                onClick={onToggleSelectAll}
                                className="hover:text-white transition-colors"
                                aria-label={allSelected ? "Deselect all orders" : "Select all orders"}
                            >
                                {allSelected ? (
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
                    {orders.map((order) => {
                        const isSelectable = order.status === 'pending' || order.status === 'accepted';
                        const isSelected = selectedOrderIds.has(order.id);
                        const isUpdating = updatingOrderId === order.id || (isBulkUpdating && isSelected);

                        return (
                            <OrderTableRow
                                key={order.id}
                                order={order}
                                isSelectable={isSelectable}
                                isSelected={isSelected}
                                isUpdating={isUpdating}
                                onToggleSelection={onToggleSelection}
                                onStatusUpdate={onStatusUpdate}
                                onCancelClick={onCancelClick}
                            />
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

export default OrderTable;
