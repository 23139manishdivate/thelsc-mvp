'use client';

import React, { useState, useEffect, useMemo } from 'react';
import api from '@/lib/api';
import type { Order, MenuItem } from '@/lib/types';
import { Card } from '@/components/ui/card';
import Button from '@/components/ui/button';
import Layout from '@/components/Layout';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
    Package,
    CalendarIcon,
    X,
    RefreshCw,
    Clock,
    CheckCircle2,
    XCircle,
    Loader2,
    Utensils,
    Search,
    TrendingUp,
    Receipt,
    Repeat,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Sparkles,
    Timer,
    Moon,
    ShoppingBag,
    Store,
    Sun,
    ArrowUp
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCart } from '@/contexts/CartContext';
import { toISTDateString, toISTTimeString, getISTDateString, getISTDateWithOffset } from '@/lib/dateUtils';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';

// --- Types ---

type OrderFilter = 'current' | 'past';
type QuickDateFilter = 'all' | 'today' | 'yesterday' | 'week';

// --- Config ---

const statusConfig: Record<string, {
    icon: React.ElementType;
    color: string;
    bgColor: string;
    borderColor: string;
    gradient: string;
    label: string;
    step: number;
}> = {
    pending: {
        icon: Clock,
        color: 'text-amber-500',
        bgColor: 'bg-amber-500/10',
        borderColor: 'border-amber-500/20',
        gradient: 'from-amber-500 to-orange-500',
        label: 'Order Placed',
        step: 1
    },
    accepted: {
        icon: Sparkles,
        color: 'text-sky-500',
        bgColor: 'bg-sky-500/10',
        borderColor: 'border-sky-500/20',
        gradient: 'from-sky-400 to-cyan-500',
        label: 'Accepted',
        step: 2
    },
    delivered: {
        icon: CheckCircle2,
        color: 'text-emerald-500',
        bgColor: 'bg-emerald-500/10',
        borderColor: 'border-emerald-500/20',
        gradient: 'from-emerald-400 to-teal-500',
        label: 'Delivered',
        step: 3
    },
    cancelled_by_customer: {
        icon: XCircle,
        color: 'text-zinc-500',
        bgColor: 'bg-zinc-500/10',
        borderColor: 'border-zinc-500/20',
        gradient: 'from-zinc-400 to-zinc-500',
        label: 'Cancelled',
        step: 0
    },
    cancelled_by_vendor: {
        icon: XCircle,
        color: 'text-red-500',
        bgColor: 'bg-red-500/10',
        borderColor: 'border-red-500/20',
        gradient: 'from-red-400 to-rose-500',
        label: 'Cancelled',
        step: 0
    },
};

// --- Components ---

const OrderSkeleton = () => (
    <div className="w-full h-32 rounded-2xl bg-muted/20 animate-pulse border border-border/40" />
);

const StatsCard = ({
    icon: Icon,
    label,
    value,
    subValue,
    trend,
    colorClass
}: {
    icon: React.ElementType;
    label: string;
    value: string | number;
    subValue?: string;
    trend?: 'up' | 'down' | 'neutral';
    colorClass: string;
}) => (
    <div className="relative overflow-hidden p-4 rounded-3xl bg-card border border-border/60 shadow-sm hover:shadow-md transition-all duration-300 group min-w-[150px] flex flex-col justify-between h-full">
        <div className={cn("absolute inset-0 opacity-0 group-hover:opacity-5 transition-opacity duration-300", colorClass.replace('text-', 'bg-'))} />

        <div className="flex justify-between items-start mb-2">
            <div className={cn("p-2 rounded-xl bg-muted/30 transition-colors group-hover:bg-muted/50", colorClass)}>
                <Icon className="w-4 h-4" />
            </div>
            {trend && (
                <div className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-muted/50 self-start",
                    trend === 'up' ? 'text-emerald-500' : 'text-rose-500'
                )}>
                    {trend === 'up' ? '↑' : '↓'}
                </div>
            )}
        </div>

        <div className="space-y-0.5">
            <h3 className="text-2xl font-bold tracking-tight text-foreground">{value}</h3>
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide opacity-80">{label}</p>
        </div>

        {subValue && (
            <div className="mt-3 pt-2 border-t border-border/40">
                <p className="text-xs text-muted-foreground truncate">{subValue}</p>
            </div>
        )}
    </div>
);

// --- Main Page Component ---

