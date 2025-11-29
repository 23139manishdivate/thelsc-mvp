'use client';

import React, { useState, useEffect } from 'react';
import api from '@/lib/api';
import type { VendorCustomer } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { User, MapPin, IndianRupee, ShoppingBag } from 'lucide-react';

export default function CustomerList() {
    const [customers, setCustomers] = useState<VendorCustomer[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        loadCustomers();
    }, []);

    const loadCustomers = async () => {
        setIsLoading(true);
        try {
            const data = await api.vendor.getCustomers();
            setCustomers(data);
        } catch (error) {
            console.error('Error loading customers:', error);
        } finally {
            setIsLoading(false);
        }
    };

    if (isLoading) {
        return (
            <div className="text-center py-12">
                <div className="w-12 h-12 border-4 border-[hsl(var(--primary))] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                <p className="text-[hsl(var(--muted-foreground))]">Loading customers...</p>
            </div>
        );
    }

    if (customers.length === 0) {
        return (
            <Card>
                <CardContent className="py-12 text-center">
                    <User className="w-16 h-16 mx-auto mb-4 text-[hsl(var(--muted-foreground))] opacity-50" />
                    <h3 className="text-xl font-semibold text-[hsl(var(--foreground))] mb-2">
                        No Customers Yet
                    </h3>
                    <p className="text-[hsl(var(--muted-foreground))]">
                        Customers who set you as their default vendor will appear here
                    </p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold text-[hsl(var(--foreground))]">
                    My Customers ({customers.length})
                </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {customers.map((customer) => (
                    <Card key={customer.customer_id} hover>
                        <CardContent className="p-6">
                            {/* Customer Name */}
                            <div className="flex items-start gap-3 mb-4">
                                <div className="w-12 h-12 rounded-full bg-[hsl(var(--primary))]/10 flex items-center justify-center flex-shrink-0">
                                    <User className="w-6 h-6 text-[hsl(var(--primary))]" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h4 className="font-semibold text-[hsl(var(--foreground))] truncate">
                                        {customer.customer_name}
                                    </h4>
                                    <p className="text-xs text-[hsl(var(--muted-foreground))]">
                                        Regular Customer
                                    </p>
                                </div>
                            </div>

                            {/* Customer Address */}
                            <div className="flex items-start gap-2 mb-4">
                                <MapPin className="w-4 h-4 text-[hsl(var(--muted-foreground))] mt-0.5 flex-shrink-0" />
                                <p className="text-sm text-[hsl(var(--muted-foreground))] line-clamp-2">
                                    {customer.customer_address}
                                </p>
                            </div>

                            {/* Billing Info */}
                            <div className="bg-[hsl(var(--muted))] rounded-lg p-3 space-y-2">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-sm text-[hsl(var(--muted-foreground))]">
                                        <ShoppingBag className="w-4 h-4" />
                                        <span>Orders</span>
                                    </div>
                                    <span className="font-semibold text-[hsl(var(--foreground))]">
                                        {customer.order_count}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-sm text-[hsl(var(--muted-foreground))]">
                                        <IndianRupee className="w-4 h-4" />
                                        <span>Total Billing</span>
                                    </div>
                                    <span className="text-lg font-bold text-[hsl(var(--primary))]">
                                        ₹{Number(customer.total_billing || 0).toFixed(2)}
                                    </span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>
        </div>
    );
}
