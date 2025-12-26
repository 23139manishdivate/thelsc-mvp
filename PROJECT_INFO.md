# The LSC - Project Information Documentation

> **Generated on:** December 26, 2025  
> This document contains detailed information about the project architecture, features, and implementation details.

---

## Table of Contents

1. [Service Worker Information](#1-service-worker-information)
2. [PWA Registration Details](#2-pwa-registration-details)
3. [Backend Push Notification Infrastructure](#3-backend-push-notification-infrastructure)
4. [Notification System](#4-notification-system)
5. [Vendor Login and Dashboard Flow](#5-vendor-login-and-dashboard-flow)

---

## 1. Service Worker Information

### 1.1 File Name and Path

| Type | Path |
|------|------|
| **Service Worker File** | `frontend/public/sw.js` |
| **Registration Component** | `frontend/app/_components/service-worker-registration.tsx` |

> ⚠️ **Note**: The `sw.js` file is gitignored (auto-generated during builds). The documented version is in `PWA_IMPLEMENTATION.md`.

---

### 1.2 How It Is Registered

The service worker is registered via a **React client component**:

**File:** `frontend/app/_components/service-worker-registration.tsx`

```typescript
'use client';

import { useEffect } from 'react';

export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      const registerServiceWorker = async () => {
        try {
          const registration = await navigator.serviceWorker.register('/sw.js', {
            scope: '/',
          });
          
          // Log registration success in development only
          if (process.env.NODE_ENV === 'development') {
            console.log('[SW] Service Worker registered successfully:', registration);
          }

          // Handle updates
          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            if (newWorker) {
              newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  if (process.env.NODE_ENV === 'development') {
                    console.log('[SW] New service worker available');
                  }
                }
              });
            }
          });
        } catch (error) {
          if (process.env.NODE_ENV === 'development') {
            console.error('[SW] Service Worker registration failed:', error);
          }
        }
      };

      registerServiceWorker();
    }
  }, []);

  return null;
}
```

**Included in root layout:** `frontend/app/layout.tsx` (line 118)

```tsx
<ServiceWorkerRegistration />
```

---

### 1.3 Events Listened To

| Event | Status | Purpose |
|-------|--------|---------|
| `install` | ✅ Active | Precaches essential routes (`/` and `/offline`), calls `self.skipWaiting()` |
| `activate` | ✅ Active | Cleans up old caches, calls `self.clients.claim()` |
| `fetch` | ✅ Active | Network-first, cache fallback strategy for GET requests |
| `push` | ⚠️ Scaffolded | Handler exists but implementation is commented out |
| `notificationclick` | ⚠️ Scaffolded | Handler exists but implementation is commented out |

---

### 1.4 Push & NotificationClick Event Handlers

#### Current Status: **Scaffolded but NOT fully implemented**

**`push` event handler (scaffolded):**

```javascript
self.addEventListener('push', (event) => {
  console.log('[SW] Push notification received');
  
  // TODO: Parse push payload and show notification
  // const data = event.data ? event.data.json() : {};
  // const title = data.title || 'The LSC';
  // const options = {
  //   body: data.body || 'You have a new notification',
  //   icon: '/icons/icon-192.png',
  //   badge: '/icons/icon-192.png',
  //   data: data.url || '/',
  // };
  // event.waitUntil(self.registration.showNotification(title, options));
});
```

**`notificationclick` event handler (scaffolded):**

```javascript
self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Notification clicked');
  event.notification.close();
  
  // TODO: Open or focus the app based on notification data
  // const urlToOpen = event.notification.data || '/';
  // event.waitUntil(
  //   clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
  //     for (const client of clientList) {
  //       if (client.url === urlToOpen && 'focus' in client) {
  //         return client.focus();
  //       }
  //     }
  //     if (clients.openWindow) {
  //       return clients.openWindow(urlToOpen);
  //     }
  //   })
  // );
});
```

---

### 1.5 Summary Table

| Feature | Status |
|---------|--------|
| Service Worker Registration | ✅ Working |
| Offline Caching | ✅ Working |
| Push Notifications | ⚠️ Scaffolded only |
| Notification Click Handling | ⚠️ Scaffolded only |

---

## 2. PWA Registration Details

### 2.1 Where is `serviceWorker.register()` Called?

**Location:** `frontend/app/_components/service-worker-registration.tsx`

```typescript
const registration = await navigator.serviceWorker.register('/sw.js', {
  scope: '/',
});
```

This is called inside a React `useEffect` hook within the `ServiceWorkerRegistration` client component.

---

### 2.2 When Does It Run?

| Trigger | Details |
|---------|---------|
| **Timing** | On **every page load** (app-wide) |
| **Condition** | Only if browser supports service workers (`'serviceWorker' in navigator`) |
| **Hook** | Runs once per page load via `useEffect(() => {...}, [])` |

**Flow:**

1. User navigates to any page in the app
2. Root layout (`app/layout.tsx`) renders
3. `<ServiceWorkerRegistration />` component is included in the layout (line 118)
4. Component's `useEffect` runs on mount
5. `navigator.serviceWorker.register('/sw.js', { scope: '/' })` is called

**Key Code from `app/layout.tsx`:**

```tsx
// Line 7 - Import
import { ServiceWorkerRegistration } from "./_components/service-worker-registration";

// Line 118 - Usage in body
<body>
  <Providers>
    {children}
  </Providers>
  <ServiceWorkerRegistration />  {/* <-- Always rendered */}
</body>
```

**Important Notes:**
- ❌ NOT tied to login/authentication
- ❌ NOT delayed or lazy-loaded
- ✅ Runs immediately on app load
- ✅ Works for both authenticated and unauthenticated users

---

### 2.3 Where is Notification Permission Requested?

Notification permission is **NOT requested automatically on page load**. It is requested **only when the user explicitly clicks a button** in the Notification Settings.

#### Location of Permission Request

**File:** `frontend/lib/push-notifications.ts`

```typescript
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) {
    throw new Error('This browser does not support notifications');
  }

  if (Notification.permission === 'granted') {
    return 'granted';
  }

  if (Notification.permission === 'denied') {
    return 'denied';
  }

  // Request permission
  const permission = await Notification.requestPermission();
  return permission;
}
```

#### Where This Function is Called

**File:** `frontend/components/NotificationSettings.tsx`

```typescript
// Line 110-158 - handleEnablePush function
const handleEnablePush = async () => {
  setIsSaving(true);
  try {
    // Request permission (LINE 114)
    const permission = await requestNotificationPermission();
    
    if (permission === 'denied') {
      setPushStatus('denied');
      toast.error('Notification permission denied...');
      return;
    }
    // ... rest of the subscription logic
  }
};
```

**This is triggered when user clicks:**

```tsx
<Button onClick={handleEnablePush}>
  <Bell className="h-4 w-4 mr-2" />
  Enable Push Notifications
</Button>
```

---

### 2.4 Permission Request Flow Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    USER JOURNEY                              │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  1. User visits any page                                     │
│     └── Service Worker registered automatically (no prompt)  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  2. User navigates to Profile/Settings page                  │
│     └── NotificationSettings component loads                 │
│     └── Checks current permission status (no prompt)         │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  3. User clicks "Enable Push Notifications" button           │
│     └── requestNotificationPermission() called               │
│     └── Browser shows native permission dialog  ◄── PROMPT   │
└─────────────────────────────────────────────────────────────┘
                              │
            ┌─────────────────┼─────────────────┐
            ▼                 ▼                 ▼
        ┌───────┐       ┌───────────┐      ┌────────┐
        │Granted│       │  Denied   │      │Default │
        └───────┘       └───────────┘      └────────┘
            │                 │                 │
            ▼                 ▼                 ▼
    Subscribe to       Show error        User dismissed
    push via VAPID     message           (no action)
```

---

### 2.5 Summary

| Question | Answer |
|----------|--------|
| Where is `serviceWorker.register()` called? | `frontend/app/_components/service-worker-registration.tsx` |
| When does registration run? | On **every page load** (via root layout) |
| Is registration tied to login? | ❌ No, it runs for all users |
| Where is notification permission requested? | `frontend/lib/push-notifications.ts` → `requestNotificationPermission()` |
| When is permission requested? | Only when user clicks **"Enable Push Notifications"** button |
| Is permission requested automatically? | ❌ No, requires explicit user action |

---

## 3. Backend Push Notification Infrastructure

### 3.1 VAPID Keys

#### Status: ✅ Fully Implemented (Configuration Required)

**VAPID key handling exists in multiple locations:**

| File | Purpose |
|------|---------|
| `backend/generate_vapid_keys.py` | Script to generate new VAPID key pairs |
| `backend/app/routers/push.py` | Loads VAPID keys from environment, exposes public key endpoint |
| `backend/app/services/notification_service.py` | Loads VAPID keys for sending push notifications |

**Environment Variables Expected:**

```env
VAPID_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----...-----END PRIVATE KEY-----
VAPID_PUBLIC_KEY=<base64url-encoded-public-key>
VAPID_CLAIMS_EMAIL=mailto:support@thelsc.in
```

**Key Loading Code (from `push.py` and `notification_service.py`):**

```python
# Handle escaped newlines in private key from .env file
_vapid_private_key_raw = os.getenv("VAPID_PRIVATE_KEY", "")
VAPID_PRIVATE_KEY = _vapid_private_key_raw.replace("\\n", "\n") if _vapid_private_key_raw else None
VAPID_PUBLIC_KEY = os.getenv("VAPID_PUBLIC_KEY")
VAPID_CLAIMS_EMAIL = os.getenv("VAPID_CLAIMS_EMAIL", "mailto:support@thelsc.in")
```

**VAPID Key Generator Script:**

```python
# backend/generate_vapid_keys.py
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import serialization
import base64

def generate_vapid_keys():
    """Generate VAPID public and private keys in the correct format"""
    # Generate EC key pair (P-256 curve for VAPID)
    private_key = ec.generate_private_key(ec.SECP256R1())
    public_key = private_key.public_key()
    # ... serialization logic
```

---

### 3.2 pywebpush Library

#### Status: ✅ Installed and Used

**Dependency:** Listed in `backend/requirements.txt` (line 12)

```txt
pywebpush
```

**Import Location:** `backend/app/services/notification_service.py` (lines 242-243)

```python
# Import pywebpush here to allow graceful degradation if not installed
from pywebpush import webpush, WebPushException
```

---

### 3.3 Push Notification Sending Code

#### Status: ✅ Fully Implemented and Active

**Location:** `backend/app/services/notification_service.py`

The `NotificationService` class has complete push notification sending logic:

| Method | Lines | Purpose |
|--------|-------|---------|
| `_queue_push_notification()` | 189-229 | Queues push to all user's devices |
| `_send_single_push()` | 231-285 | Sends to individual subscription |

**Push Notification Flow:**

```
┌─────────────────────────────────────────────────────────────┐
│  create_notification()                                       │
│    └── Check if push should be sent (preference + critical)  │
│         └── _queue_push_notification()                       │
│              └── Get all PushSubscription for user           │
│              └── For each subscription:                      │
│                   └── _send_single_push()                    │
│                        └── webpush() via pywebpush           │
└─────────────────────────────────────────────────────────────┘
```

**_send_single_push Implementation:**

```python
async def _send_single_push(self, subscription: PushSubscription, data: Dict[str, Any]) -> bool:
    try:
        from pywebpush import webpush, WebPushException
        
        subscription_info = {
            'endpoint': subscription.endpoint,
            'keys': {
                'p256dh': subscription.p256dh_key,
                'auth': subscription.auth_key,
            }
        }
        
        # Run in thread pool to avoid blocking
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(
            None,
            lambda: webpush(
                subscription_info=subscription_info,
                data=json.dumps(data),
                vapid_private_key=VAPID_PRIVATE_KEY,
                vapid_claims={'sub': VAPID_CLAIMS_EMAIL}
            )
        )
        
        # Update last_used_at timestamp
        subscription.last_used_at = get_ist_now()
        return True
        
    except ImportError:
        # pywebpush not installed - skip silently
        return False
    except Exception as e:
        # Check if subscription is invalid (410 Gone or 404)
        if '410' in str(e) or '404' in str(e):
            await self.db.delete(subscription)  # Remove stale subscription
        return False
```

---

### 3.4 Push Subscription API Endpoints

#### Status: ✅ Fully Implemented

**Router:** `backend/app/routers/push.py`

| Endpoint | Method | Purpose | Status |
|----------|--------|---------|--------|
| `/push/subscribe` | POST | Store user's push subscription | ✅ Active |
| `/push/subscriptions` | GET | Get all subscriptions for user | ✅ Active |
| `/push/unsubscribe` | DELETE | Remove all subscriptions for user | ✅ Active |
| `/push/unsubscribe/{endpoint}` | DELETE | Remove specific subscription | ✅ Active |
| `/push/vapid-public-key` | GET | Get VAPID public key for frontend | ✅ Active |

---

### 3.5 Database Model

#### Status: ✅ Fully Implemented

**Model:** `PushSubscription` in `backend/app/models.py` (lines 258-278)

```python
class PushSubscription(Base):
    """Stores web push notification subscriptions for users.
    
    Each user can have multiple subscriptions (multiple devices/browsers).
    """
    __tablename__ = "push_subscriptions"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, index=True)
    endpoint = Column(Text, nullable=False)
    p256dh_key = Column(Text, nullable=False)
    auth_key = Column(Text, nullable=False)
    user_agent = Column(Text, nullable=True)  # For debugging
    created_at = Column(DateTime, default=get_ist_now)
    last_used_at = Column(DateTime, nullable=True)

    user = relationship("User", backref="push_subscriptions")
    
    __table_args__ = (
        UniqueConstraint('user_id', 'endpoint', name='uix_user_endpoint'),
    )
```

---

### 3.6 What Exists vs What's Used

| Component | Exists? | Used? | Notes |
|-----------|---------|-------|-------|
| **VAPID Key Generator** | ✅ | Manual | Run manually to generate keys |
| **VAPID Key Loading** | ✅ | ✅ Active | Loaded from env vars on startup |
| **pywebpush Library** | ✅ | ✅ Active | Used in `_send_single_push()` |
| **PushSubscription Model** | ✅ | ✅ Active | Database table for subscriptions |
| **Push API Endpoints** | ✅ | ✅ Active | Frontend can subscribe/unsubscribe |
| **Push Sending Logic** | ✅ | ✅ Active | Triggered when notifications are created |
| **Preference Checking** | ✅ | ✅ Active | Respects user push preferences |
| **Stale Subscription Cleanup** | ✅ | ✅ Active | Auto-removes 410/404 subscriptions |

---

### 3.7 When Push Notifications Are Sent

Push notifications are sent through the `NotificationService` helper methods:

| Method | Notification Type | Recipient | Critical? |
|--------|-------------------|-----------|-----------|
| `notify_new_order()` | `new_order` | Vendor | ✅ Yes |
| `notify_order_accepted()` | `order_accepted` | Customer | No |
| `notify_order_delivered()` | `order_delivered` | Customer | No |
| `notify_order_cancelled_by_vendor()` | `order_cancelled_by_vendor` | Customer | ✅ Yes |
| `notify_order_cancelled_by_customer()` | `order_cancelled_by_customer` | Vendor | No |
| `notify_vendor_unavailable()` | `vendor_unavailable_*` | Customer | ✅ Yes |
| `send_welcome_notification()` | `welcome` | New User | No |
| `send_system_announcement()` | `system_announcement` | Multiple | No |

---

### 3.8 What's Missing/Required for Push to Work

| Requirement | Status | Action Needed |
|-------------|--------|---------------|
| VAPID keys generated | ❓ Check env | Run `python generate_vapid_keys.py` if not set |
| VAPID_PRIVATE_KEY in Render env | ❓ Check | Add to Render environment variables |
| VAPID_PUBLIC_KEY in Render env | ❓ Check | Add to Render environment variables |
| NEXT_PUBLIC_VAPID_PUBLIC_KEY in Vercel | ❓ Check | Add to Vercel environment variables |
| Database table `push_subscriptions` | ❓ Check | May need migration if not exists |
| Service Worker push handler | ⚠️ Scaffolded | Uncomment in `frontend/public/sw.js` |

---

### 3.9 Summary

| Question | Answer |
|----------|--------|
| Are VAPID keys configured in code? | ✅ Yes, loaded from environment variables |
| Is pywebpush installed? | ✅ Yes, in `requirements.txt` |
| Is there code to send push? | ✅ Yes, in `notification_service.py` |
| Are push API endpoints working? | ✅ Yes, in `routers/push.py` |
| Is everything connected? | ✅ Yes, but requires env vars to be set |
| What's NOT working? | Frontend service worker `push` handler is commented out |

---

## 4. Notification System

### 4.1 Database Storage

#### Notification Model

**Location:** `backend/app/models.py` (lines 169-193)

```python
class Notification(Base):
    __tablename__ = "notifications"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, index=True)
    
    # Enhanced notification fields
    type = Column(NOTIFICATION_TYPE_ENUM, nullable=False)
    title = Column(String, nullable=True)  # Localization key or direct title
    message = Column(String, nullable=False)  # Body text
    data = Column(JSON, nullable=True)  # Structured payload for context
    
    # Status tracking
    is_read = Column(Boolean, default=False)
    is_critical = Column(Boolean, default=False)  # Cannot be opted out
    created_at = Column(DateTime, default=get_ist_now)
    read_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="notifications")
    
    # Composite indexes for efficient querying
    __table_args__ = (
        Index('ix_notifications_user_created', 'user_id', 'created_at'),
        Index('ix_notifications_user_unread', 'user_id', 'is_read'),
    )
```

#### Schema Details

| Column | Type | Purpose |
|--------|------|---------|
| `id` | UUID | Primary key |
| `user_id` | UUID (FK) | **Links to specific user** (not role) |
| `type` | Enum | Notification type (see types below) |
| `title` | String | Display title |
| `message` | String | Notification body text |
| `data` | JSON | Structured context payload |
| `is_read` | Boolean | Read status |
| `is_critical` | Boolean | Cannot be opted out |
| `created_at` | DateTime | Creation timestamp (IST) |
| `read_at` | DateTime | When marked as read |

---

### 4.2 Notification Types

**Defined in:** `backend/app/models.py` (lines 44-71)

| Type | Recipient | Critical? | Description |
|------|-----------|-----------|-------------|
| `new_order` | Vendor | ✅ Yes | Customer placed new order |
| `order_accepted` | Customer | No | Vendor accepted order |
| `order_delivered` | Customer | No | Vendor delivered order |
| `order_cancelled_by_vendor` | Customer | ✅ Yes | Vendor cancelled (with reason) |
| `order_cancelled_by_customer` | Vendor | No | Customer cancelled order |
| `vendor_unavailable_lunch` | Customer | ✅ Yes | Affects lunch order |
| `vendor_unavailable_dinner` | Customer | ✅ Yes | Affects dinner order |
| `vendor_unavailable_full_day` | Customer | ✅ Yes | Affects all orders |
| `system_announcement` | Multiple | No | Platform-wide announcement |
| `welcome` | New User | No | New user welcome |
| `order_update` | - | - | Legacy (deprecated) |
| `system` | - | - | Legacy (deprecated) |

**Critical Notification Types Set:**

```python
CRITICAL_NOTIFICATION_TYPES = {
    'order_cancelled_by_vendor',
    'new_order',
    'vendor_unavailable_lunch',
    'vendor_unavailable_dinner',
    'vendor_unavailable_full_day',
}
```

---

### 4.3 What Triggers Notification Creation

Notifications are created through the `NotificationService` class, triggered by specific business events:

#### Trigger Location Map

| Trigger Event | File | Line | Method Called |
|---------------|------|------|---------------|
| **Customer places order** | `routers/customer.py` | 478-479 | `notify_new_order()` |
| **Customer cancels order** | `routers/customer.py` | 622-623 | `notify_order_cancelled_by_customer()` |
| **Vendor accepts order** | `routers/vendor.py` | 333-336 | `notify_order_accepted()` |
| **Vendor delivers order** | `routers/vendor.py` | 337-338 | `notify_order_delivered()` |
| **Vendor cancels order** | `routers/vendor.py` | 339-342 | `notify_order_cancelled_by_vendor()` |
| **Vendor marks unavailable** | `routers/vendor.py` | 938-956 | `notify_vendor_unavailable()` |

---

### 4.4 Notification Creation Flow

```
┌─────────────────────────────────────────────────────────────┐
│  BUSINESS EVENT (e.g., order placed, status changed)        │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  Router calls NotificationService method                     │
│  e.g., notification_service.notify_new_order(order, vendor)  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  NotificationService.create_notification()                   │
│    1. Determine if critical (auto-detect from type)          │
│    2. Check user preferences (skip for critical)             │
│    3. Create Notification record in DB                       │
│    4. Queue push notification if enabled                     │
└─────────────────────────────────────────────────────────────┘
                              │
                    ┌─────────┴─────────┐
                    ▼                   ▼
           ┌─────────────┐     ┌─────────────────┐
           │ DB Insert   │     │ Push Notification│
           │ (in-app)    │     │ (if configured)  │
           └─────────────┘     └─────────────────┘
```

---

### 4.5 User Linkage (Not Role-Based)

**Key Point:** Notifications are linked to **specific users**, NOT roles.

```python
# Notification table
user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, index=True)
```

#### How Recipients Are Determined

| Notification Type | Recipient Determination |
|-------------------|------------------------|
| `new_order` | `vendor.user_id` (vendor's user account) |
| `order_accepted` | `order.customer_id` (customer's user account) |
| `order_delivered` | `order.customer_id` |
| `order_cancelled_by_vendor` | `order.customer_id` |
| `order_cancelled_by_customer` | `vendor.user_id` |
| `vendor_unavailable_*` | Each affected `order.customer_id` |
| `welcome` | `user.id` (newly registered user) |
| `system_announcement` | List of `user_id`s (bulk) |

#### Example: New Order Notification

```python
# In notification_service.py
async def notify_new_order(
    self,
    order: Order,
    vendor: Vendor,
    customer: User
) -> Optional[Notification]:
    """Notify vendor of a new order from customer."""
    return await self.create_notification(
        user_id=str(vendor.user_id),  # <-- Specific user, not role
        notification_type='new_order',
        title='New Order',
        message=f"New {order.meal_type} order from {customer.name} - ₹{order.total_amount}",
        data={
            'order_id': str(order.id),
            'customer_name': customer.name,
            'meal_type': order.meal_type,
            'total_amount': float(order.total_amount),
            'item_count': len(order.items) if order.items else 0
        },
        is_critical=True
    )
```

---

### 4.6 Notification Preferences

**Model:** `NotificationPreference` in `backend/app/models.py` (lines 232-255)

```python
class NotificationPreference(Base):
    __tablename__ = "notification_preferences"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, unique=True)
    push_enabled = Column(Boolean, default=True)     # Global push toggle
    in_app_enabled = Column(Boolean, default=True)   # Global in-app toggle
    preferences = Column(JSON, nullable=True)        # Per-type preferences
    created_at = Column(DateTime, default=get_ist_now)
    updated_at = Column(DateTime, default=get_ist_now, onupdate=get_ist_now)