export default function OrdersPage() {
    const router = useRouter();
    const { isSynced } = useAuth();
    const { addItem, clearCart } = useCart();
    const [allOrders, setAllOrders] = useState<Order[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [mounted, setMounted] = useState(false);

    // Filters
    const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
    const [activeTab, setActiveTab] = useState<OrderFilter>('current');
    const [quickDateFilter, setQuickDateFilter] = useState<QuickDateFilter>('all');
    const [searchQuery, setSearchQuery] = useState('');

    // Pagination - for past orders
    const [currentPage, setCurrentPage] = useState(1);
    const ordersPerPage = 10;

    // UI State
    const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [orderToCancel, setOrderToCancel] = useState<Order | null>(null);
    const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);

    // Pull-to-Refresh State
    const [pullDistance, setPullDistance] = useState(0);
    const [isPulling, setIsPulling] = useState(false);
    const pullThreshold = 80;

    // Track if we have orders to avoid circular dependency in loadOrders
    const hasOrdersRef = React.useRef(false);

    const loadOrders = React.useCallback(async (silent = false) => {
        if (!silent && !hasOrdersRef.current) setIsLoading(true);
        if (silent) setIsRefreshing(true);
        setError(null);
        try {
            const ordersData = await api.customer.getOrders();
            setAllOrders(ordersData);
            hasOrdersRef.current = ordersData.length > 0;
        } catch (error: unknown) {
            console.error('Error loading orders:', error);
            const err = error as { response?: { data?: { detail?: string | object } } };
            const detail = err?.response?.data?.detail;
            setError(detail ? (typeof detail === 'string' ? detail : JSON.stringify(detail)) : 'Failed to load orders');
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
            setPullDistance(0);
            setIsPulling(false);
        }
    }, []);

    // Initial Load
    useEffect(() => {
        setMounted(true);
        if (isSynced) loadOrders();
    }, [isSynced, loadOrders]);

    useEffect(() => {
        // Polling for live updates - 10 second interval for quick feedback during development
        const timer = setInterval(() => {
            if (isSynced && document.visibilityState === 'visible') {
                loadOrders(true);
            }
        }, 10000); // Poll every 10 seconds

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') loadOrders(true);
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [isSynced, loadOrders]);

    // Pull-to-Refresh Handler
    useEffect(() => {
        let startY = 0;
        let currentY = 0;

        const handleTouchStart = (e: TouchEvent) => {
            if (window.scrollY === 0) {
                startY = e.touches[0].clientY;
                setIsPulling(true);
            }
        };

        const handleTouchMove = (e: TouchEvent) => {
            if (!isPulling || window.scrollY > 0) return;
            currentY = e.touches[0].clientY;
            const distance = Math.max(0, (currentY - startY) * 0.5);
            if (distance > 0) {
                setPullDistance(Math.min(distance, pullThreshold * 1.5));
            }
        };

        const handleTouchEnd = () => {
            if (pullDistance >= pullThreshold && !isRefreshing) {
                loadOrders(true);
            } else {
                setPullDistance(0);
            }
            setIsPulling(false);
        };

        document.addEventListener('touchstart', handleTouchStart, { passive: true });
        document.addEventListener('touchmove', handleTouchMove, { passive: true });
        document.addEventListener('touchend', handleTouchEnd);

        return () => {
            document.removeEventListener('touchstart', handleTouchStart);
            document.removeEventListener('touchmove', handleTouchMove);
            document.removeEventListener('touchend', handleTouchEnd);
        };
    }, [isPulling, pullDistance, isRefreshing, loadOrders]);

    // --- Computed Data ---

    const orderStats = useMemo(() => {
        const now = new Date();
        const thisMonth = allOrders.filter(o => {
            const d = new Date(o.order_date);
            return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        });
        // Calculate spent and avg from only THIS MONTH's delivered orders
        const thisMonthDelivered = thisMonth.filter(o => o.status === 'delivered');
        const active = allOrders.filter(o => ['pending', 'accepted'].includes(o.status));
        const totalSpent = thisMonthDelivered.reduce((sum, o) => sum + Number(o.total_amount), 0);

        return {
            count: thisMonth.length,
            spent: totalSpent,
            avg: thisMonthDelivered.length ? totalSpent / thisMonthDelivered.length : 0,
            active: active.length
        };
    }, [allOrders]);

    const filteredOrders = useMemo(() => {
        let orders = [...allOrders];

        // Status Tab
        if (activeTab === 'current') {
            orders = orders.filter(o => ['pending', 'accepted'].includes(o.status));
        } else if (activeTab === 'past') {
            orders = orders.filter(o => ['delivered', 'cancelled_by_customer', 'cancelled_by_vendor'].includes(o.status));
        }

        // Date Filters — use IST-aware date string comparison
        // Backend stores datetimes as naive IST, so we must compare using IST date strings
        if (quickDateFilter !== 'all') {
            const todayIST = getISTDateString();
            const yesterdayIST = getISTDateWithOffset(-1);
            const weekStartIST = getISTDateWithOffset(-6);

            orders = orders.filter(o => {
                const orderDateIST = toISTDateString(o.order_date);
                if (quickDateFilter === 'today') return orderDateIST === todayIST;
                if (quickDateFilter === 'yesterday') return orderDateIST === yesterdayIST;
                if (quickDateFilter === 'week') return orderDateIST >= weekStartIST && orderDateIST <= todayIST;
                return true;
            });
        }
        if (selectedDate) {
            orders = orders.filter(o => toISTDateString(o.order_date) === format(selectedDate, 'yyyy-MM-dd'));
        }

        // Search
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            orders = orders.filter(o =>
                o.id.toLowerCase().includes(q) ||
                o.vendor_name?.toLowerCase().includes(q) ||
                o.items.some(i => i.item_name?.toLowerCase().includes(q))
            );
        }

        return orders.sort((a, b) => new Date(b.order_date).getTime() - new Date(a.order_date).getTime());
    }, [allOrders, activeTab, quickDateFilter, selectedDate, searchQuery]);

    // Pagination computed values
    const totalOrders = filteredOrders.length;
    const totalPages = Math.ceil(totalOrders / ordersPerPage);
    const paginatedOrders = useMemo(() => {
        // For 'current' tab, show all orders (no pagination)
        if (activeTab === 'current') return filteredOrders;

        // For 'past' tab, apply pagination
        const startIndex = (currentPage - 1) * ordersPerPage;
        const endIndex = startIndex + ordersPerPage;
        return filteredOrders.slice(startIndex, endIndex);
    }, [filteredOrders, currentPage, ordersPerPage, activeTab]);

    // Reset page when filters change
    useEffect(() => {
        setCurrentPage(1);
    }, [activeTab, quickDateFilter, selectedDate, searchQuery]);

    const groupedOrders = useMemo(() => {
        const groups: Record<string, Order[]> = {};
        paginatedOrders.forEach(o => {
            const k = toISTDateString(o.order_date);
            if (!groups[k]) groups[k] = [];
            groups[k].push(o);
        });
        return groups;
    }, [paginatedOrders]);

    // --- Actions ---

    const handleReorder = (order: Order) => {
        clearCart();
        order.items.forEach(item => {
            // If menu_item is available, use it directly
            if (item.menu_item) {
                addItem(item.menu_item, item.quantity);
            } else {
                // Construct a MenuItem-like object from the OrderItem data
                // This handles cases where the API returns order items without the full menu_item object
                const constructedMenuItem: MenuItem = {
                    id: item.menu_item_id,
                    vendor_id: order.vendor_id,
                    item_name: item.item_name || 'Unknown Item',
                    price: item.price_at_time || 0,
                    description: '',
                    is_available: true, // Assume available for reorder
                };
                addItem(constructedMenuItem, item.quantity);
            }
        });

        // Navigate to order page
        router.push(`/customer/order?meal_type=${order.meal_type}`);
    };

    const handleCancel = async () => {
        if (!orderToCancel) return;

        // Store previous order for rollback
        const orderId = orderToCancel.id;
        const previousOrder = allOrders.find(o => o.id === orderId);

        // 1. OPTIMISTIC UPDATE - Update UI immediately
        setAllOrders(prev => prev.map(order =>
            order.id === orderId
                ? { ...order, status: 'cancelled_by_customer' as Order['status'] }
                : order
        ));
        setCancellingOrderId(orderId);
        setShowCancelDialog(false);
        setOrderToCancel(null);

        try {
            // 2. Make API call
            await api.customer.cancelOrder(orderId);

            // 3. SUCCESS - Silent refresh to sync with server
            loadOrders(true);
        } catch (e) {
            // 4. FAILURE - Revert to previous state
            console.error('Cancel order error:', e);
            if (previousOrder) {
                setAllOrders(prev => prev.map(order =>
                    order.id === orderId
                        ? previousOrder
                        : order
                ));
            }
            alert('Failed to cancel order. Please try again.');
        } finally {
            setCancellingOrderId(null);
        }
    };

    const formatTime = (dateStr: string) => {
        if (!mounted) return '';
        return toISTTimeString(dateStr);
    };

    // --- Render ---

    return (
        <Layout>
            {/* Pull-to-Refresh Indicator */}
            <AnimatePresence>
                {pullDistance > 0 && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed top-24 left-1/2 -translate-x-1/2 z-40"
                    >
                        <div
                            className={cn(
                                "flex items-center gap-2 px-4 py-2.5 rounded-full shadow-lg border backdrop-blur-xl transition-all duration-200",
                                pullDistance >= pullThreshold
                                    ? "bg-primary/20 border-primary/30 text-primary"
                                    : "bg-card/90 border-border/40 text-muted-foreground"
                            )}
                            style={{
                                transform: `scale(${0.8 + Math.min(pullDistance / pullThreshold, 1) * 0.2})`
                            }}
                        >
                            {isRefreshing ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <ArrowUp
                                    className="w-4 h-4 transition-transform duration-200"
                                    style={{
                                        transform: `rotate(${pullDistance >= pullThreshold ? 180 : 0}deg)`
                                    }}
                                />
                            )}
                            <span className="text-sm font-medium">
                                {isRefreshing ? 'Refreshing...' : pullDistance >= pullThreshold ? 'Release to refresh' : 'Pull to refresh'}
                            </span>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Floating Active Order Pill */}
            <AnimatePresence>
                {orderStats.active > 0 && activeTab !== 'current' && !isLoading && (
                    <motion.button
                        initial={{ opacity: 0, y: -20, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -20, scale: 0.9 }}
                        transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                        onClick={() => setActiveTab('current')}
                        className="fixed top-24 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-4 py-2.5 rounded-full bg-primary/90 text-primary-foreground shadow-lg shadow-primary/25 border border-primary/50 backdrop-blur-sm hover:bg-primary hover:shadow-xl hover:shadow-primary/30 transition-all duration-200 group"
                    >
                        <span className="relative flex h-2.5 w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary-foreground/60"></span>
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary-foreground"></span>
                        </span>
                        <span className="text-sm font-semibold">
                            {orderStats.active} order{orderStats.active > 1 ? 's' : ''} in progress
                        </span>
                        <ChevronDown className="w-4 h-4 opacity-60 group-hover:opacity-100 transition-opacity -rotate-90" />
                    </motion.button>
                )}
            </AnimatePresence>

            <div className="min-h-screen pb-20">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">

                    {/* Header */}
                    <div className="flex items-center justify-between gap-4 mb-8">
                        <div>
                            <h1 className="text-3xl sm:text-4xl tracking-tight text-foreground font-(--font-display)">
                                My Orders
                            </h1>
                            <p className="text-muted-foreground mt-1 text-sm sm:text-lg hidden sm:block">
                                Manage your meals and track deliveries
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="icon"
                            className="h-10 w-10 sm:w-auto sm:px-4 rounded-xl gap-2 border-border/60 hover:bg-muted/50 transition-colors shrink-0"
                            onClick={() => loadOrders(true)}
                            disabled={isRefreshing}
                        >
                            <RefreshCw className={cn("w-4 h-4", isRefreshing && "animate-spin")} />
                            <span className="hidden sm:inline">Sync</span>
                        </Button>
                    </div>

                    {/* Stats Section */}
                    {/* Mobile: Horizontal Scroll with snap */}
                    <div className="flex overflow-x-auto pb-4 gap-4 mb-8 snap-x lg:grid lg:grid-cols-4 lg:overflow-visible">
                        <StatsCard
                            icon={Package}
                            label="This Month"
                            value={orderStats.count}
                            subValue="orders placed"
                            colorClass="text-purple-500"
                            trend="up"
                        />
                        <StatsCard
                            icon={Receipt}
                            label="Total Spent"
                            value={`₹${orderStats.spent.toLocaleString()}`}
                            subValue="this month"
                            colorClass="text-emerald-500"
                        />
                        <StatsCard
                            icon={TrendingUp}
                            label="Avg. Order"
                            value={`₹${Math.round(orderStats.avg)}`}
                            subValue="per meal"
                            colorClass="text-primary"
                        />
                        <StatsCard
                            icon={Timer}
                            label="In Progress"
                            value={orderStats.active}
                            subValue={orderStats.active > 0 ? "Track now" : "All delivered"}
                            colorClass="text-amber-500"
                        />
                    </div>

                    {/* Controls Toolbar */}
                    <div className="sticky top-20 z-30 mb-8">
                        <div className="relative rounded-2xl overflow-hidden backdrop-blur-2xl border border-white/10 shadow-lg shadow-black/5 p-2 transition-all duration-300">
                            {/* Glass gradient overlay */}
                            <div className="absolute inset-0 bg-linear-to-br from-zinc-900/90 via-zinc-900/80 to-zinc-900/90" />
                            {/* Top highlight for glass effect */}
                            <div className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-white/20 to-transparent" />
                            {/* Inner content wrapper */}
                            <div className="relative">
                                <div className="flex flex-col lg:flex-row gap-3">
                                    {/* Search */}
                                    <div className="relative flex-1">
                                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                        <input
                                            type="text"
                                            placeholder="Search orders, items, or vendors..."
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            className="w-full h-11 pl-10 pr-4 rounded-xl bg-white/5 border border-white/10 text-foreground focus:bg-background focus:border-primary/30 focus:ring-2 focus:ring-primary/10 outline-none transition-all placeholder:text-foreground/50"
                                        />
                                        {searchQuery && (
                                            <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:bg-muted rounded-full">
                                                <X className="w-3 h-3 text-muted-foreground" />
                                            </button>
                                        )}
                                    </div>

                                    <div className="h-px lg:h-11 lg:w-px bg-border/40 hidden lg:block" />

                                    {/* Filters Row */}
                                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
                                        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as OrderFilter)} className="w-auto shrink-0">
                                            <TabsList className="h-11 p-1 bg-white/5 border border-white/10 rounded-xl">
                                                <TabsTrigger value="current" className="rounded-lg px-4 text-sm text-foreground/80 data-[state=active]:text-foreground">Active</TabsTrigger>
                                                <TabsTrigger value="past" className="rounded-lg px-4 text-sm text-foreground/80 data-[state=active]:text-foreground">Past</TabsTrigger>
                                            </TabsList>
                                        </Tabs>

                                        <div className="h-6 w-px bg-border/40 mx-1 shrink-0" />

                                        <div className="flex gap-1 shrink-0">
                                            {(['today', 'yesterday'] as const).map(f => (
                                                <button
                                                    key={f}
                                                    onClick={() => {
                                                        setQuickDateFilter(quickDateFilter === f ? 'all' : f);
                                                        setSelectedDate(undefined);
                                                    }}
                                                    className={cn(
                                                        "h-11 px-4 rounded-xl text-sm font-medium transition-all border shrink-0",
                                                        quickDateFilter === f
                                                            ? "bg-primary text-primary-foreground border-primary"
                                                            : "bg-transparent border-transparent hover:bg-white/10 text-foreground/70 hover:text-foreground"
                                                    )}
                                                >
                                                    {f.charAt(0).toUpperCase() + f.slice(1)}
                                                </button>
                                            ))}

                                            <Popover>
                                                <PopoverTrigger asChild>
                                                    <Button
                                                        variant="ghost"
                                                        className={cn("h-11 w-11 p-0 rounded-xl border border-transparent shrink-0", selectedDate && "border-primary bg-primary/10 text-primary")}
                                                    >
                                                        <CalendarIcon className="w-5 h-5" />
                                                    </Button>
                                                </PopoverTrigger>
                                                <PopoverContent align="end" className="p-0 border-border/60">
                                                    <Calendar
                                                        mode="single"
                                                        selected={selectedDate}
                                                        onSelect={(d) => {
                                                            setSelectedDate(d);
                                                            setQuickDateFilter('all');
                                                        }}
                                                        initialFocus
                                                    />
                                                </PopoverContent>
                                            </Popover>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Content Area */}
                    <div className="space-y-8 min-h-[400px]">
                        {isLoading ? (
                            <div className="space-y-4">
                                {[1, 2, 3].map(i => <OrderSkeleton key={i} />)}
                            </div>
                        ) : error ? (
                            <div className="text-center py-20">
                                <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4 text-red-500">
                                    <XCircle className="w-8 h-8" />
                                </div>
                                <h3 className="text-lg font-medium">Failed to load orders</h3>
                                <p className="text-muted-foreground mb-4">{error}</p>
                                <Button onClick={() => loadOrders()} variant="outline">Try Again</Button>
                            </div>
                        ) : filteredOrders.length === 0 ? (
                            <div className="text-center py-20 px-6 border-2 border-dashed border-zinc-700 rounded-3xl bg-muted/5">
                                <div className="w-20 h-20 bg-muted/30 rounded-full flex items-center justify-center mx-auto mb-6 text-muted-foreground">
                                    {searchQuery ? <Search className="w-8 h-8 opacity-50" /> : <ShoppingBag className="w-8 h-8 opacity-50" />}
                                </div>
                                <h3 className="text-xl font-medium mb-2">No orders found</h3>
                                <p className="text-muted-foreground max-w-sm mx-auto mb-6">
                                    {searchQuery ? "We couldn't find any orders matching your search." : "Looks like you haven't placed any orders yet."}
                                </p>
                                {(searchQuery || quickDateFilter !== 'all' || selectedDate) && (
                                    <Button
                                        onClick={() => {
                                            setSearchQuery('');
                                            setActiveTab('current');
                                            setQuickDateFilter('all');
                                            setSelectedDate(undefined);
                                        }}
                                        variant="outline"
                                    >
                                        Clear Filters
                                    </Button>
                                )}
                            </div>
                        ) : (
                            Object.entries(groupedOrders).map(([dateLabel, orders]) => (
                                <div key={dateLabel} className="relative">
                                    {/* Date Header */}
                                    <div className="relative py-6 pointer-events-none">
                                        <div className="flex items-center gap-4">
                                            <div className="h-px flex-1 bg-border/40" />
                                            <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground bg-muted/30 px-3 py-1 rounded-full border border-border/40 shadow-sm">
                                                {dateLabel === getISTDateString() ? 'Today' :
                                                    dateLabel === getISTDateWithOffset(-1) ? 'Yesterday' :
                                                        format(parseISO(dateLabel), 'EEEE, MMMM d')}
                                            </span>
                                            <div className="h-px flex-1 bg-border/40" />
                                        </div>
                                    </div>

                                    <div className="space-y-4">
                                        {orders.map((order) => {
                                            const statusKey = order.status || 'pending';
                                            const config = statusConfig[statusKey] || statusConfig.pending;
                                            const isActive = ['pending', 'accepted'].includes(order.status);
                                            const canCancel = order.status === 'pending'; // Only pending orders can be cancelled
                                            const isExpanded = expandedOrderId === order.id;

                                            return (
                                                <motion.div
                                                    initial={{ opacity: 0, y: 20 }}
                                                    whileInView={{ opacity: 1, y: 0 }}
                                                    viewport={{ once: true, margin: "-50px" }}
                                                    key={order.id}
                                                >
                                                    <Card className={cn(
                                                        "group overflow-hidden border-border/40 transition-all duration-300 relative",
                                                        isActive ? "ring-1 ring-primary/20 shadow-lg shadow-primary/5 bg-linear-to-br from-card to-primary/5" : "hover:border-primary/20 hover:shadow-md bg-card/60 backdrop-blur-sm"
                                                    )}>
                                                        {/* Visual Status Bar - Refined */}
                                                        {isActive && (
                                                            <div className="absolute top-0 left-0 right-0 h-1 bg-muted/20 z-10">
                                                                <div
                                                                    className={cn("h-full bg-linear-to-r skew-x-12", config.gradient)}
                                                                    style={{
                                                                        width: config.label === 'Order Placed' ? '30%' : '70%',
                                                                        boxShadow: '0 0 10px rgba(0,0,0,0.1)'
                                                                    }}
                                                                />
                                                            </div>
                                                        )}

                                                        <div className="p-5 sm:p-6 relative z-0">
                                                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                                                                {/* Left: Icon & Info */}
                                                                <div className="flex gap-4">
                                                                    {/* Vendor Icon/Initials */}
                                                                    <div className={cn(
                                                                        "hidden sm:flex w-12 h-12 rounded-2xl items-center justify-center shrink-0 border transition-colors shadow-sm",
                                                                        config.bgColor, config.borderColor, config.color
                                                                    )}>
                                                                        {/* If vendor has logo use it, else generic */}
                                                                        <Store className="w-5 h-5 opacity-80" />
                                                                    </div>

                                                                    <div className="min-w-0">
                                                                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                                                            <h3 className="font-semibold text-lg text-foreground truncate max-w-[200px] sm:max-w-xs">
                                                                                {order.vendor_name || order.vendor?.business_name || 'Vendor'}
                                                                            </h3>
                                                                            <span className={cn(
                                                                                "px-2 py-0.5 rounded-full text-[10px] uppercase font-bold tracking-wider border",
                                                                                config.bgColor, config.borderColor, config.color
                                                                            )}>
                                                                                {config.label}
                                                                            </span>
                                                                        </div>

                                                                        <div className="flex items-center gap-3 text-sm text-muted-foreground flex-wrap">
                                                                            <span className="flex items-center gap-1.5">
                                                                                <Clock className="w-3.5 h-3.5" />
                                                                                {formatTime(order.order_date)}
                                                                            </span>
                                                                            <span className="hidden sm:inline text-border">•</span>
                                                                            <span className="flex items-center gap-1.5 capitalize">
                                                                                {order.meal_type === 'lunch' ? (
                                                                                    <Sun className="w-3.5 h-3.5 text-amber-500" />
                                                                                ) : (
                                                                                    <Moon className="w-3.5 h-3.5 text-indigo-400" />
                                                                                )}
                                                                                {order.meal_type}
                                                                            </span>
                                                                            <span className="hidden sm:inline text-border">•</span>
                                                                            <span className="font-mono text-xs opacity-60">#{order.id.slice(0, 8).toUpperCase()}</span>
                                                                        </div>
                                                                    </div>
                                                                </div>

                                                                {/* Right: Price & Quick Action */}
                                                                <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 w-full sm:w-auto mt-2 sm:mt-0 pt-3 sm:pt-0 border-t sm:border-0 border-border/40">
                                                                    <div className="font-bold text-xl text-foreground font-mono">
                                                                        ₹{Number(order.total_amount).toFixed(0)}
                                                                    </div>
                                                                    <div className="hidden sm:block">
                                                                        {isActive ? (
                                                                            <Button
                                                                                size="sm"
                                                                                variant="secondary"
                                                                                className="h-8 rounded-lg text-xs gap-1.5 font-medium bg-primary/10 text-primary hover:bg-primary/20"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setExpandedOrderId(isExpanded ? null : order.id);
                                                                                }}
                                                                            >
                                                                                <Timer className="w-3 h-3" />
                                                                                {isExpanded ? 'Hide Details' : 'View Details'}
                                                                            </Button>
                                                                        ) : (
                                                                            <Button
                                                                                size="sm"
                                                                                variant="default"
                                                                                className="h-8 rounded-lg text-xs gap-1.5 font-medium bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    handleReorder(order);
                                                                                }}
                                                                            >
                                                                                <Repeat className="w-3 h-3" />
                                                                                Reorder
                                                                            </Button>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            {/* Items Summary (Expandable) */}
                                                            <div className="mt-4">
                                                                <button
                                                                    className="w-full text-left"
                                                                    onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                                                                >
                                                                    <div className={cn(
                                                                        "p-3 rounded-xl border border-border/30 transition-all duration-300 flex items-center justify-between group/btn",
                                                                        isExpanded ? "bg-muted/30" : "bg-muted/10 hover:bg-muted/20"
                                                                    )}>
                                                                        <div className="flex gap-3 text-sm text-foreground/80 overflow-hidden">
                                                                            <Utensils className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
                                                                            <div className="truncate">
                                                                                {order.items.map((item, i) => (
                                                                                    <span key={i}>
                                                                                        {i > 0 && ', '}
                                                                                        <span className="font-medium text-foreground">{item.quantity}×</span> {item.item_name || item.menu_item?.item_name || 'Item'}
                                                                                    </span>
                                                                                ))}
                                                                            </div>
                                                                        </div>
                                                                        <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform duration-300 shrink-0 ml-2", isExpanded && "rotate-180")} />
                                                                    </div>
                                                                </button>

                                                                <AnimatePresence>
                                                                    {isExpanded && (
                                                                        <motion.div
                                                                            initial={{ height: 0, opacity: 0 }}
                                                                            animate={{ height: 'auto', opacity: 1 }}
                                                                            exit={{ height: 0, opacity: 0 }}
                                                                            className="overflow-hidden"
                                                                        >
                                                                            <div className="px-3 pb-3 pt-2 space-y-2 bg-muted/30 rounded-b-xl border-x border-b border-border/30 -mt-1 mx-0.5">
                                                                                {order.items.map((item, idx) => (
                                                                                    <div key={idx} className="flex justify-between text-sm py-1 border-b border-border/20 last:border-0">
                                                                                        <span className="text-muted-foreground">
                                                                                            <span className="text-foreground font-medium">{item.quantity}×</span> {item.item_name || item.menu_item?.item_name}
                                                                                        </span>
                                                                                        <span className="font-mono text-muted-foreground">₹{Number(item.price_at_time).toFixed(0)}</span>
                                                                                    </div>
                                                                                ))}

                                                                                {/* Mobile Actions in Expanded View */}
                                                                                <div className="sm:hidden pt-3 mt-2 border-t border-border/30 flex gap-2">
                                                                                    {!isActive && (
                                                                                        <Button
                                                                                            size="sm"
                                                                                            variant="default"
                                                                                            className="flex-1 rounded-lg gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
                                                                                            onClick={() => handleReorder(order)}
                                                                                        >
                                                                                            <Repeat className="w-3 h-3" />
                                                                                            Reorder
                                                                                        </Button>
                                                                                    )}
                                                                                    {canCancel && (
                                                                                        <Button
                                                                                            size="sm"
                                                                                            variant="outline"
                                                                                            className="flex-1 rounded-lg text-red-500 hover:bg-red-500/10 hover:text-red-600 border-red-200"
                                                                                            onClick={() => {
                                                                                                setOrderToCancel(order);
                                                                                                setShowCancelDialog(true);
                                                                                            }}
                                                                                        >
                                                                                            Cancel
                                                                                        </Button>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        </motion.div>
                                                                    )}
                                                                </AnimatePresence>
                                                            </div>

                                                            {/* Desktop Footer Actions */}
                                                            {canCancel && (
                                                                <div className="hidden sm:flex justify-end mt-4 pt-4 border-t border-border/30">
                                                                    <button
                                                                        onClick={() => {
                                                                            setOrderToCancel(order);
                                                                            setShowCancelDialog(true);
                                                                        }}
                                                                        className="text-sm font-medium text-zinc-300 hover:text-red-400 transition-colors px-3 py-1.5 hover:bg-red-500/10 rounded-lg"
                                                                    >
                                                                        Cancel Order
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </Card>
                                                </motion.div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Pagination Controls - Only for past orders */}
                    {activeTab === 'past' && totalPages > 1 && (
                        <div className="flex items-center justify-center gap-2 mt-8 pb-8">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                                className="h-10 w-10 p-0 rounded-xl border-border/60 hover:bg-muted/50 disabled:opacity-50"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </Button>

                            <div className="flex items-center gap-1 px-4">
                                {/* Show page numbers */}
                                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                    let pageNum: number;
                                    if (totalPages <= 5) {
                                        pageNum = i + 1;
                                    } else if (currentPage <= 3) {
                                        pageNum = i + 1;
                                    } else if (currentPage >= totalPages - 2) {
                                        pageNum = totalPages - 4 + i;
                                    } else {
                                        pageNum = currentPage - 2 + i;
                                    }

                                    return (
                                        <button
                                            key={pageNum}
                                            onClick={() => setCurrentPage(pageNum)}
                                            className={cn(
                                                "w-10 h-10 rounded-xl text-sm font-medium transition-all",
                                                currentPage === pageNum
                                                    ? "bg-primary text-primary-foreground shadow-lg"
                                                    : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                                            )}
                                        >
                                            {pageNum}
                                        </button>
                                    );
                                })}
                            </div>

                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                                className="h-10 w-10 p-0 rounded-xl border-border/60 hover:bg-muted/50 disabled:opacity-50"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </Button>
                        </div>
                    )}

                    {/* Order count info */}
                    {activeTab === 'past' && totalOrders > ordersPerPage && (
                        <p className="text-center text-sm text-muted-foreground pb-4">
                            Showing {Math.min((currentPage - 1) * ordersPerPage + 1, totalOrders)} - {Math.min(currentPage * ordersPerPage, totalOrders)} of {totalOrders} orders
                        </p>
                    )}
                </div>

                {/* Cancel Dialog */}
                <AnimatePresence>
                    {showCancelDialog && orderToCancel && (
                        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                            <motion.div
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                className="w-full max-w-md"
                            >
                                <Card className="border-border/60 shadow-2xl bg-card/95 backdrop-blur-xl overflow-hidden">
                                    <div className="absolute top-0 left-0 w-full h-1 bg-linear-to-r from-red-500 to-rose-500" />
                                    <div className="p-6 text-center">
                                        <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-6 text-red-500 shadow-inner">
                                            <XCircle className="w-8 h-8" />
                                        </div>
                                        <h3 className="text-xl font-bold mb-2 text-foreground">Cancel Order?</h3>
                                        <p className="text-muted-foreground mb-8 text-sm leading-relaxed">
                                            Are you sure you want to cancel order <span className="font-mono text-foreground font-semibold">#{orderToCancel.id.slice(0, 8)}</span>?
                                            <br />This action cannot be undone.
                                        </p>
                                        <div className="grid grid-cols-2 gap-3">
                                            <Button variant="outline" onClick={() => setShowCancelDialog(false)} className="h-12 rounded-xl border-border/50 hover:bg-muted">
                                                No, Keep it
                                            </Button>
                                            <Button
                                                variant="destructive"
                                                onClick={handleCancel}
                                                className="h-12 rounded-xl shadow-lg shadow-red-500/20 bg-linear-to-r from-red-500 to-rose-600 hover:from-red-600 hover:to-rose-700 border-0"
                                            >
                                                {cancellingOrderId ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Yes, Cancel'}
                                            </Button>
                                        </div>
                                    </div>
                                </Card>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>
            </div>
        </Layout >
    );
}
