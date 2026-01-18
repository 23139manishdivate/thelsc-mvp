'use client';

import React, { useState, useEffect, useMemo } from 'react';
import api from '@/lib/api';
import type { BillingResponse } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import Layout from '@/components/Layout';
import Button from '@/components/ui/button';
import {
    Package,
    Calendar,
    Receipt,
    PieChart as PieChartIcon,
    TrendingUp,
    Store,
    ArrowUpRight,
    ArrowDownRight,
    Wallet,
    type LucideIcon,
} from 'lucide-react';
import {
    PieChart,
    Pie,
    Cell,
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer
} from 'recharts';
import { useAuth } from '@/contexts/AuthContext';
import { motion } from 'framer-motion';
import { format, isWithinInterval, startOfMonth, endOfMonth, startOfWeek, endOfWeek, subMonths } from 'date-fns';
import { cn } from '@/lib/utils'; // Assuming you have a utility for merging classes

// --- Types & Interfaces ---

type TimeRange = 'lastMonth' | 'month' | 'week';

interface OrderItem {
    quantity: number;
    item_name?: string;
    menu_item?: {
        item_name: string;
    };
}

interface Order {
    id: string;
    vendor_name?: string;
    items: OrderItem[];
    order_date: string;
    meal_type: string;
    total_amount: number | string;
}

interface ChartData {
    vendorDistribution: { name: string; value: number; fill: string; count: number }[];
    spendingTrend: { date: string; amount: number; fullDate: string }[];
    totalSpent: number;
    avgOrderValue: number;
    // topVendor now correctly typed with just value, since amount wasn't in the object construction
    topVendor: { name: string; value: number } | null;
    mealDistribution: { name: string; value: number; fill: string }[];
}

// --- Components ---

const StatCard = ({
    title,
    value,
    subtitle,
    icon: Icon,
    trend,
    trendValue,
    delay = 0,
    gradient
}: {
    title: string;
    value: string;
    subtitle?: string;
    icon: LucideIcon;
    trend?: 'up' | 'down';
    trendValue?: string;
    delay?: number;
    gradient: string;
}) => (
    <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay }}
        className="relative overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/50 backdrop-blur-xl p-4 sm:p-5 hover:bg-zinc-800/50 transition-colors group"
    >
        <div className={`absolute inset-0 bg-linear-to-br ${gradient} opacity-5 group-hover:opacity-10 transition-opacity`} />
        <div className="relative flex justify-between items-start">
            <div>
                <p className="text-sm font-medium text-zinc-400 mb-1.5">{title}</p>
                <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">{value}</h3>
                {subtitle && <p className="text-xs text-zinc-500 mt-1">{subtitle}</p>}
            </div>
            <div className={`p-2 rounded-xl bg-white/5 border border-white/5 ${gradient.split(' ')[0].replace('from-', 'text-')}`}>
                <Icon className="w-4 h-4" />
            </div>
        </div>
        {(trend && trendValue) && (
            <div className="mt-4 flex items-center gap-1.5 text-xs font-medium">
                <span className={`flex items-center gap-0.5 ${trend === 'up' ? 'text-red-400' : 'text-emerald-400'}`}>
                    {trend === 'up' ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                    {trendValue}
                </span>
                <span className="text-zinc-500">vs last period</span>
            </div>
        )}
    </motion.div>
);

const TransactionRow = ({ order, delay }: { order: Order; delay: number }) => (
    <motion.div
        initial={{ opacity: 0, x: -10 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.3, delay }}
        className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-xl hover:bg-white/5 border border-transparent hover:border-white/5 transition-all"
    >
        <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
                <Store className="w-5 h-5" />
            </div>
            <div>
                <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-semibold text-white/90">{order.vendor_name || 'Vendor'}</h4>
                    <span className="hidden sm:inline text-zinc-600">•</span>
                    <span className="text-sm text-zinc-400 truncate max-w-[200px]">
                        {order.items.map((i: OrderItem) => `${i.quantity}x ${i.item_name || i.menu_item?.item_name || 'Item'}`).join(', ')}
                    </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-zinc-500 mt-1">
                    <Calendar className="w-3 h-3" />
                    {format(new Date(order.order_date), 'MMM d, h:mm a')}
                    <span className="text-zinc-700">|</span>
                    <span className={cn(
                        "uppercase tracking-wider font-bold text-[10px] px-2 py-0.5 rounded border",
                        order.meal_type === 'lunch'
                            ? "bg-amber-500/10 text-amber-500 border-amber-500/20"
                            : "bg-indigo-500/10 text-indigo-400 border-indigo-500/20"
                    )}>
                        {order.meal_type}
                    </span>
                </div>
            </div>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-3 pl-14 sm:pl-0 w-full sm:w-auto">
            <div className="text-right">
                <p className="font-bold text-white tracking-tight">₹{Number(order.total_amount).toFixed(2)}</p>
            </div>
        </div>
    </motion.div>
);

