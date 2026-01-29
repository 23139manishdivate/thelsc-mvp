# TheLSC - Product and Architecture Foundation

## Strategic Technical Documentation for Mobile Development

> **Document Purpose**: This document serves as the definitive source of truth for understanding TheLSC's architecture, business logic, and implementation details. It is specifically designed to enable future React Native + Expo mobile application development without requiring access to the original codebase.

> **Generated**: January 10, 2026  
> **Version**: 1.0  
> **Scope**: Complete end-to-end system analysis

---

## Table of Contents

1. [High-Level Product and Intent Narrative](#1-high-level-product-and-intent-narrative)
2. [System Architecture and Mental Model](#2-system-architecture-and-mental-model)
3. [Domain Model and Business Logic Deep Dive](#3-domain-model-and-business-logic-deep-dive)
4. [API, Services, and Integration Surface](#4-api-services-and-integration-surface)
5. [State Management, Persistence, and Performance](#5-state-management-persistence-and-performance)
6. [Configuration, Environment, and Build Assumptions](#6-configuration-environment-and-build-assumptions)
7. [Constraints, Trade-offs, and Known Limitations](#7-constraints-trade-offs-and-known-limitations)
8. [Mobile Application Translation Layer](#8-mobile-application-translation-layer)
9. [UI/UX Design System Baseline and Interpretation](#9-uiux-design-system-baseline-and-interpretation)
10. [Assumptions and Verification Discipline](#10-assumptions-and-verification-discipline)

---

## 1. High-Level Product and Intent Narrative

### 1.1 Core Problem Statement

TheLSC addresses the **tiffin service discovery and ordering problem** in India. The platform connects customers who need regular, homemade meal delivery with local tiffin vendors (home kitchens, small catering operations) who prepare fresh meals daily.

**Pain Points Solved**:

- **For Customers**: Difficulty finding reliable tiffin vendors in their locality, no standardized ordering process, lack of visibility into order status
- **For Vendors**: Limited digital presence, manual order tracking, no analytics to understand customer behavior

### 1.2 Primary User Personas

#### Persona 1: Customer (Meal Subscriber)

- **Profile**: Working professionals, students, families who prefer homemade-style meals
- **Primary Goal**: Order daily lunch/dinner from trusted local vendors with minimal friction
- **Behavior Pattern**: Sets a "default vendor" for recurring orders, orders by meal type (lunch/dinner)
- **Key Needs**: Fast ordering, clear cutoff times, order tracking, billing visibility

#### Persona 2: Vendor (Tiffin Provider)

- **Profile**: Home kitchens, small-scale caterers, dabbawalas operating in specific service areas (pincodes)
- **Primary Goal**: Receive and manage orders, track revenue, maintain customer relationships
- **Behavior Pattern**: Reviews orders before cutoff times, updates order statuses, manages menu and availability
- **Key Needs**: Real-time order notifications, customer directory, analytics dashboard

### 1.3 Core Workflows and Success Paths

#### Customer Flow (Happy Path)

```
1. Sign up/Login via Clerk → 
2. Search vendors by pincode → 
3. Browse vendor menus → 
4. Select items and add to cart → 
5. Choose meal type (lunch/dinner) → 
6. Place order (before cutoff time) → 
7. Receive confirmation → 
8. Track order status → 
9. Receive delivery notification
```

#### Vendor Flow (Happy Path)

```
1. Sign up/Login via Clerk → 
2. Set up Kitchen Profile (business name, address, service areas) → 
3. Create menu items with prices → 
4. Configure cutoff times (lunch/dinner) → 
5. Receive new order notifications → 
6. Accept order → 
7. Mark as delivered → 
8. View analytics/billing
```

### 1.4 Explicit Non-Goals and Out-of-Scope

The current system **does NOT** handle:

- **Payment Processing**: All payments are assumed to be handled offline (cash, UPI, monthly settlement)
- **Delivery Logistics**: No delivery tracking, route optimization, or delivery partner integration
- **Multi-location Vendor Management**: One vendor = one location
- **Subscription Plans**: No recurring order automation; each order is placed manually
- **Rating/Reviews**: No vendor rating system
- **Inventory Management**: No stock tracking for ingredients
- **Chat/Messaging**: No in-app communication between customer and vendor

---

## 2. System Architecture and Mental Model

### 2.1 Conceptual Overview

TheLSC follows a **decoupled frontend-backend architecture**:

```
┌─────────────────────────────────────────────────────────────────────┐
│                           FRONTEND                                   │
│  ┌─────────────────────────────────────────────────────────────┐    │
│  │           Next.js 16 (React 19, App Router)                  │    │
│  │  ┌──────────────────┐ ┌──────────────────┐ ┌──────────────┐ │    │
│  │  │  Customer Pages  │ │   Vendor Pages   │ │  Auth Pages  │ │    │
│  │  └──────────────────┘ └──────────────────┘ └──────────────┘ │    │
│  │                                                               │    │
│  │  ┌──────────────────────────────────────────────────────┐   │    │
│  │  │           Contexts (Auth, Cart, Notification)         │   │    │
│  │  └──────────────────────────────────────────────────────┘   │    │
│  │                                                               │    │
│  │  ┌─────────────────┐ ┌────────────────┐ ┌───────────────┐   │    │
│  │  │ Clerk Provider  │ │  API Client    │ │ SSE/Realtime  │   │    │
│  │  └─────────────────┘ └────────────────┘ └───────────────┘   │    │
│  └─────────────────────────────────────────────────────────────┘    │
│                           │                                          │
│                           ▼ HTTPS/JWT                               │
└─────────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────────┐
│                           BACKEND                                    │
│  ┌─────────────────────────────────────────────────────────────┐    │
│  │              FastAPI (Python 3.11, Async)                    │    │
│  │  ┌──────────────────────────────────────────────────────┐   │    │
│  │  │                  API Routers                          │   │    │
│  │  │  /auth  /vendor  /customer  /notifications  /push     │   │    │
│  │  └──────────────────────────────────────────────────────┘   │    │
│  │                                                               │    │
│  │  ┌─────────────────────────────────────────────────────┐    │    │
│  │  │            Services Layer                            │    │    │
│  │  │  NotificationService, FCMService, RedisPubSub        │    │    │
│  │  └─────────────────────────────────────────────────────┘    │    │
│  │                                                               │    │
│  │  ┌─────────────────────────────────────────────────────┐    │    │
│  │  │            SQLAlchemy ORM (Async)                    │    │    │
│  │  └─────────────────────────────────────────────────────┘    │    │
│  └─────────────────────────────────────────────────────────────┘    │
│                           │                                          │
│                           ▼                                          │
│  ┌─────────────────────────────────────────────────────────────┐    │
│  │                  PostgreSQL (Production)                     │    │
│  │                  SQLite (Development)                        │    │
│  └─────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    EXTERNAL SERVICES                                 │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌────────────┐ │
│  │    Clerk     │ │   Resend     │ │  Firebase    │ │  Supabase  │ │
│  │ (Auth/SSO)   │ │  (Email)     │ │   (FCM)      │ │ (Database) │ │
│  └──────────────┘ └──────────────┘ └──────────────┘ └────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.2 Major Components and Responsibilities

| Component | Responsibility | Technology |
|-----------|---------------|------------|
| **Frontend Web App** | User interface for customers and vendors | Next.js 16, React 19, TypeScript |
| **Backend API** | Business logic, data persistence, notifications | FastAPI, SQLAlchemy, Python |
| **Authentication** | User identity, JWT tokens, session management | Clerk (RS256 JWTs) |
| **Database** | Data persistence | PostgreSQL (prod), SQLite (dev) |
| **Real-time Notifications** | SSE-based push updates | Custom SSE implementation |
| **Push Notifications** | Mobile/browser push | Web Push (VAPID), Firebase FCM |
| **Email** | Password reset, notifications | Resend |

### 2.3 Control Flow and Data Flow

#### Authentication Flow

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   User       │────▶│    Clerk     │────▶│   Frontend   │────▶│   Backend    │
│   Action     │     │   (OAuth)    │     │  AuthContext │     │  /users/sync │
└──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘
                                                │                      │
                                                ▼                      ▼
                                          Store in           Create/Update
                                          Context            User in DB
```

#### Order Placement Flow

```
┌─────────────┐     ┌─────────────┐     ┌─────────────────┐     ┌─────────────┐
│  Customer   │────▶│ POST /order │────▶│ Validate:       │────▶│ Create Order│
│  Submit     │     │             │     │ - Cutoff time   │     │ + Items     │
└─────────────┘     └─────────────┘     │ - Availability  │     └─────────────┘
                                        │ - Menu items    │           │
                                        └─────────────────┘           ▼
                                                              ┌─────────────────┐
                                                              │NotificationService│
                                                              │- notify_new_order │
                                                              │- Web Push         │
                                                              │- SSE broadcast    │
                                                              └─────────────────┘
```

### 2.4 Synchronous vs Asynchronous Operations

| Operation Type | Examples | Implementation |
|---------------|----------|----------------|
| **Synchronous (await)** | Database queries, order validation, CRUD operations | All API endpoints use async/await |
| **Asynchronous (background)** | Push notifications (fire-and-forget), email sending | `loop.run_in_executor()` for pywebpush |
| **Real-time Streaming** | SSE notifications | FastAPI StreamingResponse |
| **Polling (fallback)** | Notification badge update | Frontend polls every 5-15 seconds |

---

## 3. Domain Model and Business Logic Deep Dive

### 3.1 Core Domain Entities

#### Entity Relationship Diagram (Text-Based)

```
┌──────────────────┐     ┌──────────────────┐
│       User       │     │      Vendor      │
├──────────────────┤     ├──────────────────┤
│ id (UUID)        │────▶│ id (UUID)        │
│ clerk_id         │     │ user_id (FK)     │
│ email (unique)   │     │ business_name    │
│ phone            │     │ address          │
│ role (enum)      │     │ service_areas [] │
│ name             │     │ is_active        │
└──────────────────┘     │ lunch_cutoff_time│
        │                │ dinner_cutoff_time│
        │                └──────────────────┘
        ▼                        │
┌──────────────────┐             │
│ CustomerProfile  │             │
├──────────────────┤             │
│ id (UUID)        │             ▼
│ user_id (FK)     │     ┌──────────────────┐
│ current_address  │     │    MenuItem      │
│ default_vendor_id│────▶├──────────────────┤
└──────────────────┘     │ id (UUID)        │
                         │ vendor_id (FK)   │
                         │ item_name        │
                         │ price (Decimal)  │
                         │ description      │
                         │ is_available     │
                         └──────────────────┘
                                 │
                                 ▼
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│      Order       │────▶│    OrderItem     │────▶│    MenuItem      │
├──────────────────┤     ├──────────────────┤     └──────────────────┘
│ id (UUID)        │     │ id (UUID)        │
│ customer_id (FK) │     │ order_id (FK)    │
│ vendor_id (FK)   │     │ menu_item_id(FK) │
│ status (enum)    │     │ quantity         │
│ total_amount     │     │ price_at_time    │
│ order_date       │     └──────────────────┘
│ meal_type (enum) │
│ customer_address │
│ cancellation_*   │
└──────────────────┘
```

### 3.2 Entity Lifecycle and State Machines

#### Order Status State Machine

```
                    ┌─────────────────────────────────┐
                    │                                 │
                    ▼                                 │
              ┌──────────┐                            │
              │ pending  │──────────────────────────┐ │
              └──────────┘                          │ │
                   │                                │ │
         ┌─────────┴─────────┐                      │ │
         ▼                   ▼                      │ │
   ┌──────────┐    ┌────────────────────┐          │ │
   │ accepted │    │cancelled_by_vendor │          │ │
   └──────────┘    └────────────────────┘          │ │
         │                                          │ │
         ▼                                          │ │
   ┌────────────────────┐                          │ │
   │cancelled_by_vendor │                          │ │
   └────────────────────┘                          ▼ │
         │                            ┌─────────────────────────┐
         ▼                            │ cancelled_by_customer   │
   ┌───────────┐                      └─────────────────────────┘
   │ delivered │
   └───────────┘

Valid Transitions:
- pending → accepted, cancelled_by_vendor, cancelled_by_customer
- accepted → delivered, cancelled_by_vendor
- delivered → (terminal)
- cancelled_* → (terminal)
```

### 3.3 Critical Business Rules

#### 3.3.1 Cutoff Time Enforcement

```python
# Rule: Orders can only be placed BEFORE the vendor's cutoff time for the meal type
# Implementation: backend/app/routers/customer.py, lines 398-411

if order_data.meal_type == 'lunch':
    if current_time_only >= cutoff_time:
        raise HTTPException(
            status_code=400,
            detail=f"Lunch orders must be placed before {cutoff_time_str}"
        )
```

**Business Logic**:

- Lunch orders: Can be placed from midnight (00:00) until `lunch_cutoff_time`
- Dinner orders: Can be placed until `dinner_cutoff_time`
- No cutoff set → Order placement BLOCKED (vendor must configure)

#### 3.3.2 Vendor Lock Mechanism (21-Order Rule)

```python
# Rule: Customers cannot change default vendor until 21 orders in current month
# Implementation: backend/app/routers/customer.py, lines 223-238

REQUIRED_ORDERS = 21
if monthly_count < REQUIRED_ORDERS:
    orders_remaining = REQUIRED_ORDERS - monthly_count
    raise HTTPException(
        status_code=400,
        detail=f"You need {orders_remaining} more orders with your current vendor..."
    )
```

**Business Logic**:

- First vendor selection: Always allowed
- Subsequent vendor change: Requires 21 non-cancelled orders in current calendar month
- Order count resets on 1st of each month
- UI shows progress bar: `monthly_order_count / 21`

#### 3.3.3 Vendor Availability System

```python
# Rule: Vendors can mark themselves unavailable for specific dates/meal types
# Implementation: VendorAvailability table, checked during order placement

if availability:
    if order_data.meal_type == 'lunch' and not availability.lunch_available:
        raise HTTPException(status_code=400, detail="Vendor not accepting lunch orders today")
```

**Business Logic**:

- No record for a date = vendor is AVAILABLE (default true)
- Records created only when vendor explicitly marks unavailable
- Affects: Order placement, customer discovery feed display

#### 3.3.4 Critical Notification Types

```python
# Rule: Certain notifications CANNOT be opted out and always send push
CRITICAL_NOTIFICATION_TYPES = {
    'order_cancelled_by_vendor',  # Customer MUST know if order cancelled
    'new_order',                   # Vendor MUST know about new orders
    'vendor_unavailable_lunch',    # Customer MUST know if upcoming order affected
    'vendor_unavailable_dinner',
    'vendor_unavailable_full_day',
}
```

### 3.4 Edge Cases and Failure Modes

| Scenario | System Behavior | User Experience |
|----------|----------------|-----------------|
| Order placed 1 minute before cutoff | ✅ Allowed | Success |
| Order placed at exact cutoff time | ❌ Rejected | Error: "Orders must be placed before XX:XX" |
| Vendor marks unavailable after order placed | Order NOT auto-cancelled | Customer receives notification |
| Menu item price changes after added to cart | Backend uses `price_at_time` from MenuItem at order creation | Price may differ from cart display |
| Customer profile doesn't exist | Auto-created on first authenticated request | Transparent to user |
| SSE connection dropped | Frontend falls back to 5-second polling | Slight delay in notifications |

---

## 4. API, Services, and Integration Surface

### 4.1 REST API Endpoint Reference

#### Authentication Endpoints (`/auth`)

| Method | Endpoint | Request | Response | Notes |
|--------|----------|---------|----------|-------|
| POST | `/auth/register` | `{email, phone, password, role, name}` | `{access_token, user, role}` | Legacy endpoint |
| POST | `/auth/login` | `{email, password, role?}` | `{access_token, user, role}` | Legacy endpoint |
| POST | `/auth/forgot-password` | `{email}` | `{message, reset_link?}` | Resend email |
| POST | `/auth/reset-password` | `{token, new_password}` | `{message}` | Token expires |

#### User Sync Endpoints (`/users`) - Clerk Integration

| Method | Endpoint | Request | Response | Notes |
|--------|----------|---------|----------|-------|
| POST | `/users/sync` | `{email, name, role, phone?}` | `{id, clerk_id, is_new_user}` | Called after Clerk auth |
| GET | `/users/me` | - | `{id, clerk_id, email, role}` | Current user profile |
| GET | `/users/check-email/{email}` | - | `{exists, has_clerk_id}` | Pre-registration check |

#### Customer Endpoints (`/customer`)

| Method | Endpoint | Request | Response | Auth | Notes |
|--------|----------|---------|----------|------|-------|
| POST | `/customer/profile` | `{current_address}` | `{message}` | ✅ | Update address |
| GET | `/customer/vendors` | `?area=PINCODE` | `[VendorWithAvailability]` | ❌ | Discovery feed |
| POST | `/customer/set-default` | `{vendor_id}` | `{message}` | ✅ | 21-order rule enforced |
| GET | `/customer/default-vendor` | - | `Vendor | null` | ✅ | Current default |
| GET | `/customer/vendor-lock-status` | - | `{is_locked, orders_remaining}` | ✅ | Progress indicator |
| GET | `/customer/menu/{vendor_id}` | - | `[MenuItem]` | ❌ | Available items only |
| POST | `/customer/order` | `{vendor_id, meal_type, items[]}` | `CustomerOrderResponse` | ✅ | Cutoff enforced |
| GET | `/customer/orders` | - | `[CustomerOrderResponse]` | ✅ | All orders |
| POST | `/customer/orders/{id}/cancel` | - | `CustomerOrderResponse` | ✅ | Before cutoff only |
| GET | `/customer/billing` | - | `{total_due, vendor_groups[]}` | ✅ | Delivered orders only |

#### Vendor Endpoints (`/vendor`)

| Method | Endpoint | Request | Response | Auth | Notes |
|--------|----------|---------|----------|------|-------|
| POST | `/vendor/profile` | `{business_name, address, service_areas[], cutoffs}` | `Vendor` | ✅ | Create/Update |
| GET | `/vendor/profile` | - | `Vendor` | ✅ | Current profile |
| POST | `/vendor/menu` | `{item_name, price, description?, is_available}` | `MenuItem` | ✅ | Add item |
| GET | `/vendor/menu` | - | `[MenuItem]` | ✅ | All items |
| PATCH | `/vendor/menu/{id}` | `{partial fields}` | `MenuItem` | ✅ | Update item |
| GET | `/vendor/orders` | `?order_date=&start_date=&end_date=` | `[Order]` | ✅ | Filter by date |
| PATCH | `/vendor/orders/{id}` | `{status, cancellation_reason?}` | `Order` | ✅ | Status update |
| POST | `/vendor/orders/bulk-update` | `{order_ids[], status}` | `{updated_count}` | ✅ | Bulk accept/deliver |
| GET | `/vendor/stats` | `?start_date=&end_date=` | `VendorDashboardStats` | ✅ | Analytics |
| GET | `/vendor/customers/directory` | - | `[CustomerDirectoryItem]` | ✅ | All customers ever |
| GET | `/vendor/availability` | `?start_date=&end_date=` | `[VendorAvailability]` | ✅ | Date range |
| POST | `/vendor/availability` | `{date, lunch_available, dinner_available}` | `AvailabilityChangeResponse` | ✅ | Notifies affected |

#### Notification Endpoints (`/notifications`)

| Method | Endpoint | Request | Response | Notes |
|--------|----------|---------|----------|-------|
| GET | `/notifications/` | `?limit=50&unread_only=false` | `[Notification]` | Paginated |
| GET | `/notifications/unread-count` | - | `{count}` | Lightweight polling |
| PUT | `/notifications/{id}/read` | - | - | Marks and deletes |
| PUT | `/notifications/mark-all-read` | - | - | Clears all |
| GET | `/notifications/preferences` | - | `NotificationPreferences` | Per-type settings |
| PUT | `/notifications/preferences` | `{push_enabled, in_app_enabled, preferences{}}` | `NotificationPreferences` | Update |

#### Push Subscription Endpoints (`/push`)

| Method | Endpoint | Request | Response | Notes |
|--------|----------|---------|----------|-------|
| GET | `/push/vapid-public-key` | - | `{public_key}` | For browser subscription |
| POST | `/push/subscribe` | `{endpoint, keys{p256dh, auth}, fcm_token?}` | - | Register device |
| DELETE | `/push/unsubscribe` | - | - | All devices |
| DELETE | `/push/unsubscribe/{endpoint}` | - | - | Specific device |

#### Real-time Endpoints (`/realtime`)

| Method | Endpoint | Request | Response | Notes |
|--------|----------|---------|----------|-------|
| GET | `/realtime/events` | `?token=JWT` | SSE Stream | Long-lived connection |

### 4.2 Request/Response Shapes

#### OrderCreate (Customer Order Placement)

```typescript
interface OrderCreate {
    vendor_id: string;          // UUID
    meal_type: 'lunch' | 'dinner';
    items: {
        menu_item_id: string;   // UUID
        quantity: number;
    }[];
    delivery_address?: string;  // Optional, uses profile address if not provided
}
```

#### CustomerOrderResponse

```typescript
interface CustomerOrderResponse {
    id: string;
    vendor_id: string;
    vendor_name: string | null;
    status: 'pending' | 'accepted' | 'delivered' | 'cancelled_by_customer' | 'cancelled_by_vendor';
    total_amount: number;       // Decimal
    order_date: string;         // ISO datetime
    meal_type: 'lunch' | 'dinner';
    items: {
        id: string;
        menu_item_id: string;
        quantity: number;
        price_at_time: number;
        item_name: string | null;
    }[];
}
```

### 4.3 Authentication and Authorization

#### JWT Token Structure (Clerk RS256)

```
Header: { "alg": "RS256", "kid": "...", "typ": "JWT" }
Payload: {
    "sub": "user_2abc...",     // Clerk user ID
    "iss": "https://clerk.your-domain.com",
    "azp": "...",
    "exp": 1704931200,
    "iat": 1704844800
}
```

#### Authorization Flow

```
1. Frontend: Clerk issues RS256 JWT
2. Frontend: Includes in Authorization header: "Bearer <token>"
3. Backend: Validates JWT signature with Clerk public keys (JWKS)
4. Backend: Extracts clerk_id from sub claim
5. Backend: Looks up User by clerk_id in database
6. Backend: Returns user or raises 401
```

**Critical Note**: The backend supports BOTH:

- **Clerk RS256 tokens** (production) - validated via Clerk JWKS
- **Legacy HS256 tokens** (backwards compatibility) - validated via SECRET_KEY

### 4.4 Security-Sensitive Behavior

| Component | Security Measure |
|-----------|-----------------|
| Password Storage | bcrypt hash via passlib |
| Password Reset | 24-hour expiring tokens, single-use |
| API Rate Limiting | Not implemented (TODO) |
| CORS | Strict in production, open in development |
| Token Transmission | Bearer Authorization header only |
| Push Auth | Web Push VAPID keys |
| SSE Auth | Token passed as query param (EventSource limitation) |

---

## 5. State Management, Persistence, and Performance

### 5.1 Frontend State Architecture

#### Context Hierarchy

```
ClerkProvider (external)
  └── Providers (Providers.tsx)
        ├── AuthContext (wraps Clerk, syncs to backend)
        ├── CartContext (local cart state)
        └── NotificationContext (real-time updates)
```

#### AuthContext State

```typescript
interface AuthContextType {
    user: User | null;           // Local user representation
    role: 'vendor' | 'customer' | null;  // From Clerk metadata
    isLoading: boolean;          // Clerk loading state
    isAuthenticated: boolean;    // !!clerkUser
    isSynced: boolean;           // Backend sync complete
    logout: () => Promise<void>; // Clerk signOut
    getToken: () => Promise<string | null>;  // Clerk getToken
    syncUser: () => Promise<void>;  // Manual sync trigger
}
```

**Critical Detail**: Components should wait for BOTH `isAuthenticated` AND `isSynced` before making API calls that require user data in the backend.

#### CartContext State

```typescript
interface CartItem {
    menu_item: MenuItem;
    quantity: number;
}

// State persisted to localStorage
// Cart cleared on successful order placement
// All items must be from same vendor (validated on order submit)
```

#### NotificationContext State

```typescript
interface NotificationContextType {
    notifications: Notification[];
    unreadCount: number;
    connectionState: 'disconnected' | 'connecting' | 'connected' | 'error';
    // ... methods
}
```

**Real-time Update Strategy**:

1. Primary: SSE connection for instant updates
2. Fallback: 5-second polling when SSE disconnected
3. Badge: Updated via `navigator.setAppBadge()` API

### 5.2 Database Design

#### Schema Overview

- **Primary Keys**: UUIDs (string in SQLite, native UUID in PostgreSQL)
- **Timestamps**: All use IST timezone (`get_ist_now()`)
- **Soft Deletes**: Not implemented (records are permanently deleted)
- **Indexes**: Composite indexes on frequently queried columns

#### Performance Optimizations

```sql
-- Example indexes (from models.py)
Index('ix_notifications_user_created', 'user_id', 'created_at')
Index('ix_notifications_user_unread', 'user_id', 'is_read')
Index('ix_scheduled_notifications_vendor_status', 'vendor_id', 'status')
Index('ix_vendor_availability_vendor_date', 'vendor_id', 'date')
```

#### Connection Configuration (PostgreSQL Production)

```python
connect_args = {
    "statement_cache_size": 0,      # Disable for pgbouncer
    "command_timeout": 120,          # 2-minute query timeout
    "timeout": 60,                   # 1-minute connection timeout
}

engine_kwargs = {
    "pool_size": 5,
    "max_overflow": 10,              # Max 15 total connections
    "pool_recycle": 300,             # Recycle every 5 minutes
}
```

### 5.3 Caching Strategy

**Current State**: No explicit caching layer.

- **No Redis usage** for caching (only for pub/sub in SSE)
- **No frontend query caching** (no React Query/SWR)
- **Browser localStorage**: Used only for cart persistence

**Implication for Mobile**: Consider implementing:

- React Query for API response caching
- AsyncStorage for persistent data
- Offline queue for pending operations

### 5.4 Performance Bottlenecks

| Area | Issue | Impact |
|------|-------|--------|
| Vendor Discovery | No pagination | Slow with many vendors |
| Order History | No pagination | Slow with many orders |
| Analytics | Complex aggregation queries | Slow on large datasets |
| SSE Reconnection | Exponential backoff up to 15s | Delayed updates after disconnect |
| Token Retrieval | 5-second timeout | Potential API delays |

---

## 6. Configuration, Environment, and Build Assumptions

### 6.1 Required Environment Variables

#### Backend (`.env`)

```bash
# Database
DATABASE_URL=postgresql+asyncpg://user:pass@host:5432/dbname

# Security
SECRET_KEY=your-jwt-secret-for-legacy-auth
ENVIRONMENT=production  # or "development"

# CORS
ALLOWED_ORIGINS=https://your-frontend.vercel.app,https://another-origin.com

# Push Notifications (Web Push)
VAPID_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----...
VAPID_PUBLIC_KEY=base64url-encoded-public-key
VAPID_CLAIMS_EMAIL=mailto:support@thelsc.in

# Email (Resend)
RESEND_API_KEY=re_xxxxx

# Clerk (for JWT validation)
# Note: Clerk public keys are fetched automatically via JWKS endpoint

# Optional: Scheduler
ENABLE_NOTIFICATION_SCHEDULER=true
```

#### Frontend (`.env.local`)

```bash
# API
NEXT_PUBLIC_API_URL=https://your-backend.onrender.com

# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_xxxxx
CLERK_SECRET_KEY=sk_live_xxxxx
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/login
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/register

# Site
NEXT_PUBLIC_SITE_URL=https://your-domain.com

# Push (client-side)
NEXT_PUBLIC_VAPID_PUBLIC_KEY=base64url-encoded-public-key
```

### 6.2 Development vs Production Differences

| Aspect | Development | Production |
|--------|-------------|------------|
| Database | SQLite (file-based) | PostgreSQL (Supabase) |
| CORS | Allow all origins | Strict origin whitelist |
| API Docs | `/docs` available | Disabled |
| Error Details | Full traceback in response | Generic "internal error" |
| Logging | INFO level | INFO level |
| SSE Heartbeat | Same | Same |
| Email | Dev mode may expose reset links | Actual email sent |

### 6.3 Build and Deployment

#### Frontend (Vercel)

```bash
npm run build        # next build --webpack
npm run start        # next start

# Build creates .next folder with static generation where possible
# API routes are serverless functions
```

#### Backend (Render)

```yaml
# render.yaml
buildCommand: pip install -r requirements.txt
startCommand: uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1
healthCheckPath: /ping
region: singapore  # Chosen for proximity to Supabase Tokyo
```

### 6.4 Mobile-Incompatible Assumptions

| Web Assumption | Mobile Reality |
|---------------|----------------|
| `localStorage` for cart | Use `AsyncStorage` or Zustand with persist |
| `document.visibilityState` for SSE reconnect | Use `AppState` listener |
| Service Worker for push | Use Expo Push or Firebase messaging |
| Browser `Notification` API | Use `expo-notifications` |
| EventSource (SSE) | May need polyfill or WebSocket alternative |
| Clerk React hooks | Use `@clerk/clerk-expo` |

---

## 7. Constraints, Trade-offs, and Known Limitations

### 7.1 Technical Debt Inventory

| Area | Debt Description | Risk Level | Recommendation |
|------|-----------------|------------|----------------|
| **Pagination** | No pagination on orders, notifications, vendors | 🔴 High | Implement cursor-based pagination |
| **Rate Limiting** | No API rate limiting | 🔴 High | Add Redis-based rate limiter |
| **Caching** | No caching layer | 🟡 Medium | Add Redis cache or React Query |
| **Error Handling** | Inconsistent error response format | 🟡 Medium | Standardize error schema |
| **Validation** | Some frontend validation duplicates backend | 🟢 Low | Use Zod on both ends |
| **Search** | Basic pincode matching only | 🟡 Medium | Consider full-text search |
| **Legacy Auth** | Still supports HS256 tokens | 🟢 Low | Phase out after migration |

### 7.2 Scalability Concerns

| Component | Current Limit | Scaling Path |
|-----------|--------------|--------------|
| Database | Single Supabase instance | Read replicas, connection pooling |
| Backend | Single Render worker | Horizontal scaling, async workers |
| SSE Connections | Memory-limited | Redis pub/sub for multi-instance |
| Push Notifications | Synchronous sending | Queue-based async processing |

### 7.3 Security Gaps

| Gap | Severity | Mitigation |
|-----|----------|------------|
| No HTTPS enforcement in code | 🟡 Medium | Relies on Render/Vercel |
| SSE token in query param | 🟡 Medium | Logged in access logs; use short-lived tokens |
| No input sanitization layer | 🟡 Medium | Add middleware |
| No audit logging | 🟢 Low | Add for sensitive operations |

### 7.4 Areas NOT to Blindly Replicate in Mobile

| Web Pattern | Why Problematic on Mobile | Alternative |
|-------------|--------------------------|-------------|
| localStorage cart persistence | App uninstall clears data | Consider user-linked cloud storage |
| SSE for real-time | Battery drain, background limitations | Push notifications + on-demand fetch |
| 5-second polling fallback | Battery killer | Push-triggered fetch only |
| Full order history load | Memory/bandwidth | Paginate with infinite scroll |
| Large image assets | Bandwidth cost | Image optimization, thumbnails |
| Complex CSS animations | Performance issues | Native animations (Reanimated) |

---

## 8. Mobile Application Translation Layer

### 8.1 Feature Mapping to Mobile

#### Direct Reuse (API + Types)

| Web Feature | Mobile Equivalent | API Reuse |
|------------|-------------------|-----------|
| Authentication | Clerk Expo SDK | ✅ Same /users/sync |
| Vendor Discovery | Same UI pattern | ✅ Same /customer/vendors |
| Menu Browsing | Same UI pattern | ✅ Same /customer/menu/{id} |
| Order Placement | Same UI pattern | ✅ Same /customer/order |
| Order Status | Same UI pattern | ✅ Same /customer/orders |
| Notifications | Push + In-app | ✅ Same /notifications/* |
| Vendor Dashboard | Tab-based | ✅ Same /vendor/* |

#### Requires Adaptation

| Web Feature | Mobile Consideration |
|-------------|---------------------|
| SSE Real-time | Use Expo Push + on-demand fetch |
| Service Worker | Replace with expo-notifications |
| Window/Document APIs | Use React Native equivalents |
| localStorage | Use AsyncStorage or MMKV |
| CSS Animations | Use Reanimated 2/3 |

### 8.2 Shared API Client Architecture

```typescript
// Recommended: Create shared API client for mobile

import axios from 'axios';
import { getToken } from '@clerk/clerk-expo';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

const apiClient = axios.create({
    baseURL: API_URL,
    timeout: 15000,
});

// Interceptor for Clerk token
apiClient.interceptors.request.use(async (config) => {
    const token = await getToken();
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// Same API shape as web
export const api = {
    customer: {
        getVendors: (area?: string) => 
            apiClient.get('/customer/vendors', { params: { area } }),
        placeOrder: (data: OrderCreate) => 
            apiClient.post('/customer/order', data),
        // ... rest of endpoints
    },
    vendor: { /* ... */ },
    notifications: { /* ... */ },
};
```

### 8.3 Mobile-Specific Constraints to Address

#### Offline Support

```typescript
// Recommended: Implement offline queue

interface PendingAction {
    id: string;
    endpoint: string;
    method: 'POST' | 'PATCH' | 'DELETE';
    data: any;
    createdAt: Date;
}

// Store pending actions when offline
// Sync when connection restored
// Show user indication of pending sync
```

#### Push Notification Setup

```typescript
// Recommended: Expo Push Notification flow

// 1. Register for push token on app launch
const token = await Notifications.getExpoPushTokenAsync();

// 2. Send token to backend
await api.push.subscribe({
    endpoint: `expo:${token.data}`,
    keys: { p256dh: '', auth: '' },  // Not needed for Expo
    device_type: Platform.OS,
});

// 3. Backend needs to support Expo push format
// OR use FCM backend for both web and mobile
```

### 8.4 API Adjustments for Mobile Optimization

| Current API | Mobile-Optimized Version |
|-------------|-------------------------|
| GET /customer/orders (all orders) | Add `?limit=20&offset=0` pagination |
| GET /vendor/orders (date filter) | Add cursor pagination for infinite scroll |
| Notification payload (full object) | Add lightweight push payload with ID only |
| Image URLs (full size) | Return thumbnail URLs for lists |

### 8.5 Recommended Mobile Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    EXPO APP STRUCTURE                        │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  /app (file-based routing)                                   │
│    ├── (auth)/                  # Clerk-protected routes     │
│    │   ├── customer/                                         │
│    │   │   ├── index.tsx        # Vendor discovery           │
│    │   │   ├── order.tsx        # Cart/checkout              │
│    │   │   └── orders.tsx       # Order history              │
│    │   └── vendor/                                           │
│    │       ├── index.tsx        # Dashboard tabs             │
│    │       └── orders.tsx       # Order management           │
│    ├── login.tsx                                             │
│    ├── register.tsx                                          │
│    └── _layout.tsx              # Root layout                │
│                                                              │
│  /components                                                 │
│    ├── ui/                      # Design system              │
│    └── shared/                  # Business components        │
│                                                              │
│  /lib                                                        │
│    ├── api.ts                   # API client (shared)        │
│    ├── types.ts                 # TypeScript types           │
│    └── offline-queue.ts         # Offline action queue       │
│                                                              │
│  /store                                                      │
│    ├── auth.ts                  # Zustand auth store         │
│    ├── cart.ts                  # Zustand cart store         │
│    └── notifications.ts         # Zustand notification store │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 9. UI/UX Design System Baseline and Interpretation

### 9.1 Product Flows Derived from Code

#### Customer Primary Flow

```
[Launch] → [Splash/Auth Check] → [Login/Register]
    ↓
[Customer Dashboard]
    ├── [Vendor Discovery]
    │       ├── Search by pincode → [Vendor Cards with Availability]
    │       └── View Default Vendor → [Quick Order Button]
    │
    ├── [Vendor Menu Modal]
    │       ├── Browse items → Add to cart
    │       └── [Cart Summary] → [Proceed to Order]
    │
    ├── [Order Page (Checkout)]
    │       ├── Review cart items
    │       ├── Select meal type (Lunch/Dinner)
    │       └── Place Order → [Success Modal]
    │
    ├── [Orders] → [Order List] → [Order Details]
    │
    └── [Billing] → [Vendor Groups] → [Order History]
```

#### Vendor Primary Flow

```
[Launch] → [Auth Check] → [Vendor Dashboard]
    ├── [Kitchen Tab]
    │       ├── Profile form (business details)
    │       ├── Cutoff time configuration
    │       ├── Menu Management
    │       └── Availability Calendar
    │
    ├── [Orders Tab]
    │       ├── Date selector
    │       ├── Order table with filters
    │       ├── Quick stats (pending/accepted/delivered)
    │       └── Bulk actions (Accept All, Mark Delivered)
    │
    ├── [Customers Tab]
    │       ├── Subscriber list
    │       └── Customer order history
    │
    └── [Analytics Tab]
            ├── KPI cards
            ├── Revenue trend charts
            └── Order distribution
```

### 9.2 Screen State Matrix

| Screen | Loading | Empty | Error | Success | Partial |
|--------|---------|-------|-------|---------|---------|
| Vendor Discovery | Skeleton grid | "No vendors found" | "Failed to load" | Vendor cards | N/A |
| Menu Modal | Spinner | "No items available" | "Failed to load menu" | Item list | N/A |
| Cart/Order | N/A | "Your cart is empty" | Form errors inline | Success modal | N/A |
| Order History | Skeleton list | "No orders yet" | "Failed to load" | Order cards | N/A |
| Vendor Orders | Skeleton table | "No orders for today" | "Failed to load" | Order table | N/A |
| Notifications | N/A | "All caught up!" | Retry button | Notification list | Badge only |

### 9.3 Interaction Patterns (Reference: Blinkit, Zomato, Swiggy)

| Pattern | Implementation Recommendation |
|---------|------------------------------|
| **Bottom Sheet Modal** | Menu browsing, order details |
| **Swipe-to-Action** | Swipe to accept/deliver orders |
| **Pull-to-Refresh** | All list screens |
| **Skeleton Loading** | Content placeholders during fetch |
| **Toast Notifications** | Order success, status updates |
| **Haptic Feedback** | Button presses, order placement |
| **Tab Navigation** | Customer: Home/Orders/Profile. Vendor: Kitchen/Orders/Analytics |

### 9.4 Color System (From globals.css)

```css
/* Dark Theme (Primary) */
--background: 0 0% 0%;           /* Pure black */
--foreground: 0 0% 100%;         /* White text */
--primary: 160 84% 39%;          /* Emerald green */
--primary-foreground: 0 0% 100%; /* White on primary */
--muted: 240 10% 14%;            /* Dark gray */
--muted-foreground: 0 0% 70%;    /* Light gray text */
--card: 240 10% 10%;             /* Card background */
--border: 0 0% 20%;              /* Border color */
--destructive: 0 62% 55%;        /* Red for errors */
```

### 9.5 UX Risks from Backend Assumptions

| Backend Assumption | UX Risk on Mobile | Mitigation |
|-------------------|-------------------|------------|
| Instant API response | Spinner hell on slow network | Optimistic UI updates |
| SSE always connected | Notifications missed | Robust push + polling fallback |
| Order cutoff precise | User confusion at edge cases | Clear countdown timer |
| All images available | Broken image displays | Fallback placeholders |
| User always online | Blocked actions when offline | Offline queue + sync indicators |

---

## 10. Assumptions and Verification Discipline

### 10.1 Confirmed Behaviors (From Code Analysis)

| Behavior | Evidence | File Reference |
|----------|----------|----------------|
| Cutoff time is HH:MM 24-hour format | Parsing logic in `place_order()` | `customer.py:387-391` |
| 21 orders required to change vendor | `REQUIRED_ORDERS = 21` constant | `customer.py:232-238` |
| Notifications deleted when marked read | `markAsRead` removes from state | `NotificationContext.tsx:253-268` |
| Cart persisted to localStorage | `localStorage.setItem('cart', ...)` | `CartContext.tsx:40-43` |
| Clerk token has 5s timeout | `getTokenWithTimeout(5000)` | `api.ts:103-115` |
| Order date uses IST | `get_ist_now()` utility | `models.py:144` |

### 10.2 Inferred Intent (Requires Verification)

| Inference | Reasoning | Verification Method |
|-----------|-----------|---------------------|
| Service areas are pincodes | Search by "pincode", UI placeholder says "e.g., 110001" | Review VendorDiscovery.tsx UI |
| Billing is for unpaid tracking | Only delivered orders in billing | Confirm with product owner |
| Vendor can see all customer info | Full phone/address exposed | Check data sensitivity requirements |
| No order modification after creation | No update endpoint for orders | Confirm intended behavior |

### 10.3 Open Questions for Product Clarification

1. **Payment Flow**: When and how do customers pay? Is there a settlement period?
2. **Order Editing**: Can customers modify quantity after order placement?
3. **Multiple Orders Same Meal**: Can a customer place multiple lunch orders on the same day?
4. **Vendor Coverage**: How are service areas (pincodes) managed? Self-reported?
5. **Refund Policy**: What happens when vendor cancels? Credit? Immediate refund?
6. **Multi-device Sync**: Should cart sync across devices?
7. **Surge/Peak Handling**: Any capacity limits per vendor?

### 10.4 Cross-Reference Checklist

| Document Section | Backend File | Frontend File |
|-----------------|--------------|---------------|
| Order States | `models.py:32-42` | `types.ts:49` |
| Notification Types | `models.py:44-71` | `types.ts:270-288` |
| Customer API | `routers/customer.py` | `lib/api.ts:324-383` |
| Vendor API | `routers/vendor.py` | `lib/api.ts:230-320` |
| Auth Flow | `routers/auth.py`, `utils/auth.py` | `contexts/AuthContext.tsx` |
| Push System | `services/notification_service.py` | `lib/push-notifications.ts` |

---

## Appendix A: File Structure Quick Reference

### Backend (`/backend`)

```
/backend
├── app/
│   ├── main.py              # FastAPI entry, CORS, exception handlers
│   ├── database.py          # SQLAlchemy engine, session
│   ├── models.py            # All ORM models
│   ├── schemas.py           # Pydantic request/response schemas
│   ├── config.py            # SECRET_KEY, ALGORITHM
│   ├── routers/
│   │   ├── auth.py          # Legacy auth endpoints
│   │   ├── customer.py      # Customer CRUD, orders
│   │   ├── vendor.py        # Vendor CRUD, orders, analytics
│   │   ├── notifications.py # Notification CRUD
│   │   ├── push.py          # Push subscription management
│   │   ├── users.py         # Clerk user sync
│   │   └── realtime.py      # SSE streaming
│   ├── services/
│   │   ├── notification_service.py  # Core notification logic
│   │   ├── fcm_service.py           # Firebase messaging
│   │   └── redis_pubsub.py          # SSE distribution
│   └── utils/
│       ├── auth.py          # JWT validation (Clerk + legacy)
│       └── timezone.py      # IST timezone helpers
├── requirements.txt
└── render.yaml
```

### Frontend (`/frontend`)

```
/frontend
├── app/
│   ├── layout.tsx           # Root layout, Clerk provider
│   ├── page.tsx             # Landing page
│   ├── customer/
│   │   ├── page.tsx         # Customer dashboard
│   │   ├── order/page.tsx   # Checkout
│   │   ├── orders/page.tsx  # Order history
│   │   └── components/
│   │       └── VendorDiscovery.tsx
│   └── vendor/
│       ├── page.tsx         # Vendor dashboard
│       └── components/
│           ├── KitchenProfile.tsx
│           ├── OrderList.tsx
│           └── Analytics.tsx
├── components/
│   ├── Layout.tsx           # Main layout wrapper
│   ├── NotificationBell.tsx
│   └── ui/                  # Shadcn-style components
├── contexts/
│   ├── AuthContext.tsx      # Clerk wrapper
│   ├── CartContext.tsx
│   └── NotificationContext.tsx
├── lib/
│   ├── api.ts               # Axios API client
│   ├── types.ts             # TypeScript interfaces
│   ├── realtime.ts          # SSE manager
│   └── push-notifications.ts
├── package.json
└── next.config.ts
```

---

## Appendix B: Deployment Infrastructure

### Production Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                         INTERNET                             │
└─────────────────────────────────────────────────────────────┘
                            │
            ┌───────────────┴───────────────┐
            ▼                               ▼
┌───────────────────────┐     ┌───────────────────────────┐
│       Vercel          │     │         Render            │
│  (Frontend Hosting)   │     │    (Backend Hosting)      │
│                       │     │                           │
│  Next.js 15 SSR/SSG   │     │  FastAPI + Uvicorn        │
│  Edge Functions       │     │  Single worker process    │
│                       │     │                           │
│  URL: thelsc.vercel.app│    │  URL: thelsc-backend.     │
│                       │     │       onrender.com        │
└───────────────────────┘     └───────────────────────────┘
            │                               │
            │                               ▼
            │                   ┌───────────────────────────┐
            │                   │       Supabase            │
            └──────────────────▶│    (PostgreSQL DB)        │
                                │                           │
                                │  Region: Tokyo            │
                                │  Direct connection: 5432  │
                                └───────────────────────────┘

External Services:
┌──────────────┐ ┌──────────────┐ ┌──────────────┐
│    Clerk     │ │   Resend     │ │   Firebase   │
│  (Auth)      │ │  (Email)     │ │   (FCM)      │
└──────────────┘ └──────────────┘ └──────────────┘
```

---

## Document Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-01-10 | AI Analysis | Initial comprehensive documentation |

---

*This document is intended to be a living artifact. As the system evolves, this documentation should be updated to reflect architectural changes, new features, and lessons learned.*
