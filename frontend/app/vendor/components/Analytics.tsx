import { getISTDateString, getISTDateWithOffset } from '@/lib/dateUtils';
import React, { useState, useEffect } from 'react';
import api from '@/lib/api';
import { VendorDashboardStats } from '@/lib/types';
import StatsCard from './analytics/StatsCard';
import { RevenueChart, OrderStatusChart, MealTypeChart } from './analytics/Charts';
import TopItems from './analytics/TopItems';
import TopCustomers from './analytics/TopCustomers';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DollarSign, ShoppingBag, TrendingUp, XCircle, Calendar, Activity } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export default function Analytics() {
    const { isSynced } = useAuth();
    const [filter, setFilter] = useState<'today' | '7days' | '30days'>('7days');
    const [stats, setStats] = useState<VendorDashboardStats | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const getDateRange = (filterType: string) => {
        const endDate = getISTDateString();
        let startDate = endDate;

        if (filterType === '7days') {
            startDate = getISTDateWithOffset(-6);
        } else if (filterType === '30days') {
            startDate = getISTDateWithOffset(-29);
        }
        // 'today' is default, start = end

        return { startDate, endDate };
    };

    const loadData = React.useCallback(async () => {
        if (!isSynced) return;
        setIsLoading(true);
        setError(null);
        try {
            const { startDate, endDate } = getDateRange(filter);
            const data = await api.vendor.getStats(startDate, endDate);
            setStats(data);
        } catch (error: unknown) {
            console.error('Error loading analytics:', error);
            // Safely cast or access error properties
            const errorMessage = (error as { response?: { data?: { detail?: string } }, message?: string })?.response?.data?.detail
                || (error as Error)?.message
                || 'Failed to load analytics data';
            setError(errorMessage);
        } finally {
            setIsLoading(false);
        }
    }, [filter, isSynced]);

    useEffect(() => {
        if (isSynced) {
            loadData();
        }
    }, [loadData, isSynced]);

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            maximumFractionDigits: 0
        }).format(amount);
    };

    if (isLoading || !isSynced) {
        return <div className="flex justify-center p-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
    }

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center p-8 text-center">
                <div className="text-red-500 mb-2">⚠️ Failed to load analytics</div>
                <p className="text-muted-foreground text-sm mb-4">{error}</p>
                <button
                    onClick={loadData}
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
                >
                    Retry
                </button>
            </div>
        );
    }

    if (!stats) return null;

    return (
        <div className="space-y-4 md:space-y-6 animate-in fade-in duration-500">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                        <Activity className="h-6 w-6 text-primary" />
                        Business Analytics
                    </h2>
                    <p className="text-muted-foreground">
                        Track your performance and growth
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-muted-foreground" />
                    <Select value={filter} onValueChange={(v: 'today' | '7days' | '30days') => setFilter(v)}>
                        <SelectTrigger className="w-[180px]">
                            <SelectValue placeholder="Select period" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="today">Today</SelectItem>
                            <SelectItem value="7days">Last 7 Days</SelectItem>
                            <SelectItem value="30days">Last 30 Days</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid gap-3 grid-cols-2 sm:grid-cols-2 lg:grid-cols-4">
                <StatsCard
                    title="Total Revenue"
                    value={formatCurrency(stats.kpi.total_revenue)}
                    icon={<DollarSign className="h-4 w-4 text-muted-foreground" />}
                    trend={stats.kpi.revenue_growth}
                    description="vs previous period"
                />
                <StatsCard
                    title="Total Orders"
                    value={stats.kpi.total_orders}
                    icon={<ShoppingBag className="h-4 w-4 text-muted-foreground" />}
                    trend={stats.kpi.orders_growth}
                    description="vs previous period"
                />
                <StatsCard
                    title="Avg. Order Value"
                    value={formatCurrency(stats.kpi.avg_order_value)}
                    icon={<TrendingUp className="h-4 w-4 text-muted-foreground" />}
                    description="Per order average"
                />
                <StatsCard
                    title="Cancellation Rate"
                    value={`${stats.kpi.cancellation_rate.toFixed(1)}%`}
                    icon={<XCircle className="h-4 w-4 text-muted-foreground" />}
                    trendDirection="down" // Down is good for cancellation
                    description="of total orders"
                />
            </div>

            {/* Charts Row 1 */}
            <div className="grid gap-3 md:gap-4 grid-cols-1 md:grid-cols-7">
                <Card className="md:col-span-4">
                    <CardHeader>
                        <CardTitle>Revenue Trend</CardTitle>
                    </CardHeader>
                    <CardContent className="pl-2">
                        <RevenueChart data={stats.revenue_trend} />
                    </CardContent>
                </Card>
                <Card className="md:col-span-3">
                    <CardHeader>
                        <CardTitle>Order Status</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <OrderStatusChart data={stats.order_status_distribution} />
                    </CardContent>
                </Card>
            </div>

            {/* Charts Row 2 */}
            <div className="grid gap-3 md:gap-4 grid-cols-1 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Meal Preference</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <MealTypeChart data={stats.meal_type_distribution} />
                    </CardContent>
                </Card>

                <TopItems />
            </div>

            {/* Top Customers */}
            <TopCustomers />
        </div>
    );
}
