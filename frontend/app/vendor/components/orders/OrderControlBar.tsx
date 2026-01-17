'use client';

import React, { useState } from 'react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import Badge from '@/components/ui/badge';
import {
    Calendar as CalendarIcon,
    CheckCircle,
    Truck,
    RefreshCw,
    Download,
    ChevronDown
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { OrderControlBarProps } from './types';

/**
 * OrderControlBar - Main control bar with date picker, meal type toggle, and bulk actions
 * 
 * Features:
 * - Date picker with calendar popover
 * - Lunch/Dinner toggle with order counts
 * - Bulk accept and deliver buttons
 * - Refresh and export buttons
 * - Responsive layout
 */
export function OrderControlBar({
    selectedDate,
    onDateChange,
    selectedMealType,
    onMealTypeChange,
    lunchCount,
    dinnerCount,
    pendingCount,
    acceptedCount,
    selectedCount,
    onBulkAccept,
    onBulkDeliver,
    onRefresh,
    onExport,
    isLoading,
    isBulkUpdating,
    hasFilteredOrders,
}: OrderControlBarProps) {
    const [calendarOpen, setCalendarOpen] = useState(false);

    const handleDateSelect = (date: Date | undefined) => {
        if (date) {
            const dateStr = format(date, 'yyyy-MM-dd');
            onDateChange(dateStr);
            setCalendarOpen(false);
        }
    };

    return (
        <div className="relative overflow-hidden rounded-2xl bg-linear-to-br from-zinc-900/80 via-zinc-900/60 to-zinc-800/40 border border-white/10 backdrop-blur-xl shadow-2xl">
            {/* Subtle gradient overlay */}
            <div className="absolute inset-0 bg-linear-to-r from-emerald-500/5 via-transparent to-amber-500/5 pointer-events-none" />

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
                                        aria-label="Select date for orders"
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
                                onClick={onRefresh}
                                disabled={isLoading}
                                className="h-11 w-11 p-0 border-zinc-700 bg-zinc-900 hover:bg-zinc-800 hover:text-white shrink-0 rounded-2xl md:hidden"
                                title="Refresh orders"
                                aria-label="Refresh orders"
                            >
                                <RefreshCw className={cn("w-4 h-4", isLoading && "animate-spin")} />
                            </Button>
                            <Button
                                variant="outline"
                                onClick={onExport}
                                disabled={!hasFilteredOrders}
                                className="h-11 w-11 p-0 border-zinc-700 bg-zinc-900 hover:bg-zinc-800 hover:text-white shrink-0 rounded-2xl md:hidden"
                                aria-label="Export orders to CSV"
                            >
                                <Download className="w-4 h-4" />
                            </Button>
                        </div>

                        {/* Meal Type Toggle */}
                        <div
                            className="flex bg-zinc-950/50 p-1.5 rounded-2xl border border-zinc-800 w-full md:w-auto h-11 items-center"
                            role="tablist"
                            aria-label="Meal type selection"
                        >
                            <button
                                role="tab"
                                aria-selected={selectedMealType === 'lunch'}
                                onClick={() => onMealTypeChange('lunch')}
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
                                    {lunchCount}
                                </span>
                            </button>
                            <div className="w-px h-5 bg-zinc-800 mx-1" aria-hidden="true" />
                            <button
                                role="tab"
                                aria-selected={selectedMealType === 'dinner'}
                                onClick={() => onMealTypeChange('dinner')}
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
                                    {dinnerCount}
                                </span>
                            </button>
                        </div>
                    </div>

                    {/* Right Group: Actions */}
                    <div className="flex items-center gap-2 w-full xl:w-auto overflow-x-auto pb-1 xl:pb-0">
                        {pendingCount > 0 && (
                            <Button
                                onClick={onBulkAccept}
                                disabled={isBulkUpdating}
                                className="h-11 bg-blue-600 hover:bg-blue-500 text-white border-0 gap-2 whitespace-nowrap rounded-2xl flex-1 md:flex-none"
                            >
                                <CheckCircle className="w-4 h-4" />
                                Accept All
                                <Badge variant="secondary" className="bg-white/20 hover:bg-white/30 text-white ml-1">
                                    {selectedCount > 0 ? selectedCount : pendingCount}
                                </Badge>
                            </Button>
                        )}

                        {acceptedCount > 0 && (
                            <Button
                                onClick={onBulkDeliver}
                                disabled={isBulkUpdating}
                                className="h-11 bg-emerald-600 hover:bg-emerald-500 text-white border-0 gap-2 whitespace-nowrap rounded-2xl flex-1 md:flex-none"
                            >
                                <Truck className="w-4 h-4" />
                                Deliver All
                                <Badge variant="secondary" className="bg-white/20 hover:bg-white/30 text-white ml-1">
                                    {selectedCount > 0 ? selectedCount : acceptedCount}
                                </Badge>
                            </Button>
                        )}

                        <div className="w-px h-8 bg-zinc-800 mx-2 hidden md:block" aria-hidden="true" />

                        <Button
                            variant="outline"
                            onClick={onRefresh}
                            disabled={isLoading}
                            className="h-11 w-11 p-0 border-zinc-700 bg-zinc-900 hover:bg-zinc-800 hover:text-white shrink-0 rounded-2xl hidden md:flex"
                            title="Refresh orders"
                            aria-label="Refresh orders"
                        >
                            <RefreshCw className={cn("w-4 h-4", isLoading && "animate-spin")} />
                        </Button>

                        <Button
                            variant="outline"
                            onClick={onExport}
                            disabled={!hasFilteredOrders}
                            className="h-11 border-zinc-700 bg-zinc-900 hover:bg-zinc-800 hover:text-white gap-2 rounded-2xl hidden md:flex"
                            aria-label="Export orders to CSV"
                        >
                            <Download className="w-4 h-4" />
                            <span className="hidden sm:inline">Export</span>
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default OrderControlBar;
