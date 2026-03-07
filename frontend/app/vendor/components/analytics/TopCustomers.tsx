'use client';

import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import { CustomerInsight } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Crown, TrendingUp, ShoppingBag, Calendar, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface TopCustomerData {
    customer_id: string;
    name: string;
    total_orders: number;
    total_spend: number;
    last_order_date: string | null;
    days_since_last_order: number;
    loyalty_tier: string;
    status: string;
}

const tierConfig: Record<string, { label: string; color: string; bgColor: string; borderColor: string }> = {
    Gold: { label: '★ Gold', color: 'text-amber-500', bgColor: 'bg-amber-500/10', borderColor: 'border-amber-500/20' },
    Silver: { label: '★ Silver', color: 'text-zinc-400', bgColor: 'bg-zinc-400/10', borderColor: 'border-zinc-400/20' },
    Bronze: { label: '★ Bronze', color: 'text-orange-600', bgColor: 'bg-orange-600/10', borderColor: 'border-orange-600/20' },
    New: { label: 'New', color: 'text-sky-500', bgColor: 'bg-sky-500/10', borderColor: 'border-sky-500/20' },
};

export default function TopCustomers() {
    const [customers, setCustomers] = useState<TopCustomerData[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const data: CustomerInsight[] = await api.vendor.getCustomerInsights();
            // Sort by total orders descending and take top 10
            const sorted = [...data]
                .sort((a, b) => b.total_orders - a.total_orders)
                .slice(0, 10)
                .map(c => ({
                    customer_id: c.customer_id,
                    name: c.name,
                    total_orders: c.total_orders,
                    total_spend: typeof c.total_spend === 'number' ? c.total_spend : Number(c.total_spend),
                    last_order_date: c.last_order_date ? String(c.last_order_date) : null,
                    days_since_last_order: c.days_since_last_order,
                    loyalty_tier: c.loyalty_tier,
                    status: c.status,
                }));
            setCustomers(sorted);
        } catch (error) {
            console.error('Error loading top customers:', error);
        } finally {
            setIsLoading(false);
        }
    };

    if (isLoading) {
        return (
            <Card className="col-span-full">
                <CardContent className="p-8">
                    <div className="flex items-center justify-center gap-3 text-muted-foreground">
                        <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                        <span className="text-sm">Loading top customers...</span>
                    </div>
                </CardContent>
            </Card>
        );
    }

    if (customers.length === 0) {
        return (
            <Card className="col-span-full">
                <CardContent className="p-8 text-center">
                    <div className="w-12 h-12 bg-muted/30 rounded-full flex items-center justify-center mx-auto mb-3 text-muted-foreground">
                        <Crown className="w-5 h-5 opacity-50" />
                    </div>
                    <p className="text-sm text-muted-foreground">
                        Top customers will appear here once you receive orders.
                    </p>
                </CardContent>
            </Card>
        );
    }

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            maximumFractionDigits: 0
        }).format(amount);
    };

    const formatLastOrder = (days: number) => {
        if (days === 0) return 'Today';
        if (days === 1) return 'Yesterday';
        if (days <= 7) return `${days}d ago`;
        return `${Math.floor(days / 7)}w ago`;
    };

    return (
        <Card className="col-span-full">
            <CardHeader>
                <div className="flex items-center justify-between">
                    <div>
                        <CardTitle className="flex items-center gap-2">
                            <Crown className="h-5 w-5 text-amber-500" />
                            Top Customers
                        </CardTitle>
                        <CardDescription className="mt-1">
                            Your most frequent buyers ranked by total orders
                        </CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                {/* Summary stats row */}
                <div className="grid grid-cols-3 gap-3 mb-6">
                    <div className="p-3 rounded-xl bg-muted/20 border border-border/40 text-center">
                        <p className="text-2xl font-bold text-foreground">{customers.length}</p>
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mt-0.5">Customers</p>
                    </div>
                    <div className="p-3 rounded-xl bg-muted/20 border border-border/40 text-center">
                        <p className="text-2xl font-bold text-foreground">
                            {customers.reduce((sum, c) => sum + c.total_orders, 0)}
                        </p>
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mt-0.5">Total Orders</p>
                    </div>
                    <div className="p-3 rounded-xl bg-muted/20 border border-border/40 text-center">
                        <p className="text-2xl font-bold text-foreground">
                            {formatCurrency(customers.reduce((sum, c) => sum + c.total_spend, 0))}
                        </p>
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mt-0.5">Revenue</p>
                    </div>
                </div>

                {/* Customer list */}
                <div className="space-y-2">
                    {customers.map((customer, index) => {
                        const tier = tierConfig[customer.loyalty_tier] || tierConfig.New;
                        const isActive = customer.status === 'Active';
                        const isAtRisk = customer.status === 'At Risk';

                        return (
                            <div
                                key={customer.customer_id}
                                className={cn(
                                    "group flex items-center gap-3 p-3 rounded-xl border transition-all duration-200",
                                    "hover:bg-muted/30 border-border/40 hover:border-border/60"
                                )}
                            >
                                {/* Rank */}
                                <div className={cn(
                                    "w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold shrink-0",
                                    index === 0 ? "bg-amber-500/15 text-amber-500 ring-1 ring-amber-500/20" :
                                        index === 1 ? "bg-zinc-400/15 text-zinc-400 ring-1 ring-zinc-400/20" :
                                            index === 2 ? "bg-orange-500/15 text-orange-600 ring-1 ring-orange-500/20" :
                                                "bg-muted/30 text-muted-foreground"
                                )}>
                                    {index + 1}
                                </div>

                                {/* Customer info */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <h4 className="text-sm font-semibold text-foreground truncate">
                                            {customer.name}
                                        </h4>
                                        <span className={cn(
                                            "px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border shrink-0",
                                            tier.bgColor, tier.color, tier.borderColor
                                        )}>
                                            {tier.label}
                                        </span>
                                        {isAtRisk && (
                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-red-500/10 text-red-400 border border-red-500/20 shrink-0">
                                                At Risk
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                                        <span className="flex items-center gap-1">
                                            <ShoppingBag className="w-3 h-3" />
                                            {customer.total_orders} orders
                                        </span>
                                        <span className="text-border">•</span>
                                        <span className="flex items-center gap-1">
                                            <TrendingUp className="w-3 h-3" />
                                            {formatCurrency(customer.total_spend)}
                                        </span>
                                        <span className="text-border hidden sm:inline">•</span>
                                        <span className={cn(
                                            "items-center gap-1 hidden sm:flex",
                                            isActive ? "text-emerald-500" : isAtRisk ? "text-red-400" : "text-muted-foreground"
                                        )}>
                                            <Calendar className="w-3 h-3" />
                                            {formatLastOrder(customer.days_since_last_order)}
                                        </span>
                                    </div>
                                </div>

                                {/* Revenue indicator */}
                                <div className="text-right shrink-0 hidden sm:block">
                                    <p className="text-sm font-bold text-foreground font-mono">
                                        {formatCurrency(customer.total_spend)}
                                    </p>
                                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Revenue</p>
                                </div>

                                <ChevronRight className="w-4 h-4 text-muted-foreground/30 group-hover:text-muted-foreground/60 transition-colors shrink-0" />
                            </div>
                        );
                    })}
                </div>
            </CardContent>
        </Card>
    );
}
