// TypeScript interfaces matching backend schemas

export interface User {
    id: string;
    phone: string;
    email: string;
    role: 'vendor' | 'customer';
    name?: string;
}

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

export interface CustomerProfile {
    id: string;
    user_id: string;
    current_address?: string;
    default_vendor_id?: string;
}

export interface OrderItem {
    id?: string;
    order_id?: string;
    menu_item_id: string;
    quantity: number;
    price_at_time?: number;
    item_name?: string;  // For convenience in responses
    menu_item?: MenuItem;
}

export interface Order {
    id: string;
    customer_id: string;
    vendor_id: string;
    status: 'pending' | 'accepted' | 'delivered' | 'cancelled';
    total_amount: number;
    order_date: string;
    meal_type: 'lunch' | 'dinner';
    items: OrderItem[];
    vendor?: Vendor;
    customer_name?: string;
    customer_address?: string;
}

// API Request/Response Types

export interface RegisterRequest {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: 'customer' | 'vendor';
}

export interface LoginRequest {
    email: string;
    password: string;
    role?: 'customer' | 'vendor';  // Optional: for role-specific login
}

export interface LoginResponse {
    access_token: string;
    token_type: string;
    user: User;
    role: 'vendor' | 'customer';
}

export interface ForgotPasswordRequest {
    email: string;
}

export interface ForgotPasswordResponse {
    message: string;
    reset_link?: string;  // Only in development mode
}

export interface ResetPasswordRequest {
    token: string;
    new_password: string;
}

export interface ResetPasswordResponse {
    message: string;
}

export interface RegisterVendorRequest {
    phone: string;
}

export interface UpdateVendorProfileRequest {
    business_name: string;
    address: string;
    service_areas: string[];
    lunch_cutoff_time?: string;
    dinner_cutoff_time?: string;
}

export interface CreateMenuItemRequest {
    item_name: string;
    price: number;
    description?: string;
    is_available: boolean;
}

export interface UpdateMenuItemRequest {
    item_name?: string;
    price?: number;
    description?: string;
    is_available?: boolean;
}

export interface UpdateCustomerProfileRequest {
    current_address: string;
}

export interface SetDefaultVendorRequest {
    vendor_id: string;
}

export interface PlaceOrderRequest {
    vendor_id: string;
    meal_type: 'lunch' | 'dinner';
    items: {
        menu_item_id: string;
        quantity: number;
    }[];
    delivery_address?: string; // Optional - will use profile address if not provided
}

export interface UpdateOrderStatusRequest {
    status: 'pending' | 'accepted' | 'delivered' | 'cancelled';
}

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

// Form Data Types (for UI components)

export interface VendorProfileFormData {
    business_name: string;
    address: string;
    service_areas: string;  // Comma-separated for form input
}

export interface MenuItemFormData {
    item_name: string;
    price: string;
    description: string;
    is_available: boolean;
}

export interface OrderFormData {
    meal_type: 'lunch' | 'dinner';
    delivery_address: string;
}

export interface CartItem {
    menu_item: MenuItem;
    quantity: number;
}

export interface VendorCustomer {
    customer_id: string;
    customer_name: string;
    customer_address: string;
    total_billing: number;
    order_count: number;
}

export interface VendorLockStatus {
    has_default_vendor: boolean;
    default_vendor_id?: string;
    monthly_order_count: number;
    is_locked: boolean;
    orders_remaining: number;
}

// Analytics Types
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
    extra?: any;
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

