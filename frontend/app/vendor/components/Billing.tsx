import { getISTDateString, getISTDateWithOffset } from '@/lib/dateUtils';
import React, { useState, useEffect } from 'react';
import api from '@/lib/api';
import type { Order } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getOrderStatusBadge } from '@/components/ui/badge';
import { DollarSign, ShoppingBag, TrendingUp, Calendar } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export default function Billing() {
    const { isSynced } = useAuth();
    const [filter, setFilter] = useState<'today' | '7days' | '30days'>('today');
    const [orders, setOrders] = useState<Order[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [stats, setStats] = useState({
        totalRevenue: 0,
        totalOrders: 0,
        avgOrderValue: 0
    });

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

    const calculateStats = (ordersData: Order[]) => {
        // Exclude all cancellation statuses
        const cancelledStatuses = ['cancelled', 'cancelled_by_customer', 'cancelled_by_vendor'];
        const validOrders = ordersData.filter(o => !cancelledStatuses.includes(o.status));
        const totalRevenue = validOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
        const totalOrders = validOrders.length;
        const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

        setStats({
            totalRevenue,
            totalOrders,
            avgOrderValue
        });
    };

    const loadData = React.useCallback(async () => {
        if (!isSynced) return;
        setIsLoading(true);
        try {
            const { startDate, endDate } = getDateRange(filter);
            const data = await api.vendor.getOrders(undefined, startDate, endDate);
            setOrders(data);
            calculateStats(data);
        } catch (error) {
            console.error('Error loading billing data:', error);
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
            currency: 'INR'
        }).format(amount);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight">Accounts & Billing</h2>
                    <p className="text-muted-foreground">
                        Manage your earnings and view order statistics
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

            {/* Stats Cards */}
            <div className="grid gap-4 md:grid-cols-3">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">
                            Total Revenue
                        </CardTitle>
                        <DollarSign className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{formatCurrency(stats.totalRevenue)}</div>
                        <p className="text-xs text-muted-foreground">
                            {filter === 'today' ? 'For today' : `In the last ${filter === '7days' ? '7' : '30'} days`}
                        </p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">
                            Total Orders
                        </CardTitle>
                        <ShoppingBag className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{stats.totalOrders}</div>
                        <p className="text-xs text-muted-foreground">
                            {filter === 'today' ? 'For today' : `In the last ${filter === '7days' ? '7' : '30'} days`}
                        </p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">
                            Avg. Order Value
                        </CardTitle>
                        <TrendingUp className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{formatCurrency(stats.avgOrderValue)}</div>
                        <p className="text-xs text-muted-foreground">
                            Per order average
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Recent Transactions Table */}
            <Card>
                <CardHeader>
                    <CardTitle>Recent Transactions</CardTitle>
                    <CardDescription>
                        A list of your recent orders and their billing status.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Order ID</TableHead>
                                <TableHead>Customer</TableHead>
                                <TableHead>Date</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Amount</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center py-8">
                                        Loading transactions...
                                    </TableCell>
                                </TableRow>
                            ) : orders.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                                        No orders found for the selected period.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                orders.slice(0, 10).map((order) => (
                                    <TableRow key={order.id}>
                                        <TableCell className="font-medium">#{order.id.slice(0, 8).toUpperCase()}</TableCell>
                                        <TableCell>{order.customer_name || 'Unknown'}</TableCell>
                                        <TableCell>{new Date(order.order_date).toLocaleDateString()}</TableCell>
                                        <TableCell>{getOrderStatusBadge(order.status)}</TableCell>
                                        <TableCell className="text-right">{formatCurrency(Number(order.total_amount || 0))}</TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
