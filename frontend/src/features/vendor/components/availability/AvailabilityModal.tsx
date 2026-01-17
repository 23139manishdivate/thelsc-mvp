'use client';

import React from 'react';
import Button from '@/components/ui/button';
import Modal from '@/components/ui/modal';
import { AlertTriangle, Check, X } from 'lucide-react';
import { parseDate } from './utils';

interface AvailabilityModalProps {
    isOpen: boolean;
    onClose: () => void;
    selectedDate: string | null;
    pendingChange: {
        date: string;
        lunchAvailable: boolean;
        dinnerAvailable: boolean;
    } | null;
    onPendingChange: (change: { date: string; lunchAvailable: boolean; dinnerAvailable: boolean } | null) => void;
    onSave: () => void;
    onReset: () => void;
    isSaving: boolean;
    hasExistingRecord: boolean;
}

export function AvailabilityModal({
    isOpen,
    onClose,
    selectedDate,
    pendingChange,
    onPendingChange,
    onSave,
    onReset,
    isSaving,
    hasExistingRecord,
}: AvailabilityModalProps) {
    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={`Set Availability for ${selectedDate ? parseDate(selectedDate).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : ''}`}
        >
            {pendingChange && (
                <div className="space-y-6">
                    <div className="space-y-4">
                        {/* Lunch Toggle */}
                        <div className="flex items-center justify-between p-3 rounded-lg border border-[hsl(var(--border))]">
                            <span className="font-medium">Lunch</span>
                            <div className="flex gap-2">
                                <Button
                                    size="sm"
                                    variant={pendingChange.lunchAvailable ? 'primary' : 'outline'}
                                    onClick={() => onPendingChange({ ...pendingChange, lunchAvailable: true })}
                                >
                                    <Check className="h-4 w-4 mr-1" />
                                    Available
                                </Button>
                                <Button
                                    size="sm"
                                    variant={!pendingChange.lunchAvailable ? 'danger' : 'outline'}
                                    onClick={() => onPendingChange({ ...pendingChange, lunchAvailable: false })}
                                >
                                    <X className="h-4 w-4 mr-1" />
                                    Unavailable
                                </Button>
                            </div>
                        </div>

                        {/* Dinner Toggle */}
                        <div className="flex items-center justify-between p-3 rounded-lg border border-[hsl(var(--border))]">
                            <span className="font-medium">Dinner</span>
                            <div className="flex gap-2">
                                <Button
                                    size="sm"
                                    variant={pendingChange.dinnerAvailable ? 'primary' : 'outline'}
                                    onClick={() => onPendingChange({ ...pendingChange, dinnerAvailable: true })}
                                >
                                    <Check className="h-4 w-4 mr-1" />
                                    Available
                                </Button>
                                <Button
                                    size="sm"
                                    variant={!pendingChange.dinnerAvailable ? 'danger' : 'outline'}
                                    onClick={() => onPendingChange({ ...pendingChange, dinnerAvailable: false })}
                                >
                                    <X className="h-4 w-4 mr-1" />
                                    Unavailable
                                </Button>
                            </div>
                        </div>
                    </div>

                    {/* Warning */}
                    {(!pendingChange.lunchAvailable || !pendingChange.dinnerAvailable) && (
                        <div className="flex items-start gap-2 p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg text-yellow-800 dark:text-yellow-200">
                            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                            <p className="text-sm">
                                Marking yourself unavailable will notify any customers who have pending or accepted orders for this date and meal type.
                            </p>
                        </div>
                    )}

                    {/* Actions */}
                    <div className="flex gap-2">
                        <Button
                            onClick={onSave}
                            isLoading={isSaving}
                            className="flex-1"
                        >
                            Save Changes
                        </Button>
                        {hasExistingRecord && (
                            <Button
                                variant="outline"
                                onClick={onReset}
                                isLoading={isSaving}
                            >
                                Reset to Available
                            </Button>
                        )}
                    </div>
                </div>
            )}
        </Modal>
    );
}