```

**Per-Type Preferences JSON Structure:**

```json
{
  "order_accepted": { "push": true, "in_app": true },
  "order_delivered": { "push": true, "in_app": true },
  "system_announcement": { "push": false, "in_app": true }
}
```

**Preference Check Flow:**

```python
# In NotificationService.create_notification()
if not is_critical:
    should_send = await self._check_in_app_preference(user_id, notification_type)
    if not should_send:
        return None  # Skip notification entirely
```

> ⚠️ **Critical notifications bypass preference checks** and are always delivered.

---

### 4.7 Data Payload Examples

Each notification type includes contextual data in the `data` JSON field:

#### New Order (to Vendor)

```json
{
  "order_id": "uuid-string",
  "customer_name": "John Doe",
  "meal_type": "lunch",
  "total_amount": 150.00,
  "item_count": 3
}
```

#### Order Cancelled by Vendor (to Customer)

```json
{
  "order_id": "uuid-string",
  "vendor_name": "Home Kitchen",
  "meal_type": "dinner",
  "cancellation_reason": "Ingredient unavailable"
}
```

#### Vendor Unavailable (to Customer)

```json
{
  "vendor_name": "Home Kitchen",
  "affected_date": "2025-12-26",
  "affected_meal": "lunch",
  "affected_order_ids": ["order-uuid-1", "order-uuid-2"]
}
```

---

### 4.8 Summary

| Question | Answer |
|----------|--------|
| How are notifications stored? | In `notifications` table with UUID, user_id, type, title, message, data, status |
| What triggers creation? | Business events (order placement, status changes, availability changes) |
| Are they linked to users or roles? | **Linked to specific users** via `user_id` foreign key |
| Can users opt out? | Yes, via `NotificationPreference` (except critical notifications) |
| Are they also pushed? | Yes, if VAPID is configured and user has push subscription |

---

## 5. Vendor Login and Dashboard Flow

### 5.1 Vendor Login Flow

#### Login Page: `frontend/app/vendor/login/page.tsx`

**Flow Diagram:**

```
┌─────────────────────────────────────────────────────────────┐
│  User visits /vendor/login                                   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  useEffect: Check if already authenticated                  │
│    └── If isAuthenticated && role:                          │
│         └── Redirect to /vendor (if vendor) or /customer    │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  User submits login form                                     │
│    └── Email + Password validation                          │
│    └── api.login({ email, password, role: 'vendor' })       │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  Backend returns: { access_token, user, role }               │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  AuthContext.login() called                                  │
│    └── localStorage.setItem('access_token', token)          │
│    └── localStorage.setItem('user', JSON.stringify(user))   │
│    └── localStorage.setItem('role', role)                   │
│    └── Update React state (token, user, role)               │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  router.push('/vendor')                                      │
│    └── Navigate to vendor dashboard                         │
└─────────────────────────────────────────────────────────────┘
```

**Key Code:**

```typescript
// vendor/login/page.tsx Line 51-58
const response = await api.login({ email, password, role: 'vendor' });

