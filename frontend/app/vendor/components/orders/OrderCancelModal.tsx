'use client';

import React from 'react';

import { Button } from '@/components/ui/button';
import Input from '@/components/ui/input';
import Modal from '@/components/ui/modal';
import type { OrderCancelModalProps } from './types';

/**
 * OrderCancelModal - Confirmation dialog for cancelling an order
 * 
 * Features:
 * - Requires cancellation reason
 * - Shows order ID for confirmation
 * - Loading state during update
 */
export function OrderCancelModal({
    isOpen,
    order,
    reason,
    onReasonChange,
    onConfirm,
    onCancel,
    isUpdating,
}: OrderCancelModalProps) {
    if (!isOpen || !order) return null;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onCancel}
            title="Cancel Order?"
            size="sm"
            description={`Confirm cancellation of order ${order.id.slice(0, 8).toUpperCase()}`}
        >
            <div className="space-y-4">
                <p className="text-[hsl(var(--muted-foreground))]">
                    Are you sure you want to cancel order #{order.id.slice(0, 8).toUpperCase()}?
                </p>

                <div>
                    <label
                        htmlFor="cancellation-reason"
                        className="block text-sm font-medium text-[hsl(var(--foreground))] mb-2"
                    >
                        Cancellation Reason (required)
                    </label>
                    <Input
                        id="cancellation-reason"
                        value={reason}
                        onChange={(e) => onReasonChange(e.target.value)}
                        placeholder="Enter reason for cancellation"
                        className="w-full"
                        aria-describedby="reason-helper"
                    />
                    <p id="reason-helper" className="sr-only">
                        Please provide a reason for cancelling this order
                    </p>
                </div>

                <div className="flex flex-col-reverse sm:flex-row gap-2 sm:gap-3 sm:justify-end pt-2">
                    <Button
                        variant="outline"
                        onClick={onCancel}
                        className="w-full sm:w-auto"
                    >
                        Keep Order
                    </Button>
                    <Button
                        variant="destructive"
                        onClick={onConfirm}
                        disabled={!reason.trim() || isUpdating}
                        className="bg-red-600 hover:bg-red-700 w-full sm:w-auto"
                    >
                        {isUpdating ? 'Cancelling...' : 'Yes, Cancel Order'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}

export default OrderCancelModal;
