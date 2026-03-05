# TheLSC Mobile API Reference

## Complete Backend API Specification for Mobile Development

> **Source of Truth**: Derived from direct analysis of backend source code as of February 2026.
>
> **Module Locations**:
>
> - `backend/src/modules/users/router.py` — User sync
> - `backend/src/modules/auth/router.py` — Legacy auth (deprecated for mobile)
> - `backend/src/modules/customer/api/vendors.py` — Customer vendor discovery
> - `backend/src/modules/customer/api/orders.py` — Customer orders/menu
> - `backend/src/modules/vendor/api/orders.py` — Vendor orders
> - `backend/src/modules/vendor/api/profile.py` — Vendor profile/menu
> - `backend/src/modules/vendor/api/analytics.py` — Vendor analytics
> - `backend/src/modules/vendor/api/availability.py` — Vendor availability
> - `backend/src/modules/vendor/api/customers.py` — Vendor customer directory
> - `backend/src/modules/vendor/api/billing.py` — Vendor billing
> - `backend/src/modules/customer/api/billing.py` — Customer billing
> - `backend/src/modules/notifications/api/notification_router.py` — Notifications
> - `backend/src/modules/notifications/api/push_router.py` — Push subscriptions

---

## Base Configuration

### API Base URL

```
Production: https://thelsc-backend-api.azurewebsites.net/api/v1
Development: http://127.0.0.1:8000/api/v1
```

**CRITICAL**: Mobile MUST use the `/api/v1` prefix. All routes are mounted under both root and `/api/v1` in `server.py`, but mobile should exclusively use the versioned path.

### Authentication

All authenticated endpoints require the `Authorization` header:

```
Authorization: Bearer <clerk_jwt_token>
```

Token is an RS256 JWT issued by Clerk, validated by the backend via JWKS endpoint (`CLERK_JWKS_URL`). The `sub` claim contains the Clerk user ID, which the backend maps to its `users.clerk_id` column.

### Response Headers

Every response includes (from `TimingMiddleware`):

| Header | Description |
|--------|-------------|
| `X-Request-ID` | 8-char UUID for request tracing |
| `X-Response-Time` | Response duration in ms |

### Standard Error Response

```json
{
  "error": true,
  "message": "Human-readable error message",
  "status_code": 400,
  "request_id": "a1b2c3d4"
}
```

### Validation Error Response (422)

```json
{
  "error": true,
  "message": "Validation failed",
  "errors": [
    {
      "field": "body.email",
      "message": "field required",
      "type": "missing"
    }
  ],
  "request_id": "a1b2c3d4"
}
```

---

## 1. User Sync & Profile

### POST `/api/v1/users/sync`

**Purpose**: Sync Clerk-authenticated user to backend database. Must be called after every Clerk login/signup.

**Auth**: Required (Clerk JWT in `Authorization` header)

**Request Body** (`UserSyncRequest`):

```json
{
  "email": "user@example.com",
  "name": "John Doe",
  "role": "customer",
  "phone": "+919876543210"
}
```

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `email` | string | Yes | Email address |
| `name` | string | Yes | Display name |
| `role` | `"customer"` or `"vendor"` | Yes | User role (Literal) |
| `phone` | string | No | Phone number |

**Response** (`UserSyncResponse`) — `200 OK`:

```json
{
  "id": "uuid-string",
  "clerk_id": "user_xxx",
  "email": "user@example.com",
  "name": "John Doe",
  "phone": "+919876543210",
  "role": "customer",
  "is_new_user": true
}
```

**Side Effects**:

- For new `customer`: Creates `CustomerProfile` record with `current_address = "Address not set"`
- For new `vendor`: Creates `Vendor` record with `business_name = name`, `is_active = false`
- Logs audit event via `audit_user_sync()`

### GET `/api/v1/users/me`

**Auth**: Required

**Response** (`ClerkUserResponse`) — `200 OK`:

```json
{
  "id": "uuid-string",
  "clerk_id": "user_xxx",
  "email": "user@example.com",
  "name": "John Doe",
  "phone": "+919876543210",
  "role": "customer"
}
```

### GET `/api/v1/users/check-exists?email=<email>`

**Auth**: None (public)