// Save authentication data
login(response.access_token, response.user, response.role);

// Redirect to vendor dashboard
router.push('/vendor');
```

---

### 5.2 Vendor Dashboard Page Load

#### Dashboard Page: `frontend/app/vendor/page.tsx`

**Flow Diagram:**

```
┌─────────────────────────────────────────────────────────────┐
│  User navigates to /vendor                                   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  AuthContext loads from localStorage (on mount)             │
│    └── Check for stored token, user, role                   │
│    └── Set isLoading = true while checking                  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  VendorDashboard component mounts                            │
│    └── useEffect: Check authentication                      │
│         if (!isLoading && (!isAuthenticated || role !== 'vendor'))
│           └── router.push('/vendor/login')                  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  Layout component renders                                    │
│    └── <NotificationBell /> rendered in header              │
│    └── NotificationContext starts polling (if authenticated)│
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  Dashboard tabs render based on URL query param              │
│    └── ?tab=kitchen → KitchenProfile component              │
│    └── ?tab=orders  → OrderList component                   │
│    └── ?tab=billing → Analytics component                   │
└─────────────────────────────────────────────────────────────┘
```

**Key Code:**

```typescript
// vendor/page.tsx Lines 30-37
useEffect(() => {
    // Only check authentication after loading is complete
    if (!isLoading) {
        if (!isAuthenticated || role !== 'vendor') {
            router.push('/vendor/login');
        }
    }
}, [isAuthenticated, role, isLoading, router]);
```

---

### 5.3 Notification Fetching/Polling

#### Location: `frontend/contexts/NotificationContext.tsx`

**Polling Mechanism:**

| Aspect | Details |
|--------|---------|
| **Poll Interval** | 15 seconds (`POLL_INTERVAL = 15000`) |
| **What's Polled** | Unread count only (lightweight) |
| **Full Fetch** | Only when dropdown opens |
| **Trigger** | `useEffect` when `isAuthenticated` changes |

**Flow Diagram:**

```
┌─────────────────────────────────────────────────────────────┐
│  User logs in → isAuthenticated becomes true                 │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  NotificationContext useEffect triggers                      │
│    └── Initial call: fetchUnreadCount()                     │
│    └── setInterval(fetchUnreadCount, 15000)  ← POLLING      │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  Every 15 seconds:                                           │
│    └── api.notifications.getUnreadCount()                   │
│    └── If count increased:                                  │
│         └── Fetch latest notification                       │
│         └── Show toast notification                         │
│    └── Update unreadCount state                             │
└─────────────────────────────────────────────────────────────┘
                              │
        ┌─────────────────────┴─────────────────────┐
        ▼                                           ▼
