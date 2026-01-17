'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';
import type { VendorAvailabilityResponse, AvailabilityChangeResponse } from '@/src/types';
import Button from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';

// Import extracted components
import { CalendarGrid } from './CalendarGrid';
import { AvailabilityModal } from './AvailabilityModal';
import { AvailabilityLegend } from './AvailabilityLegend';
import { formatDate, getAvailabilityStatus } from './utils';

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
        const endDate = new Date(today.getFullYear(), today.getMonth() + 2, 0);
        return {
            startDate: formatDate(startDate),
            endDate: formatDate(endDate),
        };
    }, []);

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

    // Check if date is in the past
    const isPastDate = (date: Date): boolean => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return date < today;
    };

    // Handle date click
    const handleDateClick = (date: Date) => {
        if (isPastDate(date)) return;

        const dateStr = formatDate(date);
        setSelectedDate(dateStr);

        const availability = getAvailabilityStatus(dateStr, availabilityMap);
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

            setAvailabilityMap(prev => ({
                ...prev,
                [response.availability.date]: response.availability,
            }));

            if (response.affected_order_count > 0) {
                toast.warning(
                    `Availability updated. ${response.affected_order_count} customer(s) with affected orders have been notified.`,
                    { duration: 5000 }
                );
            } else {
                toast.success('Availability updated successfully');
            }

            setShowModal(false);
        } catch (error: unknown) {
            const errorMessage = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail
                || (error as Error)?.message
                || 'Failed to update availability';
            toast.error(errorMessage);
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

            setAvailabilityMap(prev => {
                const updated = { ...prev };
                delete updated[selectedDate];
                return updated;
            });

            toast.success('Availability reset to fully available');
            setShowModal(false);
        } catch (error: unknown) {
            const errorMessage = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail
                || (error as Error)?.message
                || 'Failed to reset availability';
            toast.error(errorMessage);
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
                <AvailabilityLegend />

                {/* Calendar grid - two months side by side on larger screens */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <CalendarGrid
                        year={currentYear}
                        month={currentMonth}
                        availabilityMap={availabilityMap}
                        onDateClick={handleDateClick}
                    />
                    <CalendarGrid
                        year={currentMonth === 11 ? currentYear + 1 : currentYear}
                        month={currentMonth === 11 ? 0 : currentMonth + 1}
                        availabilityMap={availabilityMap}
                        onDateClick={handleDateClick}
                    />
                </div>

                {/* Info text */}
                <p className="text-sm text-muted-foreground mt-4">
                    Click on a date to change your availability. Customers with affected orders will be automatically notified.
                </p>
            </CardContent>

            {/* Availability Edit Modal */}
            <AvailabilityModal
                isOpen={showModal}
                onClose={() => setShowModal(false)}
                selectedDate={selectedDate}
                pendingChange={pendingChange}
                onPendingChange={setPendingChange}
                onSave={handleSaveAvailability}
                onReset={handleResetAvailability}
                isSaving={isSaving}
                hasExistingRecord={selectedDate ? getAvailabilityStatus(selectedDate, availabilityMap).hasRecord : false}
            />
        </Card>
    );
}
