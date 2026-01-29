# TheLSC Mobile API Reference

## Complete API Endpoint Documentation for React Native + Expo

> **Purpose**: This document provides a complete API reference with request/response examples for mobile app development. All endpoints are tested and derived from the actual backend implementation.

---

## Table of Contents

1. [Base Configuration](#base-configuration)
2. [Authentication](#authentication)
3. [Customer Endpoints](#customer-endpoints)
4. [Vendor Endpoints](#vendor-endpoints)
5. [Notification Endpoints](#notification-endpoints)
6. [Push Subscription Endpoints](#push-subscription-endpoints)
7. [Error Handling](#error-handling)

---

## Base Configuration

### API Base URL

```typescript
// Development
const API_URL = 'http://localhost:8000';

// Production
const API_URL = 'https://thelsc-backend.onrender.com';

// Mobile (Expo)
const API_URL = process.env.EXPO_PUBLIC_API_URL;
```

### Headers

```typescript
// All authenticated requests require:
{
    'Authorization': 'Bearer <clerk_jwt_token>',
    'Content-Type': 'application/json',
}

// Public endpoints (no auth required):
{
    'Content-Type': 'application/json',
}
```

### Axios Client Setup (Recommended for Mobile)

```typescript
import axios from 'axios';
import { getToken } from '@clerk/clerk-expo';

const apiClient = axios.create({
    baseURL: process.env.EXPO_PUBLIC_API_URL,
    timeout: 15000,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Request interceptor for auth token
apiClient.interceptors.request.use(async (config) => {
    try {
        const token = await getToken();
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
    } catch (error) {
        console.warn('Failed to get auth token:', error);
    }
    return config;
});

// Response interceptor for error handling
apiClient.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            // Handle token expiration - trigger re-auth
        }
        return Promise.reject(error);
    }
);
```

---

## Authentication

### POST /users/sync

**Purpose**: Sync Clerk user to backend database after authentication.

**Auth Required**: ✅ Yes

**Request**:

```typescript
interface UserSyncRequest {
    email: string;           // Required
    name: string;            // Required
    role: 'customer' | 'vendor';  // Required
    phone?: string;          // Optional
}
```

**Example**:

```typescript
const response = await apiClient.post('/users/sync', {
    email: 'user@example.com',
    name: 'John Doe',
    role: 'customer',
    phone: '9876543210'
});
```

**Response (200)**:

```json
{
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "clerk_id": "user_2abc123",
    "email": "user@example.com",
    "is_new_user": true
}
```

**Error Responses**:

- `400`: User with different role already exists
- `401`: Invalid or missing token
- `422`: Validation error (missing fields)

---

### GET /users/me

**Purpose**: Get current authenticated user profile.

**Auth Required**: ✅ Yes

**Example**:

```typescript
const response = await apiClient.get('/users/me');
```

**Response (200)**:

```json
{
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "clerk_id": "user_2abc123",
    "email": "user@example.com",
    "phone": "9876543210",
    "role": "customer",
    "name": "John Doe",
    "created_at": "2024-01-15T10:30:00+05:30"
}
```

---

## Customer Endpoints

### GET /customer/vendors

**Purpose**: Discover vendors by pincode/service area.

**Auth Required**: ❌ No

**Query Parameters**:

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| area | string | No | Pincode to filter vendors |

**Example**:

```typescript
const response = await apiClient.get('/customer/vendors', {
    params: { area: '110001' }
});
```

**Response (200)**:

```json
[
    {
        "id": "vendor-uuid-1",
        "business_name": "Mom's Kitchen",
        "address": "123 Main Street, Delhi",
        "service_areas": ["110001", "110002", "110003"],
        "is_active": true,
        "lunch_cutoff_time": "09:30",
        "dinner_cutoff_time": "17:00",
        "availability": {
            "today": {
                "lunch": true,
                "dinner": true
            },
            "tomorrow": {
                "lunch": true,
                "dinner": false
            }
        }
    }
]
```

---

### POST /customer/set-default

**Purpose**: Set a vendor as the customer's default vendor.

**Auth Required**: ✅ Yes

**Business Rule**: Customer must have 21 orders with current vendor before changing.

**Request**:

```typescript
interface SetDefaultVendorRequest {
    vendor_id: string;  // UUID
}
```

**Example**:

```typescript
const response = await apiClient.post('/customer/set-default', {
    vendor_id: 'vendor-uuid-1'
});
```

**Response (200)**:

```json
{
    "message": "Default vendor set successfully",
    "vendor_id": "vendor-uuid-1"
}
```

**Error (400)** - Lock in effect:

```json
{
    "error": true,
    "message": "You need 15 more orders with your current vendor this month to change. Current progress: 6/21 orders.",
    "status_code": 400
}
```

---

### GET /customer/default-vendor

**Purpose**: Get the customer's current default vendor.

**Auth Required**: ✅ Yes

**Example**:

```typescript
const response = await apiClient.get('/customer/default-vendor');
```

**Response (200)** - Has default:

```json
{
    "id": "vendor-uuid-1",
    "business_name": "Mom's Kitchen",
    "address": "123 Main Street, Delhi",
    "service_areas": ["110001", "110002"],
    "is_active": true,
    "lunch_cutoff_time": "09:30",
    "dinner_cutoff_time": "17:00"
}
```

**Response (200)** - No default:

```json
null
```

---

### GET /customer/vendor-lock-status

**Purpose**: Get the customer's vendor lock status and monthly progress.

**Auth Required**: ✅ Yes

**Example**:

```typescript
const response = await apiClient.get('/customer/vendor-lock-status');
```

**Response (200)**:

```json
{
    "has_default_vendor": true,
    "default_vendor_id": "vendor-uuid-1",
    "monthly_order_count": 8,
    "is_locked": true,
    "orders_remaining": 13
}
```

---

### GET /customer/menu/{vendor_id}

**Purpose**: Get available menu items for a vendor.

**Auth Required**: ❌ No

**Path Parameters**:

| Parameter | Type | Description |
|-----------|------|-------------|
| vendor_id | UUID | Vendor's unique ID |

**Example**:

```typescript
const response = await apiClient.get(`/customer/menu/${vendorId}`);
```

**Response (200)**:

```json
[
    {
        "id": "menu-item-uuid-1",
        "vendor_id": "vendor-uuid-1",
        "item_name": "Dal Tadka",
        "description": "Yellow lentils tempered with spices",
        "price": 60.00,
        "is_available": true,
        "created_at": "2024-01-10T00:00:00+05:30"
    },
    {
        "id": "menu-item-uuid-2",
        "vendor_id": "vendor-uuid-1",
        "item_name": "Aloo Sabzi",
        "description": "Potato curry with spices",
        "price": 50.00,
        "is_available": true,
        "created_at": "2024-01-10T00:00:00+05:30"
    }
]
```

---

### POST /customer/order

**Purpose**: Place a new order.

**Auth Required**: ✅ Yes

**Business Rules**:

- Must be before cutoff time for meal type
- Vendor must be available for the meal type
- All items must be from the same vendor
- Menu items must be available

**Request**:

```typescript
interface OrderCreate {
    vendor_id: string;              // UUID
    meal_type: 'lunch' | 'dinner';
    items: {
        menu_item_id: string;       // UUID
        quantity: number;           // Positive integer
    }[];
    delivery_address?: string;      // Optional, uses profile address if not provided
}
```

**Example**:

```typescript
const response = await apiClient.post('/customer/order', {
    vendor_id: 'vendor-uuid-1',
    meal_type: 'lunch',
    items: [
        { menu_item_id: 'menu-item-uuid-1', quantity: 1 },
        { menu_item_id: 'menu-item-uuid-2', quantity: 2 }
    ]
});
```

**Response (200)**:

```json
{
    "id": "order-uuid-1",
    "vendor_id": "vendor-uuid-1",
    "vendor_name": "Mom's Kitchen",
    "status": "pending",
    "total_amount": 160.00,
    "order_date": "2024-01-15T08:45:00+05:30",
    "meal_type": "lunch",
    "items": [
        {
            "id": "order-item-uuid-1",
            "menu_item_id": "menu-item-uuid-1",
            "quantity": 1,
            "price_at_time": 60.00,
            "item_name": "Dal Tadka"
        },
        {
            "id": "order-item-uuid-2",
            "menu_item_id": "menu-item-uuid-2",
            "quantity": 2,
            "price_at_time": 50.00,
            "item_name": "Aloo Sabzi"
        }
    ]
}
```

**Error (400)** - After cutoff:

```json
{
    "error": true,
    "message": "Lunch orders must be placed before 09:30. Current time: 10:15. Please try again tomorrow after midnight.",
    "status_code": 400
}
```

**Error (400)** - Vendor unavailable:

```json
{
    "error": true,
    "message": "Mom's Kitchen is not accepting lunch orders today. Please try again another day or contact the vendor.",
    "status_code": 400
}
```

---

### GET /customer/orders

**Purpose**: Get all orders for the current customer.

**Auth Required**: ✅ Yes

**Example**:

```typescript
const response = await apiClient.get('/customer/orders');
```

**Response (200)**:

```json
[
    {
        "id": "order-uuid-1",
        "vendor_id": "vendor-uuid-1",
        "vendor_name": "Mom's Kitchen",
        "status": "delivered",
        "total_amount": 160.00,
        "order_date": "2024-01-15T08:45:00+05:30",
        "meal_type": "lunch",
        "items": [...]
    },
    {
        "id": "order-uuid-2",
        "vendor_id": "vendor-uuid-1",
        "vendor_name": "Mom's Kitchen",
        "status": "pending",
        "total_amount": 120.00,
        "order_date": "2024-01-16T08:30:00+05:30",
        "meal_type": "dinner",
        "items": [...]
    }
]
```

---

### POST /customer/orders/{order_id}/cancel

**Purpose**: Cancel an order (before cutoff time).

**Auth Required**: ✅ Yes

**Path Parameters**:

| Parameter | Type | Description |
|-----------|------|-------------|
| order_id | UUID | Order's unique ID |

**Business Rules**:

- Only `pending` or `accepted` orders can be cancelled
- Must be before meal type cutoff time
- Order must belong to authenticated customer

**Example**:

```typescript
const response = await apiClient.post(`/customer/orders/${orderId}/cancel`);
```

**Response (200)**:

```json
{
    "id": "order-uuid-1",
    "vendor_id": "vendor-uuid-1",
    "vendor_name": "Mom's Kitchen",
    "status": "cancelled_by_customer",
    "total_amount": 160.00,
    "order_date": "2024-01-15T08:45:00+05:30",
    "meal_type": "lunch",
    "items": [...]
}
```

**Error (400)**:

```json
{
    "error": true,
    "message": "Cannot cancel order after 09:30. Cutoff time has passed.",
    "status_code": 400
}
```

---

### GET /customer/billing

**Purpose**: Get billing summary grouped by vendor.

**Auth Required**: ✅ Yes

**Example**:

```typescript
const response = await apiClient.get('/customer/billing');
```

**Response (200)**:

```json
{
    "total_due": 2500.00,
    "order_count": 15,
    "vendor_groups": [
        {
            "vendor_id": "vendor-uuid-1",
            "vendor_name": "Mom's Kitchen",
            "total_amount": 2500.00,
            "orders": [
                {
                    "id": "order-uuid-1",
                    "status": "delivered",
                    "total_amount": 160.00,
                    "order_date": "2024-01-15T08:45:00+05:30",
                    "meal_type": "lunch",
                    "items": [...]
                }
            ]
        }
    ]
}
```

---

## Vendor Endpoints

### POST /vendor/profile

**Purpose**: Create or update vendor profile.

**Auth Required**: ✅ Yes (Vendor role)

**Request**:

```typescript
interface VendorProfileCreate {
    business_name: string;
    address: string;
    service_areas: string[];      // Array of pincodes
    lunch_cutoff_time?: string;   // Format: "HH:MM" (24-hour)
    dinner_cutoff_time?: string;  // Format: "HH:MM" (24-hour)
}
```

**Example**:

```typescript
const response = await apiClient.post('/vendor/profile', {
    business_name: "Mom's Kitchen",
    address: "123 Main Street, Delhi",
    service_areas: ["110001", "110002", "110003"],
    lunch_cutoff_time: "09:30",
    dinner_cutoff_time: "17:00"
});
```

**Response (200)**:

```json
{
    "id": "vendor-uuid-1",
    "user_id": "user-uuid-1",
    "business_name": "Mom's Kitchen",
    "address": "123 Main Street, Delhi",
    "service_areas": ["110001", "110002", "110003"],
    "is_active": true,
    "lunch_cutoff_time": "09:30",
    "dinner_cutoff_time": "17:00",
    "created_at": "2024-01-10T00:00:00+05:30"
}
```

---

### GET /vendor/orders

**Purpose**: Get orders for the vendor with date filtering.

**Auth Required**: ✅ Yes (Vendor role)

**Query Parameters**:

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| order_date | string | No | Single date (YYYY-MM-DD) |
| start_date | string | No | Range start (YYYY-MM-DD) |
| end_date | string | No | Range end (YYYY-MM-DD) |

**Example**:

```typescript
// Single date
const response = await apiClient.get('/vendor/orders', {
    params: { order_date: '2024-01-15' }
});

// Date range
const response = await apiClient.get('/vendor/orders', {
    params: { 
        start_date: '2024-01-01',
        end_date: '2024-01-31'
    }
});
```

**Response (200)**:

```json
[
    {
        "id": "order-uuid-1",
        "customer_id": "customer-uuid-1",
        "customer_name": "John Doe",
        "customer_phone": "9876543210",
        "customer_address": "456 Customer Lane",
        "status": "pending",
        "total_amount": 160.00,
        "order_date": "2024-01-15T08:45:00+05:30",
        "meal_type": "lunch",
        "items": [
            {
                "id": "order-item-uuid-1",
                "menu_item_id": "menu-item-uuid-1",
                "quantity": 1,
                "price_at_time": 60.00,
                "item_name": "Dal Tadka"
            }
        ]
    }
]
```

---

### PATCH /vendor/orders/{order_id}

**Purpose**: Update order status.

**Auth Required**: ✅ Yes (Vendor role)

**Valid Transitions**:

- `pending` → `accepted`, `cancelled_by_vendor`
- `accepted` → `delivered`, `cancelled_by_vendor`

**Request**:

```typescript
interface OrderStatusUpdate {
    status: 'accepted' | 'delivered' | 'cancelled_by_vendor';
    cancellation_reason?: string;  // Required when cancelling
}
```

**Example - Accept**:

```typescript
const response = await apiClient.patch(`/vendor/orders/${orderId}`, {
    status: 'accepted'
});
```

**Example - Cancel**:

```typescript
const response = await apiClient.patch(`/vendor/orders/${orderId}`, {
    status: 'cancelled_by_vendor',
    cancellation_reason: 'Ingredient shortage'
});
```

---

### POST /vendor/orders/bulk-update

**Purpose**: Bulk update order statuses.

**Auth Required**: ✅ Yes (Vendor role)

**Request**:

```typescript
interface BulkOrderUpdate {
    order_ids: string[];           // Array of UUIDs
    status: 'accepted' | 'delivered';
}
```

**Example**:

```typescript
const response = await apiClient.post('/vendor/orders/bulk-update', {
    order_ids: ['order-uuid-1', 'order-uuid-2', 'order-uuid-3'],
    status: 'accepted'
});
```

**Response (200)**:

```json
{
    "updated_count": 3,
    "failed_count": 0,
    "failed_orders": []
}
```

---

### POST /vendor/availability

**Purpose**: Set vendor availability for a specific date.

**Auth Required**: ✅ Yes (Vendor role)

**Request**:

```typescript
interface VendorAvailabilityUpdate {
    date: string;              // Format: YYYY-MM-DD
    lunch_available: boolean;
    dinner_available: boolean;
}
```

**Example**:

```typescript
const response = await apiClient.post('/vendor/availability', {
    date: '2024-01-20',
    lunch_available: false,
    dinner_available: true
});
```

**Response (200)**:

```json
{
    "message": "Availability updated successfully",
    "affected_orders": 3,
    "notifications_sent": 3
}
```

---

## Notification Endpoints

### GET /notifications/

**Purpose**: Get user's notifications.

**Auth Required**: ✅ Yes

**Query Parameters**:

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| limit | integer | 50 | Max notifications to return |
| unread_only | boolean | false | Filter to unread only |

**Example**:

```typescript
const response = await apiClient.get('/notifications/', {
    params: { limit: 20, unread_only: true }
});
```

**Response (200)**:

```json
[
    {
        "id": "notif-uuid-1",
        "type": "order_accepted",
        "title": "Order Accepted",
        "message": "Your lunch order has been accepted by Mom's Kitchen",
        "data": {
            "order_id": "order-uuid-1",
            "vendor_name": "Mom's Kitchen"
        },
        "is_read": false,
        "is_critical": false,
        "created_at": "2024-01-15T09:00:00+05:30",
        "read_at": null
    }
]
```

---

### GET /notifications/unread-count

**Purpose**: Get unread notification count (lightweight polling endpoint).

**Auth Required**: ✅ Yes

**Example**:

```typescript
const response = await apiClient.get('/notifications/unread-count');
```

**Response (200)**:

```json
{
    "count": 5
}
```

---

### PUT /notifications/{notification_id}/read

**Purpose**: Mark a notification as read (and delete it).

**Auth Required**: ✅ Yes

**Example**:

```typescript
await apiClient.put(`/notifications/${notificationId}/read`);
```

**Response (200)**: Empty body, status 200.

---

### PUT /notifications/mark-all-read

**Purpose**: Mark all notifications as read (delete all).

**Auth Required**: ✅ Yes

**Example**:

```typescript
await apiClient.put('/notifications/mark-all-read');
```

**Response (200)**: Empty body, status 200.

---

## Push Subscription Endpoints

### GET /push/vapid-public-key

**Purpose**: Get VAPID public key for Web Push subscription.

**Auth Required**: ❌ No

**Example**:

```typescript
const response = await apiClient.get('/push/vapid-public-key');
```

**Response (200)**:

```json
{
    "public_key": "BNxRLk...base64url-encoded-key"
}
```

---

### POST /push/subscribe

**Purpose**: Register a push notification subscription.

**Auth Required**: ✅ Yes

**Request**:

```typescript
interface PushSubscription {
    endpoint: string;           // Push service URL or "expo:token"
    keys: {
        p256dh: string;         // Required for Web Push
        auth: string;           // Required for Web Push
    };
    fcm_token?: string;         // Firebase token for Android
    device_type?: 'web' | 'android' | 'ios';
}
```

**Example - Expo Push**:

```typescript
const response = await apiClient.post('/push/subscribe', {
    endpoint: `expo:${expoPushToken}`,
    keys: { p256dh: '', auth: '' },  // Empty for Expo
    device_type: 'ios'
});
```

**Response (200)**:

```json
{
    "message": "Subscription registered successfully"
}
```

---

## Error Handling

### Standard Error Response

```typescript
interface ErrorResponse {
    error: true;
    message: string;
    status_code: number;
    request_id: string;        // For debugging
    errors?: ValidationError[];  // For 422 errors
}

interface ValidationError {
    field: string;
    message: string;
    type: string;
}
```

### Common Status Codes

| Code | Meaning | Common Causes |
|------|---------|---------------|
| 200 | Success | Operation completed |
| 400 | Bad Request | Validation failed, business rule violated |
| 401 | Unauthorized | Missing/invalid token |
| 403 | Forbidden | Wrong role, not authorized for resource |
| 404 | Not Found | Resource doesn't exist |
| 422 | Validation Error | Request body validation failed |
| 500 | Server Error | Unexpected backend error |

### Recommended Error Handling (Mobile)

```typescript
try {
    const response = await apiClient.post('/customer/order', orderData);
    return response.data;
} catch (error) {
    if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const message = error.response?.data?.message || 'Something went wrong';
        
        switch (status) {
            case 400:
                // Show user-friendly message
                Alert.alert('Order Failed', message);
                break;
            case 401:
                // Trigger re-authentication
                await signOut();
                break;
            case 404:
                Alert.alert('Not Found', message);
                break;
            default:
                Alert.alert('Error', 'Please try again later');
        }
    }
    throw error;
}
```

---

## Type Definitions Reference

See `/frontend/lib/types.ts` for complete TypeScript type definitions. Key types to reuse in mobile:

```typescript
// Core types for mobile
export type OrderStatus = 
    | 'pending' 
    | 'accepted' 
    | 'delivered' 
    | 'cancelled_by_customer' 
    | 'cancelled_by_vendor';

export type MealType = 'lunch' | 'dinner';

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
```

---

*Last Updated: January 10, 2026*
