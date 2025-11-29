'use client';

import React, { useState, useEffect } from 'react';
import api from '@/lib/api';
import type { BillingResponse } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import Layout from '@/components/Layout';
import { Receipt, Package } from 'lucide-react';

export default function BillingPage() {
    const [billing, setBilling] = useState<BillingResponse | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        loadData();
        // Removed aggressive polling - billing data is static once delivered
    }, []);

    const loadData = async () => {
        // Only show loading spinner on initial load
        if (!billing) {
            setIsLoading(true);
        }
        try {
            const billingData = await api.customer.getBilling();
            setBilling(billingData);
        } catch (error) {
            console.error('Error loading billing data:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const formatDateTime = (dateString: string) => {
        if (!mounted) return '';
        const date = new Date(dateString);
        return date.toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
        });
    };

    const getItemsSummary = (items: any[]) => {
        return items.map(item => `${item.quantity}x ${item.item_name || 'Item'}`).join(', ');
    };

    return (
        <Layout>
            <div className="max-w-5xl mx-auto">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-[hsl(var(--foreground))] font-[var(--font-display)]">
                        Billing
                    </h1>
                    <p className="text-[hsl(var(--muted-foreground))] mt-1">
                        Your delivered orders and billing summary
                    </p>
                </div>

                {isLoading ? (
                    <div className="text-center py-12">
                        <div className="w-12 h-12 border-4 border-[hsl(var(--primary))] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                        <p className="text-[hsl(var(--muted-foreground))]">Loading...</p>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {/* Overall Total Card */}
                        <Card className="bg-gradient-to-br from-[hsl(var(--primary))] to-[hsl(var(--secondary))] text-white border-0">
                            <CardContent className="p-8">
                                <div className="flex items-center gap-4 mb-4">
                                    <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
                                        <Receipt className="w-6 h-6" />
                                    </div>
                                    <div>
                                        <p className="text-sm opacity-90">Total Bill (All Vendors)</p>
                                        <h2 className="text-4xl font-bold font-[var(--font-display)]">
                                            ₹{Number(billing?.total_due || 0).toFixed(2)}
                                        </h2>
                                    </div>
                                </div>
                                <p className="text-sm opacity-90">
                                    {billing?.order_count || 0} delivered order{billing?.order_count !== 1 ? 's' : ''}
                                </p>
                            </CardContent>
                        </Card>

                        {/* Vendor-wise Billing Sections */}
                        {billing && billing.vendor_groups && billing.vendor_groups.length > 0 ? (
                            billing.vendor_groups.map((vendorGroup) => (
                                <Card key={vendorGroup.vendor_id}>
                                    <CardHeader className="border-b border-[hsl(var(--border))]">
                                        <div className="flex items-center justify-between">
                                            <CardTitle className="flex items-center gap-2">
                                                <Package className="w-5 h-5" />
                                                {vendorGroup.vendor_name}
                                            </CardTitle>
                                            <div className="text-right">
                                                <p className="text-sm text-[hsl(var(--muted-foreground))]">Running Total</p>
                                                <p className="text-2xl font-bold text-[hsl(var(--primary))]">
                                                    ₹{Number(vendorGroup.total_amount).toFixed(2)}
                                                </p>
                                            </div>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="p-0">
                                        <div className="divide-y divide-[hsl(var(--border))]">
                                            {vendorGroup.orders.map((order) => (
                                                <div
                                                    key={order.id}
                                                    className="p-4 hover:bg-[hsl(var(--muted))] transition-colors"
                                                >
                                                    <div className="flex items-center justify-between gap-4">
                                                        {/* Order Details */}
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-center gap-3 text-sm">
                                                                <span className="font-medium text-[hsl(var(--foreground))]">
                                                                    {order.meal_type.charAt(0).toUpperCase() + order.meal_type.slice(1)}
                                                                </span>
                                                                <span className="text-[hsl(var(--muted-foreground))]">•</span>
                                                                <span className="text-[hsl(var(--muted-foreground))] truncate">
                                                                    {getItemsSummary(order.items)}
                                                                </span>
                                                            </div>
                                                        </div>

                                                        {/* Amount */}
                                                        <div className="flex-shrink-0 text-right">
                                                            <p className="font-semibold text-[hsl(var(--foreground))]">
                                                                ₹{Number(order.total_amount).toFixed(2)}
                                                            </p>
                                                        </div>

                                                        {/* Timestamp */}
                                                        <div className="flex-shrink-0 text-right min-w-[140px]">
                                                            <p className="text-xs text-[hsl(var(--muted-foreground))]">
                                                                {formatDateTime(order.order_date)}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </CardContent>
                                </Card>
                            ))
                        ) : (
                            <Card>
                                <CardContent className="p-12 text-center">
                                    <Receipt className="w-16 h-16 mx-auto mb-4 opacity-30 text-[hsl(var(--muted-foreground))]" />
                                    <h3 className="text-lg font-semibold text-[hsl(var(--foreground))] mb-2">
                                        No Delivered Orders
                                    </h3>
                                    <p className="text-[hsl(var(--muted-foreground))]">
                                        Orders will appear here once they are marked as delivered by the vendor.
                                    </p>
                                </CardContent>
                            </Card>
                        )}
                    </div>
                )}
            </div>
        </Layout>
    );
}