**Response** — `200 OK`:

```json
{
  "exists": true,
  "has_password": false,
  "has_clerk_id": true
}
```

---

## 2. Customer Endpoints

### 2.1 Vendor Discovery

#### GET `/api/v1/customer/vendors`

**Auth**: None (public, but cached 5 min)

**Query Params**:

| Param | Type | Required | Notes |
|-------|------|----------|-------|
| `area` | string | No | Filter by service area |

**Response** — `200 OK` (Array of `VendorDiscoveryWithAvailability`):

```json
[
  {
    "id": "vendor-uuid",
    "business_name": "Asha's Kitchen",
    "address": "123 Street",
    "service_areas": ["411001", "411002"],
    "is_active": true,
    "lunch_cutoff_time": "10:30",
    "dinner_cutoff_time": "17:00",
    "availability": {
      "today": { "lunch": true, "dinner": false },
      "tomorrow": { "lunch": true, "dinner": true }
    }
  }
]
```

**Note**: `availability` shows today's and tomorrow's meal availability. No record = available (default). Only explicitly marked unavailable dates have records.

#### POST `/api/v1/customer/set-default`

**Auth**: Required (customer)

**Request**: `{ "vendor_id": "uuid-string" }`

**Response** — `200 OK`: Updated `CustomerProfile`

**Constraint**: Will be rejected if vendor lock is active (see vendor lock status).

#### GET `/api/v1/customer/default-vendor`

**Auth**: Required (customer)

**Response** — `200 OK`: `Vendor` object or `404` if no default set.

#### GET `/api/v1/customer/vendor-lock-status`

**Auth**: Required (customer)

**Response** — `200 OK`:

```json
{
  "has_default_vendor": true,
  "default_vendor_id": "uuid",
  "monthly_order_count": 15,
  "is_locked": false,
  "orders_remaining": 6
}
```

**Business Rule**: Customer becomes "locked" to their default vendor after placing 21 non-cancelled orders with them in the current calendar month.

### 2.2 Menu

#### GET `/api/v1/customer/menu/{vendor_id}`

**Auth**: None (public)

**Response** — `200 OK` (Array of `MenuItemResponse`):

```json
[
  {
    "id": "item-uuid",
    "vendor_id": "vendor-uuid",
    "item_name": "Paneer Tikka",
    "price": 150.00,
    "description": "Spicy cottage cheese",
    "is_available": true
  }
]
```

**Note**: Only returns items where `is_available = true`.

### 2.3 Orders

#### POST `/api/v1/customer/order`

**Auth**: Required (customer)

**Request** (`OrderCreate`):

```json
{
  "vendor_id": "vendor-uuid",
  "meal_type": "lunch",
  "items": [
    { "menu_item_id": "item-uuid", "quantity": 2 }
  ],
  "delivery_address": "Room 204, Block A"
}
```

**Response** — `200 OK`: Complete `Order` object with items

**Validation Rules** (enforced by backend):

- Vendor `is_active` must be `true`
- Current time must be before `lunch_cutoff_time` or `dinner_cutoff_time`
- All `menu_item_id`s must belong to the specified vendor
- All items must be `is_available = true`
- If vendor lock active, `vendor_id` must match default vendor
- Vendor availability for the meal on today's date must be `true`

**Side Effects**:

- Creates `Order` + `OrderItem` records
- Snapshots `price_at_time` from current menu prices
- Notifies vendor via `NotificationService.notify_new_order()` (push + in-app)

**Possible Errors**:

- `400`: Cutoff time passed, vendor inactive, item unavailable
- `404`: Vendor or menu item not found

#### GET `/api/v1/customer/orders`

**Auth**: Required (customer)

**Response** — `200 OK` (Array of `CustomerOrderResponseEnhanced`):

```json
[
  {
    "id": "order-uuid",
    "vendor_id": "vendor-uuid",
    "vendor_name": "Asha's Kitchen",
    "status": "delivered",
    "total_amount": 300.00,
    "order_date": "2026-02-22T12:30:00",
    "meal_type": "lunch",
    "items": [
      {
        "id": "item-uuid",
        "menu_item_id": "menu-item-uuid",
        "quantity": 2,
        "price_at_time": 150.00,
        "item_name": "Paneer Tikka"
      }
    ],
    "cancellation_reason": null,
    "cancelled_at": null
  }
]
```

