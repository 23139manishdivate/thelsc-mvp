'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { CheckSquare, Square, CheckCircle, Truck } from 'lucide-react';
import type { Order, OrderStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

interface OrderTableRowProps {
    order: Order;
    isSelectable: boolean;
    isSelected: boolean;
    isUpdating: boolean;
    onToggleSelection: (orderId: string) => void;
    onStatusUpdate: (orderId: string, status: OrderStatus) => void;
    onCancelClick: (order: Order) => void;
}

/**
 * OrderTableRow - Individual order row component
 * 
 * Features:
 * - Checkbox selection for bulk actions
 * - Status badge with appropriate styling
 * - Action buttons based on order status
 * - Responsive layout (cards on mobile, table row on desktop)
 */
export function OrderTableRow({
    order,
    isSelectable,
    isSelected,
    isUpdating,
    onToggleSelection,
    onStatusUpdate,
    onCancelClick,
}: OrderTableRowProps) {
    const timeString = new Date(order.order_date).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    }).toLowerCase();

    const renderStatusBadge = () => {
        switch (order.status) {
            case 'delivered':
                return (
                    <span className="inline-flex items-center justify-center px-4 py-1.5 rounded-full text-[11px] font-bold bg-[#1a2e26] text-[#4ade80] border border-[#234f3a] tracking-wider uppercase shadow-[0_0_10px_rgba(74,222,128,0.1)]">
                        Delivered
                    </span>
                );
            case 'cancelled_by_customer':
                return (
                    <span className="inline-flex items-center justify-center px-4 py-1.5 rounded-full text-[11px] font-bold bg-zinc-800/80 text-zinc-500 border border-zinc-700 tracking-wider uppercase">
                        Cancelled
                    </span>
                );
            case 'cancelled_by_vendor':
                return (
                    <span className="inline-flex items-center justify-center px-4 py-1.5 rounded-full text-[11px] font-bold bg-red-950/30 text-red-500 border border-red-900/40 tracking-wider uppercase">
                        Cancelled
                    </span>
                );
            default:
                return null;
        }
    };

    const renderActions = () => {
        if (order.status === 'pending') {
            return (
                <div className="flex items-center gap-2">
                    <Button
                        size="sm"
                        onClick={() => onStatusUpdate(order.id, 'accepted')}
                        className="h-8 px-4 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-lg shadow-blue-500/20 tracking-wide"
                    >
                        <CheckCircle className="w-3.5 h-3.5 mr-1.5" />
                        Accept
                    </Button>
                    <Button
                        size="sm"
                        onClick={() => onCancelClick(order)}
                        variant="destructive"
                        className="h-8 px-4 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold shadow-lg shadow-red-500/20 tracking-wide"
                    >
                        Cancel
                    </Button>
                </div>
            );
        }

        if (order.status === 'accepted') {
            return (
                <div className="flex items-center gap-2">
                    <Button
                        size="sm"
                        onClick={() => onStatusUpdate(order.id, 'delivered')}
                        className="h-8 px-4 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-lg shadow-emerald-500/20 tracking-wide"
                    >
                        <Truck className="w-3.5 h-3.5 mr-1.5" />
                        Deliver
                    </Button>
                    <Button
                        size="sm"
                        onClick={() => onCancelClick(order)}
                        variant="destructive"
                        className="h-8 px-4 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold shadow-lg shadow-red-500/20 tracking-wide"
                    >
                        Cancel
                    </Button>
                </div>
            );
        }

        return renderStatusBadge();
    };

    return (
        <div
            className={cn(
                "group flex flex-col md:grid md:grid-cols-[50px_1.5fr_2fr_1.5fr_1fr] gap-y-4 md:gap-6 px-6 py-5 md:py-6 transition-all duration-200",
                isSelected ? "bg-emerald-500/5 hover:bg-emerald-500/10" : "hover:bg-zinc-800/30"
            )}
        >
            {/* Mobile Top Row: Checkbox + ID + Amount */}
            <div className="flex md:hidden items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                    {isSelectable && (
                        <button
                            onClick={() => onToggleSelection(order.id)}
                            aria-label={isSelected ? "Deselect order" : "Select order"}
                        >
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
                        onClick={() => onToggleSelection(order.id)}
                        className="text-zinc-600 hover:text-white transition-colors"
                        aria-label={isSelected ? "Deselect order" : "Select order"}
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
                {isUpdating ? (
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-800/50 border border-zinc-700">
                        <div className="w-3 h-3 border-2 border-zinc-500 border-t-transparent rounded-full animate-spin" />
                        <span className="text-xs text-zinc-400">Updating...</span>
                    </div>
                ) : (
                    <div className="flex items-center gap-3">
                        {renderActions()}
                    </div>
                )}
            </div>

            {/* Amount (Desktop) */}
            <div className="hidden md:flex items-center justify-end text-sm font-bold text-white tracking-wide tabular-nums">
                ₹{Number(order.total_amount || 0).toFixed(2)}
            </div>
        </div>
    );
}

export default OrderTableRow;
