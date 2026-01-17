'use client';

import React from 'react';
import { Clock, CheckCircle, Truck, XCircle, IndianRupee } from 'lucide-react';
import type { OrderQuickStatsProps } from './types';

/**
 * OrderQuickStats - Displays quick statistics cards for order overview
 * 
 * Features:
 * - Clickable cards for filtering by status
 * - Horizontal scroll on mobile, grid on desktop
 * - Revenue summary card with gradient styling
 */
export function OrderQuickStats({ stats, statusFilter, onStatusFilterChange }: OrderQuickStatsProps) {
    type ColorKey = 'yellow' | 'blue' | 'emerald' | 'red';

    const statCards: Array<{
        id: 'pending' | 'accepted' | 'delivered' | 'cancelled';
        label: string;
        value: number;
        icon: typeof Clock;
        color: ColorKey;
    }> = [
            {
                id: 'pending',
                label: 'Pending',
                value: stats.pending,
                icon: Clock,
                color: 'yellow',
            },
            {
                id: 'accepted',
                label: 'Accepted',
                value: stats.accepted,
                icon: CheckCircle,
                color: 'blue',
            },
            {
                id: 'delivered',
                label: 'Delivered',
                value: stats.delivered,
                icon: Truck,
                color: 'emerald',
            },
            {
                id: 'cancelled',
                label: 'Cancelled',
                value: stats.cancelled,
                icon: XCircle,
                color: 'red',
            },
        ];

    const colorClasses = {
        yellow: {
            active: 'border-yellow-500/50 bg-yellow-500/10',
            inactive: 'border-white/10 bg-zinc-900/30 hover:border-yellow-500/30 hover:bg-yellow-500/5',
            icon: 'bg-yellow-500/20',
            iconColor: 'text-yellow-400',
            value: 'text-yellow-400',
        },
        blue: {
            active: 'border-blue-500/50 bg-blue-500/10',
            inactive: 'border-white/10 bg-zinc-900/30 hover:border-blue-500/30 hover:bg-blue-500/5',
            icon: 'bg-blue-500/20',
            iconColor: 'text-blue-400',
            value: 'text-blue-400',
        },
        emerald: {
            active: 'border-emerald-500/50 bg-emerald-500/10',
            inactive: 'border-white/10 bg-zinc-900/30 hover:border-emerald-500/30 hover:bg-emerald-500/5',
            icon: 'bg-emerald-500/20',
            iconColor: 'text-emerald-400',
            value: 'text-emerald-400',
        },
        red: {
            active: 'border-red-500/50 bg-red-500/10',
            inactive: 'border-white/10 bg-zinc-900/30 hover:border-red-500/30 hover:bg-red-500/5',
            icon: 'bg-red-500/20',
            iconColor: 'text-red-400',
            value: 'text-red-400',
        },
    };

    return (
        <div className="flex overflow-x-auto pb-2 md:pb-0 gap-3 md:grid md:grid-cols-5 smart-scroll snap-x">
            {statCards.map((card) => {
                const colors = colorClasses[card.color];
                const isActive = statusFilter === card.id;
                const Icon = card.icon;

                return (
                    <button
                        key={card.id}
                        onClick={() => onStatusFilterChange(isActive ? 'all' : card.id)}
                        className={`relative overflow-hidden p-4 rounded-2xl border transition-all group min-w-[150px] snap-start shrink-0 text-left ${isActive ? colors.active : colors.inactive
                            }`}
                        aria-pressed={isActive}
                        aria-label={`Filter by ${card.label} orders. ${card.value} orders.`}
                    >
                        <div className="flex items-center gap-2">
                            <div className={`p-1.5 rounded-lg ${colors.icon}`}>
                                <Icon className={`w-4 h-4 ${colors.iconColor}`} />
                            </div>
                            <span className="text-xs font-medium text-white/60 uppercase tracking-wider">
                                {card.label}
                            </span>
                        </div>
                        <p className={`text-3xl font-bold ${colors.value} mt-2`}>
                            {card.value}
                        </p>
                    </button>
                );
            })}

            {/* Revenue Card */}
            <div className="relative overflow-hidden p-4 rounded-2xl border border-white/10 bg-linear-to-br from-emerald-900/20 via-zinc-900/30 to-amber-900/20 min-w-[150px] snap-start shrink-0 text-left">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,var(--tw-gradient-stops))] from-emerald-500/5 via-transparent to-amber-500/5" />
                <div className="relative">
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-linear-to-r from-emerald-500/20 to-amber-500/20">
                            <IndianRupee className="w-4 h-4 text-emerald-400" />
                        </div>
                        <span className="text-xs font-medium text-white/60 uppercase tracking-wider">
                            Revenue
                        </span>
                    </div>
                    <p className="text-3xl font-bold bg-linear-to-r from-emerald-400 to-amber-400 bg-clip-text text-transparent mt-2">
                        ₹{stats.totalRevenue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </p>
                </div>
            </div>
        </div>
    );
}

export default OrderQuickStats;