export default function BillingPage() {
    const { isSynced } = useAuth();
    const [billing, setBilling] = useState<BillingResponse | null>(null); // Type might need adjustment based on API response
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [timeRange, setTimeRange] = useState<TimeRange>('month');

    // Load data
    const loadData = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const data = await api.customer.getBilling();
            setBilling(data);
        } catch (err: unknown) {
            console.error('Failed to load billing:', err);
            setError(err instanceof Error ? err.message : 'Failed to load billing data');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (isSynced) loadData();
    }, [isSynced]);

    // Process data for charts and stats
    const stats: ChartData | null = useMemo(() => {
        if (!billing?.vendor_groups) return null;

        let allOrders: Order[] = [];
        billing.vendor_groups.forEach(vg => {
            const ordersWithVendor = vg.orders.map(o => ({ ...o, vendor_name: vg.vendor_name }));
            allOrders = [...allOrders, ...ordersWithVendor];
        });

        // Filter by time range
        const now = new Date();
        if (timeRange === 'month') {
            allOrders = allOrders.filter(o => isWithinInterval(new Date(o.order_date), { start: startOfMonth(now), end: endOfMonth(now) }));
        } else if (timeRange === 'week') {
            allOrders = allOrders.filter(o => isWithinInterval(new Date(o.order_date), { start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfWeek(now, { weekStartsOn: 1 }) }));
        } else if (timeRange === 'lastMonth') {
            const lastMonthStart = startOfMonth(subMonths(now, 1));
            const lastMonthEnd = endOfMonth(subMonths(now, 1));
            allOrders = allOrders.filter(o => isWithinInterval(new Date(o.order_date), { start: lastMonthStart, end: lastMonthEnd }));
        }

        // 1. Spending Trend
        const spendingMap = new Map<string, { amount: number; timestamp: number }>();
        allOrders.forEach(o => {
            const orderDate = new Date(o.order_date);
            const dateKey = format(orderDate, 'MMM d');
            const existing = spendingMap.get(dateKey);
            if (existing) {
                spendingMap.set(dateKey, {
                    amount: existing.amount + Number(o.total_amount),
                    timestamp: Math.min(existing.timestamp, orderDate.getTime()) // Keep earliest timestamp for same date
                });
            } else {
                spendingMap.set(dateKey, {
                    amount: Number(o.total_amount),
                    timestamp: orderDate.getTime()
                });
            }
        });
        // Sort by actual timestamp for correct chronological order
        const spendingTrend = Array.from(spendingMap.entries())
            .map(([date, data]) => ({
                date,
                fullDate: date,
                amount: Number(data.amount.toFixed(2)),
                timestamp: data.timestamp
            }))
            .sort((a, b) => a.timestamp - b.timestamp) // Sort by actual timestamp
            .map(({ date, fullDate, amount }) => ({ date, fullDate, amount })); // Remove timestamp from final data


        // 2. Vendor Distribution
        const vendorMap = new Map<string, { value: number, count: number }>();
        allOrders.forEach(o => {
            const name = o.vendor_name || 'Unknown';
            const current = vendorMap.get(name) || { value: 0, count: 0 };
            vendorMap.set(name, { value: current.value + Number(o.total_amount), count: current.count + 1 });
        });
        const vendorDistribution = Array.from(vendorMap.entries()).map(([name, data], index) => ({
            name,
            value: Number(data.value.toFixed(2)),
            count: data.count,
            fill: `hsla(${index * 45 + 160}, 70%, 50%, 0.8)` // Dynamic cool colors from emerald to blue/purple
        }));

        // 3. Key Metrics
        const totalSpent = allOrders.reduce((sum, o) => sum + Number(o.total_amount), 0);
        const avgOrderValue = allOrders.length ? totalSpent / allOrders.length : 0;
        const topVendor = vendorDistribution.sort((a, b) => b.value - a.value)[0] || null;

        // 4. Meal Type
        const mealMap = { lunch: 0, dinner: 0 };
        allOrders.forEach(o => {
            if (o.meal_type === 'lunch') mealMap.lunch += Number(o.total_amount);
            else mealMap.dinner += Number(o.total_amount);
        });
        const mealDistribution = [
            { name: 'Lunch', value: mealMap.lunch, fill: '#f59e0b' },
            { name: 'Dinner', value: mealMap.dinner, fill: '#6366f1' }
        ];

        return {
            vendorDistribution,
            spendingTrend,
            totalSpent,
            avgOrderValue,
            topVendor,
            mealDistribution
        };

    }, [billing, timeRange]);

    // Flatten orders for list display
    const flatOrders = useMemo(() => {
        if (!billing?.vendor_groups) return [];
        let orders: Order[] = [];
        billing.vendor_groups.forEach(vg => {
            orders = [...orders, ...vg.orders.map(o => ({ ...o, vendor_name: vg.vendor_name }))];
        });
        // Filter again for list consistency
        const now = new Date();
        if (timeRange === 'month') {
            orders = orders.filter(o => isWithinInterval(new Date(o.order_date), { start: startOfMonth(now), end: endOfMonth(now) }));
        } else if (timeRange === 'week') {
            orders = orders.filter(o => isWithinInterval(new Date(o.order_date), { start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfWeek(now, { weekStartsOn: 1 }) }));
        } else if (timeRange === 'lastMonth') {
            const lastMonthStart = startOfMonth(subMonths(now, 1));
            const lastMonthEnd = endOfMonth(subMonths(now, 1));
            orders = orders.filter(o => isWithinInterval(new Date(o.order_date), { start: lastMonthStart, end: lastMonthEnd }));
        }
        return orders.sort((a, b) => new Date(b.order_date).getTime() - new Date(a.order_date).getTime());
    }, [billing, timeRange]);

    if (isLoading) {
        return (
            <Layout>
                <div className="flex h-[80vh] items-center justify-center">
                    <div className="flex flex-col items-center gap-4">
                        <div className="relative w-16 h-16">
                            <div className="absolute inset-0 border-4 border-zinc-800 rounded-full"></div>
                            <div className="absolute inset-0 border-4 border-emerald-500 rounded-full border-t-transparent animate-spin"></div>
                        </div>
                        <p className="text-zinc-500 animate-pulse font-medium">Crunching your numbers...</p>
                    </div>
                </div>
            </Layout>
        );
    }

    if (error) {
        return (
            <Layout>
                <div className="flex h-[80vh] items-center justify-center p-4">
                    <Card className="max-w-md w-full border-red-500/20 bg-red-500/10">
                        <CardHeader className="text-center">
                            <div className="w-12 h-12 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-2">
                                <Wallet className="w-6 h-6 text-red-500" />
                            </div>
                            <CardTitle className="text-red-500">Oops!</CardTitle>
                            <CardDescription className="text-red-400/80">{error}</CardDescription>
                        </CardHeader>
                        <CardContent className="flex justify-center pb-6">
                            <Button variant="outline" onClick={loadData} className="border-red-500/30 hover:bg-red-500/20 text-red-500">
                                Try Again
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </Layout>
        );
    }

    return (
        <Layout>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 pb-32">
                {/* Header & Controls */}
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                    <div>
                        <h1 className="text-2xl sm:text-3xl md:text-4xl tracking-tight text-white mb-2 font-(--font-display)">
                            Financial Overview
                        </h1>
                        <p className="text-zinc-400 leading-relaxed">
                            Track your spending habits and manage your meal expenses seamlessly.
                        </p>
                    </div>

                    <div className="flex items-center gap-2 bg-zinc-900/50 p-1 rounded-xl border border-white/10 backdrop-blur-md self-start md:self-auto">
                        {(['lastMonth', 'month', 'week'] as const).map((range) => (
                            <button
                                key={range}
                                onClick={() => setTimeRange(range)}
                                className={cn(
                                    "px-4 py-2 rounded-lg text-sm font-medium transition-all duration-300",
                                    timeRange === range
                                        ? "bg-emerald-500/20 text-emerald-400 shadow-[0_0_15px_-3px_rgba(16,185,129,0.3)] border border-emerald-500/30"
                                        : "text-zinc-500 hover:text-white hover:bg-white/5"
                                )}
                            >
                                {range === 'lastMonth' ? 'Last Month' : range === 'month' ? 'This Month' : 'This Week'}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Insight Stats Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard
                        title="Total Spent"
                        value={`₹${stats?.totalSpent.toLocaleString()}`}
                        icon={Wallet}
                        gradient="from-emerald-400 to-emerald-500"
                        delay={0.1}
                    />
                    <StatCard
                        title="Avg. Meal Cost"
                        value={`₹${stats?.avgOrderValue.toFixed(0)}`}
                        icon={Receipt}
                        gradient="from-emerald-400 to-emerald-500"
                        delay={0.2}
                    />
                    <StatCard
                        title="Top Vendor"
                        value={stats?.topVendor?.name || '-'}
                        subtitle={stats?.topVendor ? `₹${stats.topVendor.value} spent` : undefined}
                        icon={Store}
                        gradient="from-emerald-400 to-emerald-500"
                        delay={0.3}
                    />
                    <StatCard
                        title="Transactions"
                        value={String(flatOrders.length)}
                        subtitle="In selected period"
                        icon={Package}
                        gradient="from-emerald-400 to-emerald-500"
                        delay={0.4}
                    />
                </div>

                {/* Charts Section */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Main Trend Chart */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.5, delay: 0.2 }}
                        className="lg:col-span-2 relative overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/50 backdrop-blur-xl p-6 flex flex-col"
                    >
                        <div className="flex items-center justify-between mb-8 shrink-0">
                            <div>
                                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                                    <TrendingUp className="w-5 h-5 text-emerald-500" />
                                    Spending Trend
                                </h3>
                                <p className="text-sm text-zinc-500">Daily expenses over time</p>
                            </div>
                        </div>
                        <div className="flex-1 w-full min-h-[300px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={stats?.spendingTrend || []}>
                                    <defs>
                                        <linearGradient id="colorSpend" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                                            <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                                    <XAxis
                                        dataKey="date"
                                        stroke="#71717a"
                                        fontSize={12}
                                        tickLine={false}
                                        axisLine={false}
                                        dy={10}
                                    />
                                    <YAxis
                                        stroke="#71717a"
                                        fontSize={12}
                                        tickLine={false}
                                        axisLine={false}
                                        tickFormatter={(value) => `₹${value}`}
                                        dx={-10}
                                    />
                                    <Tooltip
                                        contentStyle={{
                                            backgroundColor: '#18181b',
                                            border: '1px solid #ffffff20',
                                            borderRadius: '12px',
                                            boxShadow: '0 10px 40px -10px rgba(0,0,0,0.5)'
                                        }}
                                        itemStyle={{ color: '#fff' }}
                                        formatter={(value: number) => [`₹${value}`, 'Spent']}
                                        labelStyle={{ color: '#a1a1aa', marginBottom: '4px' }}
                                        cursor={{ stroke: '#ffffff20', strokeWidth: 2 }}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="amount"
                                        stroke="#10b981"
                                        strokeWidth={3}
                                        fillOpacity={1}
                                        fill="url(#colorSpend)"
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </motion.div>

                    {/* Breakdown Chart */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.5, delay: 0.3 }}
                        className="relative overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/50 backdrop-blur-xl p-6 flex flex-col"
                    >
                        <h3 className="text-xl font-bold text-white mb-1 flex items-center gap-2 shrink-0">
                            <PieChartIcon className="w-5 h-5 text-blue-500" />
                            Breakdown
                        </h3>
                        <p className="text-sm text-zinc-500 mb-6 shrink-0">Vendor distribution analysis</p>

                        <div className="flex-1 w-full min-h-[250px] relative">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={stats?.vendorDistribution}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={60}
                                        outerRadius={80}
                                        paddingAngle={5}
                                        dataKey="value"
                                        stroke="none"
                                    >
                                        {stats?.vendorDistribution.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.fill} />
                                        ))}
                                    </Pie>
                                    <Tooltip
                                        contentStyle={{
                                            backgroundColor: '#18181b',
                                            border: '1px solid #ffffff20',
                                            borderRadius: '12px'
                                        }}
                                        itemStyle={{ color: '#fff' }}
                                        formatter={(value: number) => [`₹${value}`, 'Total']}
                                    />
                                </PieChart>
                            </ResponsiveContainer>
                            {/* Removed the center overlay text as requested to create a cleaner, hover-centric experience */}
                        </div>

                        {/* Custom Legend */}
                        <div className="mt-4 space-y-2 max-h-[120px] overflow-y-auto pr-2 custom-scrollbar shrink-0">
                            {stats?.vendorDistribution.map((vendor, idx) => (
                                <div key={idx} className="flex items-center justify-between text-sm">
                                    <div className="flex items-center gap-2">
                                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: vendor.fill }} />
                                        <span className="text-zinc-300 truncate max-w-[120px]" title={vendor.name}>{vendor.name}</span>
                                    </div>
                                    <span className="font-mono text-zinc-400">
                                        {((vendor.value / (stats?.totalSpent || 1)) * 100).toFixed(0)}%
                                    </span>
                                </div>
                            ))}
                        </div>
                    </motion.div>
                </div>

                {/* Transaction History List */}
                <div className="space-y-4">
                    <div className="flex items-center justify-between px-2">
                        <h2 className="text-2xl font-bold text-white tracking-tight">Transaction History</h2>
                    </div>

                    <div className="bg-zinc-900/40 backdrop-blur-xl border border-white/10 rounded-3xl overflow-hidden min-h-[300px] flex flex-col">
                        {flatOrders.length > 0 ? (
                            <div className="divide-y divide-white/5">
                                {flatOrders.map((order, idx) => (
                                    <TransactionRow key={order.id} order={order} delay={idx * 0.05} />
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center flex-1 py-12 text-zinc-500">
                                <div className="w-16 h-16 bg-zinc-800/50 rounded-full flex items-center justify-center mb-4">
                                    <Receipt className="w-8 h-8 opacity-50" />
                                </div>
                                <p>No transactions found for this period</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </Layout>
    );
}
