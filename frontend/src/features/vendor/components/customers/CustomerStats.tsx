'use client';

import React from 'react';
import { Star } from 'lucide-react';
import type { VendorCustomerDirectoryItem } from '@/src/types';

interface CustomerStatsProps {
    customers: VendorCustomerDirectoryItem[];
}

export function CustomerStats({ customers }: CustomerStatsProps) {
    const subscriberCount = customers.filter(c => c.is_subscriber).length;

    return (
        <div className="grid grid-cols-2 gap-4 w-full md:w-auto md:flex">
            <div className="bg-linear-to-br from-[hsl(var(--muted))/0.5] to-[hsl(var(--background))] border border-white/10 px-4 md:px-6 py-3 rounded-xl text-center shadow-sm flex-1">
                <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-semibold mb-1">
                    Total Customers
                </p>
                <p className="text-2xl font-bold text-foreground">{customers.length}</p>
            </div>
            <div className="bg-linear-to-br from-amber-500/10 to-transparent border border-amber-500/20 px-4 md:px-6 py-3 rounded-xl text-center shadow-sm relative overflow-hidden flex-1">
                <div className="absolute top-0 right-0 w-8 h-8 bg-amber-500/20 blur-xl rounded-full" />
                <p className="text-[10px] text-amber-500 uppercase tracking-widest font-bold mb-1">
                    Subscribers
                </p>
                <p className="text-2xl font-bold text-amber-400">{subscriberCount}</p>
            </div>
        </div>
    );
}