┌───────────────────┐                     ┌──────────────────┐
│  Bell icon badge  │                     │  User opens bell │
│  shows count      │                     │  dropdown        │
└───────────────────┘                     └──────────────────┘
                                                    │
                                                    ▼
                                          ┌──────────────────┐
                                          │ fetchNotifications()
                                          │ (full list, 50 max)
                                          └──────────────────┘
```

**Key Code:**

```typescript
// NotificationContext.tsx Lines 166-180
useEffect(() => {
    if (!isAuthenticated) {
        clearNotifications();
        return;
    }

    // Initial fetch
    fetchUnreadCount();

    // Set up polling
    const interval = setInterval(fetchUnreadCount, POLL_INTERVAL);

    return () => clearInterval(interval);
}, [isAuthenticated, fetchUnreadCount, clearNotifications]);
```

---

### 5.4 Notification Bell Component

#### Location: `frontend/components/NotificationBell.tsx`

**Behavior:**

| Action | What Happens |
|--------|--------------|
| **On Render** | Shows bell icon with unread count badge |
| **On Click** | Opens dropdown, triggers `fetchNotifications()` |
| **On Notification Click** | Marks as read, navigates to relevant page |
| **Mark All Read** | Calls `markAllAsRead()`, clears all notifications |

**Navigation Mapping:**

```typescript
// NotificationBell.tsx Lines 84-106
const getNotificationPath = (notification, role) => {
    const { type } = notification;
    
    // Vendor receives these - go to vendor orders
    if (type === 'new_order' || type === 'order_cancelled_by_customer') {
        return '/vendor?tab=orders';
    }
    
    // Customer receives these - go to customer orders
    if (type === 'order_accepted' || type === 'order_delivered' || 
        type === 'order_cancelled_by_vendor') {
        return '/customer/orders';
    }
    
    // Availability notifications - customer goes to dashboard
    if (type.startsWith('vendor_unavailable_')) {
        return '/customer';
    }
    
    return null;
};
```

---

### 5.5 API Endpoints for Notifications

| Endpoint | Method | Purpose | Called When |
|----------|--------|---------|-------------|
| `/notifications/unread-count` | GET | Get unread count | Every 15 seconds (polling) |
| `/notifications` | GET | Get all notifications | Dropdown opens |
| `/notifications/{id}/read` | POST | Mark single as read | Click notification |
| `/notifications/read-all` | POST | Mark all as read | Click "Mark all read" |

---

### 5.6 Complete Login → Dashboard → Notifications Timeline

```
┌─────────────────────────────────────────────────────────────┐
│  T+0s: Vendor submits login form                             │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  T+0.5s: API returns token, user, role                       │
│    └── AuthContext.login() saves to localStorage            │
│    └── isAuthenticated = true                               │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  T+1s: Navigate to /vendor                                   │
│    └── Dashboard loads with Layout wrapper                  │
│    └── <NotificationBell /> renders in header               │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  T+1.2s: NotificationContext detects isAuthenticated = true  │
│    └── IMMEDIATE: fetchUnreadCount()                        │
│    └── START POLLING: setInterval(fetchUnreadCount, 15000)  │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  T+1.5s: Bell icon shows unread count badge                  │
│    └── Dashboard content loads (KitchenProfile by default)  │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  T+15s, T+30s, T+45s...: Poll continues (unread count only)  │
│    └── If new notifications detected → show toast          │
└─────────────────────────────────────────────────────────────┘
```

---

### 5.7 Summary

| Question | Answer |
|----------|--------|
| **When does vendor log in?** | Submit form → API call → AuthContext.login() → redirect to /vendor |
| **What happens on dashboard load?** | Auth check → Layout renders → NotificationBell appears → Polling starts |
| **Where are notifications fetched?** | `NotificationContext.tsx` via `fetchUnreadCount()` polling |
| **How often is polling?** | Every 15 seconds for unread count |
| **When is full list fetched?** | Only when user opens the notification dropdown |
| **Is there real-time push?** | Not yet (service worker handler is scaffolded only) |

---

## Document Complete

> **Generated on:** December 26, 2025  
> **Total Sections:** 5  
> **Total Lines:** ~1,160  

This documentation covers the PWA/Service Worker implementation, push notification infrastructure, notification system, and vendor authentication flow for The LSC project.

---
