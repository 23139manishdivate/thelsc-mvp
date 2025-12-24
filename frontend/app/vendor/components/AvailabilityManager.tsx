'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';
import type { VendorAvailabilityResponse, AvailabilityChangeResponse } from '@/lib/types';
import Button from '@/components/ui/button';
import Modal from '@/components/ui/modal';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { ChevronLeft, ChevronRight, AlertTriangle, Check, X } from 'lucide-react';
import { toast } from 'sonner';

type AvailabilityStatus = 'available' | 'lunch_only' | 'dinner_only' | 'unavailable';

interface DayAvailability {
    date: string;
    status: AvailabilityStatus;
    lunchAvailable: boolean;
    dinnerAvailable: boolean;
    hasRecord: boolean;
}

const STATUS_COLORS: Record<AvailabilityStatus, string> = {
    available: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
    lunch_only: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
    dinner_only: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400',
    unavailable: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
};

const STATUS_LABELS: Record<AvailabilityStatus, string> = {
    available: 'Available',
    lunch_only: 'Lunch Only',
    dinner_only: 'Dinner Only',
    unavailable: 'Unavailable',
};

export default function AvailabilityManager() {
    const [currentDate, setCurrentDate] = useState(new Date());
    const [availabilityMap, setAvailabilityMap] = useState<Record<string, VendorAvailabilityResponse>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [selectedDate, setSelectedDate] = useState<string | null>(null);
    const [showModal, setShowModal] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [pendingChange, setPendingChange] = useState<{
        date: string;
        lunchAvailable: boolean;
        dinnerAvailable: boolean;
    } | null>(null);

    // Get current month and next month
    const getDateRange = useCallback(() => {
        const today = new Date();
        const startDate = new Date(today.getFullYear(), today.getMonth(), 1);
        const endDate = new Date(today.getFullYear(), today.getMonth() + 2, 0); // End of next month
        return {
            startDate: formatDate(startDate),
            endDate: formatDate(endDate),
        };
    }, []);

    // Format date to YYYY-MM-DD (using local timezone, NOT UTC)
    const formatDate = (date: Date): string => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    // Parse date string to Date object
    const parseDate = (dateStr: string): Date => {
        const [year, month, day] = dateStr.split('-').map(Number);
        return new Date(year, month - 1, day);
    };

    // Load availability data
    const loadAvailability = useCallback(async () => {
        try {
            setIsLoading(true);
            const { startDate, endDate } = getDateRange();
            const records = await api.availability.get(startDate, endDate);

            const map: Record<string, VendorAvailabilityResponse> = {};
            for (const record of records) {
                map[record.date] = record;
            }
            setAvailabilityMap(map);
        } catch (error) {
            console.error('Failed to load availability:', error);
            toast.error('Failed to load availability data');
        } finally {
            setIsLoading(false);
        }
    }, [getDateRange]);

    useEffect(() => {
        loadAvailability();
    }, [loadAvailability]);

    // Get days for a month grid
    const getMonthDays = (year: number, month: number): (Date | null)[] => {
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
    const getAvailabilityStatus = (dateStr: string): DayAvailability => {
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

    // Check if date is in the past
    const isPastDate = (date: Date): boolean => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return date < today;
    };

    // Check if date is today
    const isToday = (date: Date): boolean => {
        const today = new Date();
        return date.toDateString() === today.toDateString();
    };

    // Handle date click
    const handleDateClick = (date: Date) => {
        if (isPastDate(date)) return;

        const dateStr = formatDate(date);
        setSelectedDate(dateStr);

        const availability = getAvailabilityStatus(dateStr);
        setPendingChange({
            date: dateStr,
            lunchAvailable: availability.lunchAvailable,
            dinnerAvailable: availability.dinnerAvailable,
        });
        setShowModal(true);
    };

    // Save availability change
    const handleSaveAvailability = async () => {
        if (!pendingChange) return;

        setIsSaving(true);
        try {
            const response: AvailabilityChangeResponse = await api.availability.set({
                date: pendingChange.date,
                lunch_available: pendingChange.lunchAvailable,
                dinner_available: pendingChange.dinnerAvailable,
            });

            // Update local state
            setAvailabilityMap(prev => ({
                ...prev,
                [response.availability.date]: response.availability,
            }));

            // Show success message
            if (response.affected_order_count > 0) {
                toast.warning(
                    `Availability updated. ${response.affected_order_count} customer(s) with affected orders have been notified.`,
                    { duration: 5000 }
                );
            } else {
                toast.success('Availability updated successfully');
            }

            setShowModal(false);
        } catch (error: any) {
            toast.error(error.response?.data?.detail || 'Failed to update availability');
        } finally {
            setIsSaving(false);
        }
    };

    // Reset availability (make fully available)
    const handleResetAvailability = async () => {
        if (!selectedDate) return;

        setIsSaving(true);
        try {
            await api.availability.reset(selectedDate);

            // Remove from local state
            setAvailabilityMap(prev => {
                const updated = { ...prev };
                delete updated[selectedDate];
                return updated;
            });

            toast.success('Availability reset to fully available');
            setShowModal(false);
        } catch (error: any) {
            toast.error(error.response?.data?.detail || 'Failed to reset availability');
        } finally {
            setIsSaving(false);
        }
    };

    // Navigate months
    const navigateMonth = (direction: 'prev' | 'next') => {
        setCurrentDate(prev => {
            const newDate = new Date(prev);
            newDate.setMonth(newDate.getMonth() + (direction === 'next' ? 1 : -1));
            return newDate;
        });
    };

    // Render calendar month
    const renderMonth = (year: number, month: number) => {
        const days = getMonthDays(year, month);
        const monthName = new Date(year, month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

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
                        const availability = getAvailabilityStatus(dateStr);
                        const past = isPastDate(date);
                        const today = isToday(date);

                        return (
                            <button
                                key={dateStr}
                                onClick={() => handleDateClick(date)}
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
    };

    if (isLoading) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Availability Calendar</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="text-center py-8">Loading availability...</div>
                </CardContent>
            </Card>
        );
    }

    const currentMonth = currentDate.getMonth();
    const currentYear = currentDate.getFullYear();

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle>Availability Calendar</CardTitle>
                    <div className="flex items-center gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => navigateMonth('prev')}
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => navigateMonth('next')}
                        >
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                {/* Legend */}
                <div className="flex flex-wrap gap-3 mb-6">
                    {(Object.entries(STATUS_LABELS) as [AvailabilityStatus, string][]).map(([status, label]) => (
                        <div key={status} className="flex items-center gap-2">
                            <div className={`w-4 h-4 rounded ${STATUS_COLORS[status]}`} />
                            <span className="text-sm text-muted-foreground">{label}</span>
                        </div>
                    ))}
                </div>

                {/* Calendar grid - two months side by side on larger screens */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {renderMonth(currentYear, currentMonth)}
                    {renderMonth(
                        currentMonth === 11 ? currentYear + 1 : currentYear,
                        currentMonth === 11 ? 0 : currentMonth + 1
                    )}
                </div>

                {/* Info text */}
                <p className="text-sm text-muted-foreground mt-4">
                    Click on a date to change your availability. Customers with affected orders will be automatically notified.
                </p>
            </CardContent>

            {/* Availability Edit Modal */}
            <Modal
                isOpen={showModal}
                onClose={() => setShowModal(false)}
                title={`Set Availability for ${selectedDate ? parseDate(selectedDate).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : ''}`}
            >
                {pendingChange && (
                    <div className="space-y-6">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between p-3 rounded-lg border border-[hsl(var(--border))]">
                                <span className="font-medium">Lunch</span>
                                <div className="flex gap-2">
                                    <Button
                                        size="sm"
                                        variant={pendingChange.lunchAvailable ? 'primary' : 'outline'}
                                        onClick={() => setPendingChange(prev => prev ? { ...prev, lunchAvailable: true } : null)}
                                    >
                                        <Check className="h-4 w-4 mr-1" />
                                        Available
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant={!pendingChange.lunchAvailable ? 'danger' : 'outline'}
                                        onClick={() => setPendingChange(prev => prev ? { ...prev, lunchAvailable: false } : null)}
                                    >
                                        <X className="h-4 w-4 mr-1" />
                                        Unavailable
                                    </Button>
                                </div>
                            </div>

                            <div className="flex items-center justify-between p-3 rounded-lg border border-[hsl(var(--border))]">
                                <span className="font-medium">Dinner</span>
                                <div className="flex gap-2">
                                    <Button
                                        size="sm"
                                        variant={pendingChange.dinnerAvailable ? 'primary' : 'outline'}
                                        onClick={() => setPendingChange(prev => prev ? { ...prev, dinnerAvailable: true } : null)}
                                    >
                                        <Check className="h-4 w-4 mr-1" />
                                        Available
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant={!pendingChange.dinnerAvailable ? 'danger' : 'outline'}
                                        onClick={() => setPendingChange(prev => prev ? { ...prev, dinnerAvailable: false } : null)}
                                    >
                                        <X className="h-4 w-4 mr-1" />
                                        Unavailable
                                    </Button>
                                </div>
                            </div>
                        </div>

                        {(!pendingChange.lunchAvailable || !pendingChange.dinnerAvailable) && (
                            <div className="flex items-start gap-2 p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg text-yellow-800 dark:text-yellow-200">
                                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                                <p className="text-sm">
                                    Marking yourself unavailable will notify any customers who have pending or accepted orders for this date and meal type.
                                </p>
                            </div>
                        )}

                        <div className="flex gap-2">
                            <Button
                                onClick={handleSaveAvailability}
                                isLoading={isSaving}
                                className="flex-1"
                            >
                                Save Changes
                            </Button>
                            {getAvailabilityStatus(pendingChange.date).hasRecord && (
                                <Button
                                    variant="outline"
                                    onClick={handleResetAvailability}
                                    isLoading={isSaving}
                                >
                                    Reset to Available
                                </Button>
                            )}
                        </div>
                    </div>
                )}
            </Modal>
        </Card>
    );
}

