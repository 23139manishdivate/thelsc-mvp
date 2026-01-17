'use client';

import React from 'react';
import type { VendorAvailabilityResponse } from '@/src/types';
import { STATUS_COLORS } from './types';
import { formatDate, getMonthDays, getAvailabilityStatus, isPastDate, isToday } from './utils';

interface CalendarGridProps {
    year: number;
    month: number;
    availabilityMap: Record<string, VendorAvailabilityResponse>;
    onDateClick: (date: Date) => void;
}

export function CalendarGrid({ year, month, availabilityMap, onDateClick }: CalendarGridProps) {
    const days = getMonthDays(year, month);
    const monthName = new Date(year, month).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric'
    });

    return (
        <div className="border border-[hsl(var(--border))] rounded-lg p-4">
            <h3 className="text-center font-semibold mb-4">{monthName}</h3>

            {/* Day headers */}
            <div className="grid grid-cols-7 gap-1 mb-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                    <div key={day} className="text-center text-xs font-medium text-muted-foreground py-1">
                        {day}
                    </div>
                ))}
            </div>

            {/* Calendar grid */}
            <div className="grid grid-cols-7 gap-1">
                {days.map((date, index) => {
                    if (!date) {
                        return <div key={`empty-${index}`} className="h-10" />;
                    }

                    const dateStr = formatDate(date);
                    const availability = getAvailabilityStatus(dateStr, availabilityMap);
                    const past = isPastDate(date);
                    const today = isToday(date);

                    return (
                        <button
                            key={dateStr}
                            onClick={() => onDateClick(date)}
                            disabled={past}
                            className={`
                h-10 rounded-md text-sm font-medium transition-all
                ${past
                                    ? 'opacity-40 cursor-not-allowed bg-muted'
                                    : `cursor-pointer hover:ring-2 hover:ring-primary ${STATUS_COLORS[availability.status]}`
                                }
                ${today ? 'ring-2 ring-primary' : ''}
              `}
                        >
                            {date.getDate()}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
