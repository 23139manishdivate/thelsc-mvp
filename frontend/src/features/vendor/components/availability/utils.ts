/**
 * Availability Utility Functions
 */

import type { VendorAvailabilityResponse } from '@/src/types';
import type { DayAvailability, AvailabilityStatus } from './types';

// Format date to YYYY-MM-DD (using local timezone, NOT UTC)
export const formatDate = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

// Parse date string to Date object
export const parseDate = (dateStr: string): Date => {
    const [year, month, day] = dateStr.split('-').map(Number);
    return new Date(year, month - 1, day);
};

// Check if date is in the past
export const isPastDate = (date: Date): boolean => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date < today;
};

// Check if date is today
export const isToday = (date: Date): boolean => {
    const today = new Date();
    return date.toDateString() === today.toDateString();
};

// Get days for a month grid
export const getMonthDays = (year: number, month: number): (Date | null)[] => {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const days: (Date | null)[] = [];

    // Add padding for days before the first day of month
    const startPadding = firstDay.getDay();
    for (let i = 0; i < startPadding; i++) {
        days.push(null);
    }

    // Add all days of the month
    for (let d = 1; d <= lastDay.getDate(); d++) {
        days.push(new Date(year, month, d));
    }

    return days;
};

// Get availability status for a date
export const getAvailabilityStatus = (
    dateStr: string,
    availabilityMap: Record<string, VendorAvailabilityResponse>
): DayAvailability => {
    const record = availabilityMap[dateStr];

    if (!record) {
        return {
            date: dateStr,
            status: 'available',
            lunchAvailable: true,
            dinnerAvailable: true,
            hasRecord: false,
        };
    }

    let status: AvailabilityStatus;
    if (record.lunch_available && record.dinner_available) {
        status = 'available';
    } else if (record.lunch_available && !record.dinner_available) {
        status = 'lunch_only';
    } else if (!record.lunch_available && record.dinner_available) {
        status = 'dinner_only';
    } else {
        status = 'unavailable';
    }

    return {
        date: dateStr,
        status,
        lunchAvailable: record.lunch_available,
        dinnerAvailable: record.dinner_available,
        hasRecord: true,
    };
};