**Note**: `order_date` is in IST (naive datetime, no timezone info). Sorted by `order_date DESC`.

#### POST `/api/v1/customer/orders/{order_id}/cancel`

**Auth**: Required (customer, must own the order)

**Validation**:

- Order status must be `pending`
- Current time must be before cutoff for the order's meal type
- Order must belong to the authenticated customer

**Response** — `200 OK`: Updated `Order` with `status = "cancelled_by_customer"`

**Side Effects**: Notifies vendor via `notify_order_cancelled_by_customer()`

### 2.4 Profile

#### POST `/api/v1/customer/profile`

**Auth**: Required (customer)

**Request**: `{ "current_address": "Room 204, Block A, XYZ College" }`

**Response** — `200 OK`: Updated `CustomerProfile`

### 2.5 Billing

#### GET `/api/v1/customer/billing`

**Auth**: Required (customer)

**Response** — `200 OK`:

```json
{
  "total_due": 4500.00,
  "order_count": 30,
  "vendor_groups": [
    {
      "vendor_id": "uuid",
      "vendor_name": "Asha's Kitchen",
      "total_amount": 4500.00,
      "orders": [ /* array of orders */ ]
    }
  ]
}
```

---

## 3. Vendor Endpoints

### 3.1 Profile

#### GET `/api/v1/vendor/profile`

**Auth**: Required (vendor)

**Response** — `200 OK`: `VendorProfileResponse` object

#### POST `/api/v1/vendor/profile`

**Auth**: Required (vendor)

**Request** (`VendorProfileCreate`):

```json
{
  "business_name": "Asha's Kitchen",
  "address": "123 Main St",
  "service_areas": ["411001", "411002"],
  "lunch_cutoff_time": "10:30",
  "dinner_cutoff_time": "17:00"
}
```

**Note**: `service_areas` is an array of pincode strings. `lunch_cutoff_time`/`dinner_cutoff_time` are in `HH:MM` format (IST, 24-hour).

### 3.2 Menu Management

#### GET `/api/v1/vendor/menu`

**Auth**: Required (vendor)

**Response**: Array of all `MenuItemResponse` (including unavailable items)

#### POST `/api/v1/vendor/menu`

**Auth**: Required (vendor)

**Request** (`MenuItemCreate`):

```json
{
  "item_name": "Paneer Tikka",
  "price": 150.00,
  "description": "Spicy cottage cheese",
  "is_available": true
}
```

#### PATCH `/api/v1/vendor/menu/{item_id}`

**Auth**: Required (vendor, must own item)

**Request** (`MenuItemUpdate` — all fields optional):

```json
{
  "item_name": "Paneer Tikka Masala",
  "price": 175.00,
  "is_available": false
}
```

### 3.3 Order Management

#### GET `/api/v1/vendor/orders`

**Auth**: Required (vendor)

**Query Params**:

| Param | Type | Required | Notes |
|-------|------|----------|-------|
| `order_date` | `YYYY-MM-DD` | No | Single date filter |
| `start_date` | `YYYY-MM-DD` | No | Range start |
| `end_date` | `YYYY-MM-DD` | No | Range end |

**Response**: Array of `OrderResponse` with `customer_name` and `customer_address` populated

#### PATCH `/api/v1/vendor/orders/{order_id}`

**Auth**: Required (vendor, must own order)

**Request** (`OrderStatusUpdate`):

```json
{
  "status": "accepted",
  "cancellation_reason": null
}
```

**Valid Transitions** (defined in `vendor/dependencies.py`):

| From | Allowed To |
|------|-----------|
| `pending` | `accepted`, `cancelled_by_vendor` |
| `accepted` | `delivered`, `cancelled_by_vendor` |

**Note**: `cancellation_reason` is **required** when `status = "cancelled_by_vendor"`.

**Side Effects**: Sends push notification to customer for each status change.

#### POST `/api/v1/vendor/orders/bulk-update`

**Auth**: Required (vendor)

**Request**:

```json
{
  "order_ids": ["uuid-1", "uuid-2", "uuid-3"],
  "status": "accepted"
}
```

