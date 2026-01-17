/**
 * Availability Types and Constants
 */

export type AvailabilityStatus = 'available' | 'lunch_only' | 'dinner_only' | 'unavailable';

export interface DayAvailability {
    date: string;
    status: AvailabilityStatus;
    lunchAvailable: boolean;
    dinnerAvailable: boolean;
    hasRecord: boolean;
}

export const STATUS_COLORS: Record<AvailabilityStatus, string> = {
    available: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
    lunch_only: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
    dinner_only: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400',
    unavailable: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
};

export const STATUS_LABELS: Record<AvailabilityStatus, string> = {
    available: 'Available',
    lunch_only: 'Lunch Only',
    dinner_only: 'Dinner Only',
    unavailable: 'Unavailable',
};
