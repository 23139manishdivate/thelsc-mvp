/**
 * Types and interfaces for the Order management system
 */
import type { Order, OrderStatus } from '@/lib/types';

export type MealType = 'lunch' | 'dinner';
export type StatusFilter = 'all' | 'pending' | 'accepted' | 'delivered' | 'cancelled';

/**
 * Quick statistics for order overview
 */
export interface QuickStats {
    pending: number;
    accepted: number;
    delivered: number;
    cancelled: number;
    totalRevenue: number;
}

/**
 * Props for the OrderFilters component
 */
export interface OrderFiltersProps {
    searchQuery: string;
    onSearchChange: (query: string) => void;
    statusFilter: StatusFilter;
    onStatusFilterChange: (filter: StatusFilter) => void;
    onClearFilters: () => void;
}

/**
 * Props for the OrderQuickStats component
 */
export interface OrderQuickStatsProps {
    stats: QuickStats;
    statusFilter: StatusFilter;
    onStatusFilterChange: (filter: StatusFilter) => void;
}

/**
 * Props for the OrderControlBar component
 */
export interface OrderControlBarProps {
    selectedDate: string;
    onDateChange: (date: string) => void;
    selectedMealType: MealType;
    onMealTypeChange: (mealType: MealType) => void;
    lunchCount: number;
    dinnerCount: number;
    pendingCount: number;
    acceptedCount: number;
    selectedCount: number;
    onBulkAccept: () => void;
    onBulkDeliver: () => void;
    onRefresh: () => void;
    onExport: () => void;
    isLoading: boolean;
    isBulkUpdating: boolean;
    hasFilteredOrders: boolean;
}

/**
 * Props for the OrderTableRow component
 */
export interface OrderTableRowProps {
    order: Order;
    isSelectable: boolean;
    isSelected: boolean;
    isUpdating: boolean;
    onToggleSelection: (orderId: string) => void;
    onStatusUpdate: (orderId: string, status: OrderStatus) => void;
    onCancelClick: (order: Order) => void;
}

/**
 * Props for the OrderCancelModal component
 */
export interface OrderCancelModalProps {
    isOpen: boolean;
    order: Order | null;
    reason: string;
    onReasonChange: (reason: string) => void;
    onConfirm: () => void;
    onCancel: () => void;
    isUpdating: boolean;
}

/**
 * Calculate quick stats from orders
 */
export function calculateQuickStats(orders: Order[], mealType: MealType): QuickStats {
    const mealOrders = orders.filter(o => o.meal_type === mealType);
    return {
        pending: mealOrders.filter(o => o.status === 'pending').length,
        accepted: mealOrders.filter(o => o.status === 'accepted').length,
        delivered: mealOrders.filter(o => o.status === 'delivered').length,
        cancelled: mealOrders.filter(o =>
            o.status === 'cancelled_by_customer' || o.status === 'cancelled_by_vendor'
        ).length,
        totalRevenue: mealOrders
            .filter(o => o.status !== 'cancelled_by_customer' && o.status !== 'cancelled_by_vendor')
            .reduce((sum, o) => sum + Number(o.total_amount || 0), 0)
    };
}

/**
 * Filter orders based on meal type, search query, and status
 */
export function filterOrders(
    orders: Order[],
    mealType: MealType,
    searchQuery: string,
    statusFilter: StatusFilter
): Order[] {
    let result = orders.filter(order => order.meal_type === mealType);

    // Apply search filter
    if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        result = result.filter(order =>
            order.customer_name?.toLowerCase().includes(query) ||
            order.id.toLowerCase().includes(query)
        );
    }

    // Apply status filter
    if (statusFilter !== 'all') {
        if (statusFilter === 'cancelled') {
            result = result.filter(o =>
                o.status === 'cancelled_by_customer' || o.status === 'cancelled_by_vendor'
            );
        } else {
            result = result.filter(o => o.status === statusFilter);
        }
    }

    // Sort by date descending (newest first)
    return result.sort((a, b) => new Date(b.order_date).getTime() - new Date(a.order_date).getTime());
}

/**
 * Export orders to CSV
 */
export function exportOrdersToCSV(orders: Order[], selectedDate: string, mealType: MealType): void {
    const headers = ['Order ID', 'Customer Name', 'Meal Type', 'Status', 'Amount', 'Order Time'];
    const rows = orders.map(order => [
        order.id,
        order.customer_name || 'Unknown',
        order.meal_type,
        order.status,
        `₹${Number(order.total_amount || 0).toFixed(2)}`,
        new Date(order.order_date).toLocaleString('en-IN')
    ]);

    const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orders_${selectedDate}_${mealType}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}