**Response**:

```json
{
  "updated_count": 2,
  "failed_count": 1,
  "failed_orders": [
    { "order_id": "uuid-3", "reason": "Invalid status transition" }
  ]
}
```

### 3.4 Customer Directory

#### GET `/api/v1/vendor/customers`

**Auth**: Required (vendor)

**Response** (Array of `VendorCustomerResponse`): Returns customers who have this vendor set as their **default vendor**, with billing summaries based on delivered orders only.

```json
[
  {
    "customer_id": "uuid",
    "customer_name": "John Doe",
    "customer_address": "Room 204, Block A",
    "total_billing": 5000.00,
    "order_count": 35
  }
]
```

#### GET `/api/v1/vendor/customers/directory`

**Auth**: Required (vendor)

**Response** (Array of `VendorCustomerDirectoryItem`): Returns ALL customers who have **ever** ordered from this vendor (regardless of default vendor status). Excludes cancelled orders from billing calculations.

```json
[
  {
    "customer_id": "uuid",
    "customer_name": "John Doe",
    "customer_phone": "+919876543210",
    "total_billing": 5000.00,
    "order_count": 35,
    "last_order_date": "2026-02-20T12:30:00",
    "is_subscriber": true
  }
]
```

#### GET `/api/v1/vendor/customers/{customer_id}/orders`

**Auth**: Required (vendor)

**Response**: Array of `OrderResponse` for that specific customer

### 3.5 Analytics

#### GET `/api/v1/vendor/stats`

**Auth**: Required (vendor)

**Query Params**: Optional `start_date`, `end_date` (YYYY-MM-DD)

**Response** (`VendorDashboardStats`):

```json
{
  "kpi": {
    "total_revenue": 45000.00,
    "total_orders": 300,
    "avg_order_value": 150.00,
    "cancellation_rate": 2.5,
    "revenue_growth": 12.5,
    "orders_growth": 8.3
  },
  "revenue_trend": [
    { "name": "2026-02-15", "value": 3000.00 }
  ],
  "order_status_distribution": [
    { "name": "delivered", "value": 280 }
  ],
  "meal_type_distribution": [
    { "name": "lunch", "value": 180 },
    { "name": "dinner", "value": 120 }
  ]
}
```

#### GET `/api/v1/vendor/analytics/customers`

**Auth**: Required (vendor)

**Response** (Array of `CustomerInsight`):

```json
[
  {
    "customer_id": "uuid",
    "name": "John Doe",
    "phone": "+919876543210",
    "total_orders": 35,
    "total_spend": 5250.00,
    "last_order_date": "2026-02-20T12:30:00",
    "days_since_last_order": 2,
    "loyalty_tier": "gold",
    "status": "active"
  }
]
```

#### GET `/api/v1/vendor/analytics/menu`

**Auth**: Required (vendor)

**Response** (Array of `MenuMatrixItem`):

```json
[
  {
    "id": "uuid",
    "name": "Paneer Tikka",
    "price": 150.00,
    "quantity_sold": 250,
    "total_revenue": 37500.00,
    "quadrant": "star"
  }
]
```

### 3.6 Availability

#### GET `/api/v1/vendor/availability`

**Auth**: Required (vendor)

**Query Params**: Optional `start_date`, `end_date`

**Response** (Array of `VendorAvailabilityResponse`):

```json
[
  {
    "id": "uuid",
    "vendor_id": "uuid",
    "date": "2026-02-22",
    "lunch_available": true,
    "dinner_available": false,
    "created_at": "2026-02-21T10:00:00",
    "updated_at": "2026-02-21T10:00:00"
  }
]
```

**IMPORTANT**: No record for a date = both meals available. Records only exist for explicitly modified dates.

#### POST `/api/v1/vendor/availability`

**Auth**: Required (vendor)

**Request** (`VendorAvailabilityCreate`):

```json
{
  "date": "2026-02-23",
  "lunch_available": true,
  "dinner_available": false
}
```

**Response** (`AvailabilityChangeResponse`):

```json
{
  "availability": { /* VendorAvailabilityResponse */ },
  "affected_order_count": 3,
  "affected_order_ids": ["uuid-1", "uuid-2", "uuid-3"],
  "notifications_sent": 3
}
```

