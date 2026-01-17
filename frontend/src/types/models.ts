/**
 * Core Domain Models
 * 
 * TypeScript interfaces matching backend SQLAlchemy models.
 * These represent the core business entities in the system.
 */

// ==================== USER & AUTH MODELS ====================

export interface User {
    id: string;
    phone: string;
    email: string;
    role: 'vendor' | 'customer';
    name?: string;
}

// ==================== VENDOR MODELS ====================

export interface Vendor {
    id: string;
    user_id: string;
    business_name: string;
    address: string;
    service_areas: string[];
    is_active: boolean;
    lunch_cutoff_time?: string;
    dinner_cutoff_time?: string;
}

export interface MenuItem {
    id: string;
    vendor_id: string;
    item_name: string;
    price: number;
    description?: string;
    is_available: boolean;
}

export interface VendorCustomer {
    customer_id: string;
    customer_name: string;
    customer_address: string;
    total_billing: number;
    order_count: number;
}

export interface VendorCustomerDirectoryItem {
    customer_id: string;
    customer_name: string;
    customer_phone: string | null;
    total_billing: number;
    order_count: number;
    last_order_date: string | null;
    is_subscriber: boolean;
}

// ==================== CUSTOMER MODELS ====================

export interface CustomerProfile {
    id: string;
    user_id: string;
    current_address?: string;
    default_vendor_id?: string;
}

export interface VendorLockStatus {
    has_default_vendor: boolean;
    default_vendor_id?: string;
    monthly_order_count: number;
    is_locked: boolean;
    orders_remaining: number;
}

// ==================== ORDER MODELS ====================

export type OrderStatus =
    | 'pending'
    | 'accepted'
    | 'delivered'
    | 'cancelled_by_customer'
    | 'cancelled_by_vendor';

export interface OrderItem {
    id?: string;
    order_id?: string;
    menu_item_id: string;
    quantity: number;
    price_at_time?: number;
    item_name?: string;
    menu_item?: MenuItem;
}

export interface Order {
    id: string;
    customer_id: string;
    vendor_id: string;
    status: OrderStatus;
    total_amount: number;
    order_date: string;
    meal_type: 'lunch' | 'dinner';
    items: OrderItem[];
    vendor?: Vendor;
    vendor_name?: string;
    customer_name?: string;
    customer_address?: string;
    cancellation_reason?: string;
    cancelled_by?: string;
    cancelled_at?: string;
}

export interface CartItem {
    menu_item: MenuItem;
    quantity: number;
}

// ==================== BILLING MODELS ====================

export interface VendorBillingGroup {
    vendor_id: string;
    vendor_name: string;
    total_amount: number;
    orders: Order[];
}

export interface BillingResponse {
    total_due: number;
    order_count: number;
    vendor_groups: VendorBillingGroup[];
}

// ==================== ANALYTICS MODELS ====================

export interface KPIStats {
    total_revenue: number;
    total_orders: number;
    avg_order_value: number;
    cancellation_rate: number;
    revenue_growth: number;
    orders_growth: number;
}

export interface ChartDataPoint {
    name: string;
    value: number;
    extra?: unknown;
}

export interface VendorDashboardStats {
    kpi: KPIStats;
    revenue_trend: ChartDataPoint[];
    order_status_distribution: ChartDataPoint[];
    meal_type_distribution: ChartDataPoint[];
}

export interface CustomerInsight {
    customer_id: string;
    name: string;
    phone: string;
    total_orders: number;
    total_spend: number;
    last_order_date: string | null;
    days_since_last_order: number;
    loyalty_tier: string;
    status: string;
}

export interface MenuMatrixItem {
    id: string;
    name: string;
    price: number;
    quantity_sold: number;
    total_revenue: number;
    quadrant: string;
}

// ==================== AVAILABILITY MODELS ====================

export interface MealAvailability {
    lunch: boolean;
    dinner: boolean;
}

export interface VendorAvailabilityDisplay {
    today: MealAvailability;
    tomorrow: MealAvailability;
}

export interface VendorAvailabilityResponse {
    id: string;
    vendor_id: string;
    date: string;
    lunch_available: boolean;
    dinner_available: boolean;
    created_at: string;
    updated_at: string;
}

export interface AvailabilityChangeResponse {
    availability: VendorAvailabilityResponse;
    affected_order_count: number;
    affected_order_ids: string[];
    notifications_sent: number;
}

export interface VendorWithAvailability extends Vendor {
    availability: VendorAvailabilityDisplay;
}

// ==================== NOTIFICATION MODELS ====================

export type NotificationType =
    | 'order_accepted'
    | 'order_delivered'
    | 'order_cancelled_by_vendor'
    | 'new_order'
    | 'order_cancelled_by_customer'
    | 'vendor_unavailable_lunch'
    | 'vendor_unavailable_dinner'
    | 'vendor_unavailable_full_day'
    | 'system_announcement'
    | 'welcome'
    | 'order_update'
    | 'system';

export const CRITICAL_NOTIFICATION_TYPES: NotificationType[] = [
    'order_cancelled_by_vendor',
    'new_order',
    'vendor_unavailable_lunch',
    'vendor_unavailable_dinner',
    'vendor_unavailable_full_day',
];

export interface Notification {
    id: string;
    type: NotificationType;
    title?: string;
    message: string;
    data?: Record<string, unknown>;
    is_read: boolean;
    is_critical: boolean;
    created_at: string;
    read_at?: string;
}

export interface NotificationListResponse {
    notifications: Notification[];
    total: number;
    unread_count: number;
}

export interface UnreadCountResponse {
    count: number;
}

export interface NotificationChannelPreference {
    push: boolean;
    in_app: boolean;
}

export interface NotificationPreferences {
    push_enabled: boolean;
    in_app_enabled: boolean;
    preferences?: Record<NotificationType, NotificationChannelPreference>;
}
