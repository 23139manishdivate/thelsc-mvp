/**
 * API Request/Response Types
 * 
 * Types for API communication with the backend.
 */

import type {
    OrderStatus,
    NotificationType,
    NotificationChannelPreference
} from './models';

// ==================== AUTH API ====================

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
    role?: 'customer' | 'vendor';
}

export interface LoginResponse {
    access_token: string;
    token_type: string;
    user: {
        id: string;
        phone: string;
        email: string;
        role: 'vendor' | 'customer';
        name?: string;
    };
    role: 'vendor' | 'customer';
}

export interface ForgotPasswordRequest {
    email: string;
}

export interface ForgotPasswordResponse {
    message: string;
    reset_link?: string;
}

export interface ResetPasswordRequest {
    token: string;
    new_password: string;
}

export interface ResetPasswordResponse {
    message: string;
}

// ==================== VENDOR API ====================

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

export interface VendorAvailabilityCreate {
    date: string;
    lunch_available: boolean;
    dinner_available: boolean;
}

// ==================== CUSTOMER API ====================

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
    delivery_address?: string;
}

// ==================== ORDER API ====================

export interface UpdateOrderStatusRequest {
    status: OrderStatus;
    cancellation_reason?: string;
}

// ==================== NOTIFICATION API ====================

export interface NotificationPreferencesUpdate {
    push_enabled?: boolean;
    in_app_enabled?: boolean;
    preferences?: Record<string, NotificationChannelPreference>;
}

// ==================== FORM DATA TYPES ====================

export interface VendorProfileFormData {
    business_name: string;
    address: string;
    service_areas: string; // Comma-separated for form input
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