**Side Effects**: If marking a meal unavailable, all pending orders for that meal on that date are cancelled with `status = "cancelled_by_vendor"`, `cancellation_reason = "Vendor marked as unavailable"`. Customers are notified.

#### DELETE `/api/v1/vendor/availability/{date}`

**Auth**: Required (vendor)

**Resets** the date back to fully available (deletes the availability record).

### 3.7 Billing

#### GET `/api/v1/vendor/billing`

**Auth**: Required (vendor)

**Response**: `{ "total_revenue": 45000.00, "order_count": 300 }`

---

## 4. Notification Endpoints

### GET `/api/v1/notifications/`

**Auth**: Required

**Query Params**:

| Param | Type | Default |
|-------|------|---------|
| `limit` | int | 50 |
| `unread_only` | bool | false |

**Response** (Array of `NotificationResponse`):

```json
[
  {
    "id": "uuid",
    "type": "order_accepted",
    "title": "Order Accepted",
    "message": "Your lunch order has been accepted by Asha's Kitchen",
    "data": { "order_id": "uuid", "vendor_name": "Asha's Kitchen" },
    "is_read": false,
    "is_critical": false,
    "created_at": "2026-02-22T12:30:00",
    "read_at": null
  }
]
```

### GET `/api/v1/notifications/unread-count`

**Auth**: Required

**Response**: `{ "count": 5 }`

### PUT `/api/v1/notifications/{notification_id}/read`

**Auth**: Required

**⚠️ CRITICAL BEHAVIOR**: Despite the name, this endpoint actually **DELETES** the notification from the database. It does NOT mark it as `is_read = true`. This is an intentional backend design decision — "reading" a notification removes it.

**Response**: `{ "message": "Notification deleted" }`

### PUT `/api/v1/notifications/mark-all-read`

**Auth**: Required

**⚠️ CRITICAL BEHAVIOR**: This endpoint **DELETES ALL** notifications for the user. After calling this, `GET /notifications/` will return an empty array.

**Response**: `{ "message": "All notifications deleted" }`

### GET `/api/v1/notifications/preferences`

**Auth**: Required

**Response**: `NotificationPreferencesResponse`

### PUT `/api/v1/notifications/preferences`

**Auth**: Required

**Request** (`NotificationPreferencesUpdate`):

```json
{
  "push_enabled": true,
  "in_app_enabled": true,
  "preferences": {
    "order_accepted": { "push": true, "in_app": true },
    "system_announcement": { "push": false, "in_app": true }
  }
}
```

**CRITICAL**: Preferences for `CRITICAL_NOTIFICATION_TYPES` are ignored by the backend — these always send:

- `order_cancelled_by_vendor`
- `new_order`
- `vendor_unavailable_lunch`
- `vendor_unavailable_dinner`
- `vendor_unavailable_full_day`

---

## 5. Push Subscription Endpoints

### POST `/api/v1/push/subscribe`

**Auth**: Required

**Request** (`PushSubscriptionCreate`):

```json
{
  "endpoint": "expo:ExponentPushToken[xxxxxx]",
  "keys": { "p256dh": "", "auth": "" },
  "fcm_token": "optional-fcm-token",
  "device_type": "ios"
}
```

**Note for Mobile**: Use `expo:<expo_push_token>` as the `endpoint`. Keys `p256dh`/`auth` can be empty strings for Expo push (they are for Web Push VAPID).

**Behavior**: Upserts — if `(user_id, endpoint)` already exists, updates keys and `last_used_at`.

### GET `/api/v1/push/subscriptions`

**Auth**: Required

**Response** (Array of `PushSubscriptionResponse`):

```json
[
  {
    "id": "uuid",
    "endpoint": "expo:ExponentPushToken[xxx]",
    "created_at": "2026-02-01T10:00:00",
    "last_used_at": "2026-02-22T12:00:00"
  }
]
```

### DELETE `/api/v1/push/unsubscribe`

**Auth**: Required — Removes ALL push subscriptions for the user.

### DELETE `/api/v1/push/unsubscribe/{endpoint}`

**Auth**: Required — Removes a specific subscription by endpoint.

