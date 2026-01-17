'use client';

import React from 'react';
import { STATUS_COLORS, STATUS_LABELS, type AvailabilityStatus } from './types';

export function AvailabilityLegend() {
    return (
        <div className="flex flex-wrap gap-3 mb-6">
            {(Object.entries(STATUS_LABELS) as [AvailabilityStatus, string][]).map(([status, label]) => (
                <div key={status} className="flex items-center gap-2">
                    <div className={`w-4 h-4 rounded ${STATUS_COLORS[status]}`} />
                    <span className="text-sm text-muted-foreground">{label}</span>
                </div>
            ))}
        </div>
    );
}
