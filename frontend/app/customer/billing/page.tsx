'use client';

import React, { useState, useEffect, useMemo } from 'react';
import api from '@/lib/api';
import type { BillingResponse } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import Layout from '@/components/Layout';
import Button from '@/components/ui/button';
import { Receipt, Package, Sun, Moon, Calendar, IndianRupee, BarChart3, PieChart as PieChartIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { PieChart, Pie, Cell, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { useAuth } from '@/contexts/AuthContext';

export default function BillingPage() {
    const { isSynced } = useAuth();
    const [billing, setBilling] = useState<BillingResponse | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [mounted, setMounted] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setMounted(true);
        // Only load data once user is synced (token is available)
        if (isSynced) {
            loadData();
        }
    }, [isSynced]);

    const loadData = async () => {
        // Only show loading spinner on initial load
        if (!billing) {
            setIsLoading(true);
        }
        setError(null);
        try {
            const billingData = await api.customer.getBilling();
            setBilling(billingData);
        } catch (error: any) {
            console.error('Error loading billing data:', error);
            // Handle Pydantic validation errors (which come as an array)
            const detail = error?.response?.data?.detail;
            let errorMessage = 'Failed to load billing data. Please try again.';
            if (typeof detail === 'string') {
                errorMessage = detail;
            } else if (Array.isArray(detail) && detail.length > 0) {
                // Pydantic validation errors are arrays with {type, loc, msg, input}
                errorMessage = detail.map((e: any) => e.msg || e.message || String(e)).join(', ');
            } else if (error?.message) {
                errorMessage = error.message;
            }
            setError(errorMessage);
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

    // Prepare chart data
    const chartData = useMemo(() => {
        if (!billing || !billing.vendor_groups) return null;

        // Vendor distribution data for pie chart
        const vendorDistribution = billing.vendor_groups.map((vg, index) => ({
            name: vg.vendor_name,
            value: Number(vg.total_amount),
            fill: ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'][index % 5]
        }));

        // Meal type distribution
        const mealTypeData: { lunch: number; dinner: number } = { lunch: 0, dinner: 0 };
        billing.vendor_groups.forEach(vg => {
            vg.orders.forEach(order => {
                if (order.meal_type === 'lunch') {
                    mealTypeData.lunch += Number(order.total_amount);
                } else {
                    mealTypeData.dinner += Number(order.total_amount);
                }
            });
        });

        const mealTypeChart = [
            { name: 'Lunch', value: mealTypeData.lunch, fill: '#F59E0B' },
            { name: 'Dinner', value: mealTypeData.dinner, fill: '#6366F1' }
        ];

        // Spending over time (grouped by date)
        const spendingByDate: { [key: string]: { amount: number; timestamp: number } } = {};
        billing.vendor_groups.forEach(vg => {
            vg.orders.forEach(order => {
                const orderDate = new Date(order.order_date);
                const dateKey = orderDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
                if (!spendingByDate[dateKey]) {
                    spendingByDate[dateKey] = { amount: 0, timestamp: orderDate.getTime() };
                }
                spendingByDate[dateKey].amount += Number(order.total_amount);
            });
        });

        const spendingTrend = Object.entries(spendingByDate)
            .sort((a, b) => a[1].timestamp - b[1].timestamp)
            .map(([date, data]) => ({ date, amount: Number(data.amount.toFixed(2)) }));

        return {
            vendorDistribution,
            mealTypeChart,
            spendingTrend
        };
    }, [billing]);

    return (
        <Layout>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Header Section - Typography Hierarchy */}
                <header className="mb-10 space-y-2">
                    <h1 className="text-4xl font-bold tracking-tight text-[hsl(var(--foreground))] font-[var(--font-display)]">
                        Billing
                    </h1>
                    <p className="text-base text-[hsl(var(--muted-foreground))] leading-relaxed max-w-2xl">
                        Comprehensive overview of your delivered orders and spending patterns
                    </p>
                </header>

                {isLoading ? (
                    <div className="flex flex-col items-center justify-center py-20 space-y-4">
                        <div className="w-12 h-12 border-4 border-[hsl(var(--primary))] border-t-transparent rounded-full animate-spin" />
                        <p className="text-sm font-medium text-[hsl(var(--muted-foreground))]">Loading billing data...</p>
                    </div>
                ) : error ? (
                    <Card className="border-2 border-dashed border-red-500/30 bg-[hsl(var(--card))]">
                        <CardContent className="p-20 text-center">
                            <div className="w-24 h-24 mx-auto mb-6 rounded-2xl bg-red-500/10 flex items-center justify-center ring-2 ring-red-500/20">
                                <Receipt className="w-12 h-12 text-red-500" />
                            </div>
                            <h3 className="text-2xl font-semibold text-[hsl(var(--foreground))] mb-3 tracking-tight">
                                Error Loading Billing Data
                            </h3>
                            <p className="text-base text-red-600 dark:text-red-400 max-w-md mx-auto leading-relaxed mb-6">
                                {error}
                            </p>
                            <Button onClick={loadData}>
                                Retry
                            </Button>
                        </CardContent>
                    </Card>
                ) : (
                    <div className="space-y-8">
                        {/* Total Bill Card */}
                        <Card className="border border-teal-500/30 dark:border-teal-400/30 bg-[hsl(var(--card))] shadow-lg hover:shadow-xl transition-all duration-300 rounded-xl overflow-hidden">
                            <CardContent className="p-0">
                                <div className="flex items-center gap-6 p-6">
                                    {/* Icon Container - Square with rounded corners */}
                                    <div className="w-16 h-16 rounded-xl bg-teal-500/20 dark:bg-teal-500/30 flex items-center justify-center flex-shrink-0 ring-1 ring-teal-500/30">
                                        <Receipt className="w-8 h-8 text-teal-500 dark:text-teal-400" strokeWidth={2} />
                                    </div>

                                    {/* Text Content - Vertically centered */}
                                    <div className="flex flex-col justify-center min-h-[64px]">
                                        <p className="text-xs font-semibold text-[hsl(var(--muted-foreground))] tracking-widest uppercase mb-1">
                                            Total Bill
                                        </p>
                                        <h2 className="text-3xl sm:text-4xl font-bold text-[hsl(var(--foreground))] tracking-tight">
                                            ₹{Number(billing?.total_due || 0).toFixed(2)}
                                        </h2>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Visual Analytics Section - Charts Grid */}
                        {chartData && billing && billing.vendor_groups && billing.vendor_groups.length > 0 && (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                {/* Spending Trend Chart */}
                                <Card className="border border-[hsl(var(--border))] bg-[hsl(var(--card))]">
                                    <CardHeader className="pb-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 rounded-lg bg-[hsl(var(--primary))]/10 flex items-center justify-center">
                                                <BarChart3 className="w-5 h-5 text-[hsl(var(--primary))]" />
                                            </div>
                                            <div>
                                                <CardTitle className="text-lg font-semibold">Spending Trend</CardTitle>
                                                <CardDescription className="text-sm">Daily spending over time</CardDescription>
                                            </div>
                                        </div>
                                    </CardHeader>
                                    <CardContent>
                                        <div className="h-[280px] w-full">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <AreaChart data={chartData.spendingTrend}>
                                                    <defs>
                                                        <linearGradient id="colorAmount" x1="0" y1="0" x2="0" y2="1">
                                                            <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                                                            <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                                                        </linearGradient>
                                                    </defs>
                                                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                                                    <XAxis
                                                        dataKey="date"
                                                        stroke="hsl(var(--muted-foreground))"
                                                        fontSize={12}
                                                        tickLine={false}
                                                        axisLine={false}
                                                    />
                                                    <YAxis
                                                        stroke="hsl(var(--muted-foreground))"
                                                        fontSize={12}
                                                        tickLine={false}
                                                        axisLine={false}
                                                        tickFormatter={(value) => `₹${value}`}
                                                    />
                                                    <Tooltip
                                                        contentStyle={{
                                                            backgroundColor: 'hsl(var(--card))',
                                                            border: '1px solid hsl(var(--border))',
                                                            borderRadius: '8px',
                                                            padding: '8px 12px'
                                                        }}
                                                        formatter={(value: any) => [`₹${value}`, 'Amount']}
                                                    />
                                                    <Area
                                                        type="monotone"
                                                        dataKey="amount"
                                                        stroke="hsl(var(--primary))"
                                                        strokeWidth={2}
                                                        fillOpacity={1}
                                                        fill="url(#colorAmount)"
                                                    />
                                                </AreaChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </CardContent>
                                </Card>

                                {/* Vendor Distribution Pie Chart */}
                                {chartData.vendorDistribution.length > 0 && (
                                    <Card className="border border-[hsl(var(--border))] bg-[hsl(var(--card))]">
                                        <CardHeader className="pb-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-9 h-9 rounded-lg bg-[hsl(var(--primary))]/10 flex items-center justify-center">
                                                    <PieChartIcon className="w-5 h-5 text-[hsl(var(--primary))]" />
                                                </div>
                                                <div>
                                                    <CardTitle className="text-lg font-semibold">Vendor Distribution</CardTitle>
                                                    <CardDescription className="text-sm">Spending by vendor</CardDescription>
                                                </div>
                                            </div>
                                        </CardHeader>
                                        <CardContent>
                                            <div className="h-[280px] w-full">
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <PieChart>
                                                        <Pie
                                                            data={chartData.vendorDistribution}
                                                            cx="50%"
                                                            cy="50%"
                                                            labelLine={false}
                                                            label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                                                            outerRadius={90}
                                                            fill="#8884d8"
                                                            dataKey="value"
                                                            nameKey="name"
                                                        >
                                                            {chartData.vendorDistribution.map((entry, index) => (
                                                                <Cell key={`cell-${index}`} fill={entry.fill} />
                                                            ))}
                                                        </Pie>
                                                        <Tooltip
                                                            contentStyle={{
                                                                backgroundColor: 'rgba(30, 30, 30, 0.95)',
                                                                border: '1px solid hsl(var(--border))',
                                                                borderRadius: '8px',
                                                                padding: '10px 14px',
                                                                color: '#fff'
                                                            }}
                                                            formatter={(value: any, name: string) => [`₹${Number(value).toFixed(2)}`, name]}
                                                            labelStyle={{ color: '#fff', fontWeight: 'bold', marginBottom: '4px' }}
                                                            itemStyle={{ color: '#fff' }}
                                                        />
                                                    </PieChart>
                                                </ResponsiveContainer>
                                            </div>
                                        </CardContent>
                                    </Card>
                                )}
                            </div>
                        )}


                        {/* Detailed Orders Section - Visual Flow */}
                        {billing && billing.vendor_groups && billing.vendor_groups.length > 0 ? (
                            <div className="space-y-6">
                                <div className="flex items-center gap-2 mb-2">
                                    <h2 className="text-2xl font-semibold text-[hsl(var(--foreground))] tracking-tight">
                                        Order Details
                                    </h2>
                                </div>
                                {billing.vendor_groups.map((vendorGroup) => (
                                    <Card key={vendorGroup.vendor_id} className="overflow-hidden border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:shadow-lg transition-all duration-300">
                                        <CardHeader className="border-b border-[hsl(var(--border))] bg-[hsl(var(--muted))]/30 px-6 py-5">
                                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                                                <div className="flex items-center gap-4">
                                                    <div className="w-12 h-12 rounded-xl bg-[hsl(var(--primary))]/10 dark:bg-[hsl(var(--primary))]/20 flex items-center justify-center ring-1 ring-[hsl(var(--primary))]/20">
                                                        <Package className="w-6 h-6 text-[hsl(var(--primary))]" />
                                                    </div>
                                                    <div>
                                                        <CardTitle className="text-xl font-semibold text-[hsl(var(--foreground))] mb-1">
                                                            {vendorGroup.vendor_name}
                                                        </CardTitle>
                                                        <p className="text-sm font-medium text-[hsl(var(--muted-foreground))]">
                                                            {vendorGroup.orders.length} order{vendorGroup.orders.length !== 1 ? 's' : ''} • {((vendorGroup.total_amount / (billing.total_due || 1)) * 100).toFixed(1)}% of total
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3 px-5 py-3 rounded-xl bg-[hsl(var(--primary))]/10 dark:bg-[hsl(var(--primary))]/20 border border-[hsl(var(--primary))]/20">
                                                    <IndianRupee className="w-5 h-5 text-[hsl(var(--primary))]" />
                                                    <div className="text-right">
                                                        <p className="text-xs font-medium text-[hsl(var(--muted-foreground))] uppercase tracking-wide">Total</p>
                                                        <p className="text-2xl font-bold text-[hsl(var(--primary))] tracking-tight">
                                                            ₹{Number(vendorGroup.total_amount).toFixed(2)}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        </CardHeader>
                                        <CardContent className="p-0">
                                            <div className="divide-y divide-[hsl(var(--border))]">
                                                {vendorGroup.orders.map((order, index) => (
                                                    <div
                                                        key={order.id}
                                                        className="px-6 py-5 hover:bg-[hsl(var(--muted))]/30 transition-colors duration-200 group"
                                                    >
                                                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
                                                            {/* Left Section - Meal Type & Items */}
                                                            <div className="flex-1 min-w-0 space-y-3">
                                                                <div className="flex items-center gap-3 flex-wrap">
                                                                    {order.meal_type === 'lunch' ? (
                                                                        <Badge variant="outline" className="gap-1.5 bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 font-medium">
                                                                            <Sun className="w-3.5 h-3.5" />
                                                                            Lunch
                                                                        </Badge>
                                                                    ) : (
                                                                        <Badge variant="outline" className="gap-1.5 bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-400 font-medium">
                                                                            <Moon className="w-3.5 h-3.5" />
                                                                            Dinner
                                                                        </Badge>
                                                                    )}
                                                                    <span className="text-sm font-semibold text-[hsl(var(--foreground))]">
                                                                        {getItemsSummary(order.items)}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center gap-2 text-xs font-medium text-[hsl(var(--muted-foreground))]">
                                                                    <Calendar className="w-3.5 h-3.5" />
                                                                    <span>{formatDateTime(order.order_date)}</span>
                                                                </div>
                                                            </div>

                                                            {/* Right Section - Amount */}
                                                            <div className="flex-shrink-0">
                                                                <div className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[hsl(var(--muted))]/50 border border-[hsl(var(--border))] group-hover:border-[hsl(var(--primary))]/40 group-hover:bg-[hsl(var(--primary))]/5 transition-all duration-200">
                                                                    <IndianRupee className="w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                                                                    <p className="text-lg font-bold text-[hsl(var(--foreground))] tracking-tight">
                                                                        {Number(order.total_amount).toFixed(2)}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        ) : (
                            <Card className="border-2 border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card))]">
                                <CardContent className="p-20 text-center">
                                    <div className="w-24 h-24 mx-auto mb-6 rounded-2xl bg-[hsl(var(--muted))] flex items-center justify-center ring-2 ring-[hsl(var(--border))]">
                                        <Receipt className="w-12 h-12 text-[hsl(var(--muted-foreground))]" />
                                    </div>
                                    <h3 className="text-2xl font-semibold text-[hsl(var(--foreground))] mb-3 tracking-tight">
                                        No Delivered Orders Yet
                                    </h3>
                                    <p className="text-base text-[hsl(var(--muted-foreground))] max-w-md mx-auto leading-relaxed">
                                        Your delivered orders will appear here once vendors mark them as delivered. Start ordering to see your billing summary and spending insights!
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
