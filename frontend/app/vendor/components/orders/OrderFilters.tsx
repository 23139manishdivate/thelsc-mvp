'use client';

import React from 'react';
import { Search, XCircle, X } from 'lucide-react';
import type { OrderFiltersProps, StatusFilter } from './types';

/**
 * OrderFilters - Search and filter controls for orders
 * 
 * Features:
 * - Search by customer name or order ID
 * - Clear filters button
 * - Active filter indicator
 */
export function OrderFilters({
    searchQuery,
    onSearchChange,
    statusFilter,
    onStatusFilterChange,
    onClearFilters,
}: OrderFiltersProps) {
    const hasActiveFilters = searchQuery.trim() || statusFilter !== 'all';

    const statusColors: Record<StatusFilter, string> = {
        all: '',
        pending: 'bg-yellow-500/20 text-yellow-400',
        accepted: 'bg-blue-500/20 text-blue-400',
        delivered: 'bg-emerald-500/20 text-emerald-400',
        cancelled: 'bg-red-500/20 text-red-400',
    };

    return (
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/30 backdrop-blur-sm">
            <div className="p-4">
                <div className="flex flex-col sm:flex-row gap-3">
                    {/* Search Input */}
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                        <input
                            type="text"
                            placeholder="Search by customer name or order ID..."
                            value={searchQuery}
                            onChange={(e) => onSearchChange(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/10 bg-white/5 placeholder:text-white/30 text-white focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all text-sm"
                            aria-label="Search orders by customer name or order ID"
                        />
                    </div>

                    {/* Clear Filters Button */}
                    {hasActiveFilters && (
                        <button
                            onClick={onClearFilters}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-white/60 hover:text-white text-sm font-medium transition-all"
                            aria-label="Clear all filters"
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
                        <button
                            onClick={() => onStatusFilterChange('all')}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium cursor-pointer hover:opacity-80 transition-opacity ${statusColors[statusFilter]}`}
                            aria-label={`Remove ${statusFilter} filter`}
                        >
                            {statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1)}
                            <X className="w-3 h-3" />
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

export default OrderFilters;