### PATCH `/api/v1/push/update-fcm-token`

**Auth**: Required

**Request**: `{ "endpoint": "...", "fcm_token": "new-fcm-token" }`

### GET `/api/v1/push/vapid-public-key`

**Auth**: None (public)

**Response**: `{ "public_key": "BLxxx..." }`

**Note**: This is for Web Push only. Mobile apps using Expo push don't need the VAPID key.

---

## 6. Health & Debug

### GET `/health`

**Auth**: None — **Note**: This endpoint is at the root, NOT under `/api/v1`.

**Response**: `{ "status": "healthy", "timestamp": "2026-02-22T15:30:00.000000" }`

### GET `/`

**Auth**: None — Root endpoint.

**Response**: `{ "message": "Welcome to Tiffin Management System API", "version": "1.0.0", "docs": "/docs" }`

## 6.1 Realtime Endpoints (SSE — Web Only)

> **IMPORTANT**: These SSE endpoints exist but are **NOT recommended for mobile**. Mobile should use push notifications + polling instead. Documented here for completeness.

### GET `/api/v1/realtime/stream?token=<jwt>`

**Auth**: Via query param `token` (JWT)

**Response**: SSE stream of notification events. Not suitable for mobile backgrounds.

### GET `/api/v1/realtime/status`

**Auth**: Required

**Response**: Current SSE connection status and active connection count.

### POST `/api/v1/realtime/test-notification`

**Auth**: Required — Sends a test notification to the authenticated user.

## 6.2 Vendor Notification Stats

### GET `/api/v1/vendor/availability/notification-stats`

**Auth**: Required (vendor)

**Response**: Notification delivery statistics for the vendor's customers.

---

## 7. Notification Types Reference

| Type | Recipient | Critical | Triggered By |
|------|-----------|----------|-------------|
| `new_order` | Vendor | ✅ | Customer places order |
| `order_accepted` | Customer | ❌ | Vendor accepts order |
| `order_delivered` | Customer | ❌ | Vendor marks delivered |
| `order_cancelled_by_vendor` | Customer | ✅ | Vendor cancels order |
| `order_cancelled_by_customer` | Vendor | ❌ | Customer cancels order |
| `vendor_unavailable_lunch` | Customer | ✅ | Vendor marks lunch unavailable |
| `vendor_unavailable_dinner` | Customer | ✅ | Vendor marks dinner unavailable |
| `vendor_unavailable_full_day` | Customer | ✅ | Vendor marks full day unavailable |
| `system_announcement` | Both | ❌ | Admin/system announcement |
| `welcome` | Both | ❌ | New user registration |
| `order_update` | Both | ❌ | Generic order status change |
| `system` | Both | ❌ | System-level notification |

---

## 8. Error Codes Reference

| Code | Meaning | Common Causes |
|------|---------|--------------|
| `400` | Bad Request | Cutoff passed, vendor inactive, invalid data |
| `401` | Unauthorized | Token expired, missing, or invalid |
| `403` | Forbidden | Wrong role (customer accessing vendor endpoint) |
| `404` | Not Found | Resource doesn't exist or doesn't belong to user |
| `409` | Conflict | Duplicate resource |
| `422` | Validation Error | Missing/invalid fields (see `errors` array) |
| `429` | Too Many Requests | Rate limit: anonymous=30/min, auth=100/min |
| `500` | Server Error | Internal error (check `request_id` for debugging) |
| `503` | Service Unavailable | Auth service down, DB connection failure |

---

## 9. Rate Limiting

| Tier | Limit | Window |
|------|-------|--------|
| Anonymous | 30 requests | 1 minute |
| Authenticated | 100 requests | 1 minute |
| Premium | 500 requests | 1 minute |

**Headers returned when rate-limited**:

- `429 Too Many Requests`
- Body: `{ "detail": "Rate limit exceeded. Try again in X seconds." }`

**Implementation**: Redis-based sliding window (`backend/src/shared/utils/rate_limiter.py`). Fails open (allows request) if Redis is unavailable.

---

*This API reference is verified against the live backend codebase at `backend/src/` as of February 2026. All endpoints, request/response schemas, and business rules are derived from actual source code analysis.*
