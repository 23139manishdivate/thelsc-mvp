# TheLSC Mobile — Implementation Progress

> **Last Updated:** 2026-02-24 (Session 3)
> **TypeScript Status:** ✅ 0 errors across 61 source files
> **Build Status:** ✅ Clean compilation
> **Product:** Pan-India meal subscription platform for customers and vendors
> **Priority:** End-to-end functionality first, UI polish later

---

## ⚠️ Critical Clarifications

These are important architectural and product decisions that must be understood before continuing development.

### 1. Expo Go vs Development Build vs EAS — Explained

#### Current Setup

The app currently runs via **Expo Go** during development. Here's exactly how it works:

```
┌─────────────────────────────────────┐
│     Your Phone (Expo Go app)        │
│                                     │
│  TheLSC Mobile App (JS bundle)      │
│     ↕ HTTP requests ↕               │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│  Production Backend (Azure)         │
│  thelsc-backend-api.azurewebsites   │
│  .net/api/v1                        │
│                                     │
│  ← Same backend the website uses    │
└─────────────────────────────────────┘
```

**Yes, even during development/testing via Expo Go, the app hits the PRODUCTION backend.** This is configured in `.env`:

```
EXPO_PUBLIC_API_URL=https://thelsc-backend-api.azurewebsites.net/api/v1
```

This means:

- ✅ Real data syncs between website and mobile app
- ✅ Same users, same orders, same vendors
- ✅ Authentication via Clerk works identically
- ⚠️ Any bugs in the mobile app can create real data in production
- ⚠️ No safe sandbox for destructive testing

#### Three Build Types Explained

| Type | What | When to Use | Push Notifications? |
|------|------|-------------|--------------------|
| **Expo Go** | Pre-built Expo app from App Store/Play Store. Runs your JS code but uses Expo's native modules. | Day-to-day development, UI work, feature building | ❌ NOT supported on Android (SDK 53+). iOS: partial. Local notifications only. |
| **Development Build** | Custom native app built for YOUR project. Like Expo Go but includes YOUR native config. | Testing push notifications, native modules, anything Expo Go can't handle | ✅ Full support. Required for push notification testing. |
| **Production Build (EAS)** | Optimized, signed binary for App Store / Play Store distribution. | App store submission, production deployment | ✅ Full support. Uses your own FCM/APNs credentials. |

#### What EAS Solves

EAS (Expo Application Services) is Expo's cloud build and submission service. It does NOT change which backend you connect to — that's controlled by `EXPO_PUBLIC_API_URL` in `.env`.

EAS solves:

- **Building native binaries** without Xcode/Android Studio installed locally
- **Managing credentials** (FCM keys, APNs certificates) for push notifications
- **Over-the-air updates** (push JS updates without app store review)
- **App Store/Play Store submission** automation

#### Recommended Environment Setup

```
Development (Expo Go):
  EXPO_PUBLIC_API_URL = https://thelsc-backend-api.azurewebsites.net/api/v1
  → For UI development, feature building, testing non-push features
  → Uses production backend (same as website)

Development Build (for push testing):
  EXPO_PUBLIC_API_URL = https://thelsc-backend-api.azurewebsites.net/api/v1
  → Custom native build with push notification support
  → Required for end-to-end notification testing
  → Build with: npx expo run:android or npx expo run:ios
  → Or: eas build --profile development --platform android

Production (EAS Build):
  EXPO_PUBLIC_API_URL = https://thelsc-backend-api.azurewebsites.net/api/v1
  → Signed, optimized build for app store distribution
  → Build with: eas build --profile production --platform all
```

**Key insight:** All three environments hit the same production backend. The difference is in native capabilities (push support), not in which API they talk to. If you later want a staging environment, you'd set up a separate Azure deployment and a different `.env`.

---

### 2. Product Scope — Pan-India Platform

**TheLSC is NOT a college campus app.** It is a pan-India meal subscription platform designed for:

- **Any customer** anywhere in India who wants to subscribe to home-cooked meals
- **Any vendor** (home cook, tiffin service, cloud kitchen) who wants to sell meal subscriptions
- **Any pincode** — vendor discovery is pincode-based, not campus-based

Implications for development:

- No campus-specific assumptions in UX or copy
- Must scale to multiple cities and regions
- INR currency is correct (pan-India), but no other locale assumptions
- Future i18n support for Hindi and regional languages is a valid consideration
- Performance must be optimized for varying network conditions (2G/3G/4G/5G)

---

### 3. Notifications — The #1 Priority Feature

Push notifications are the **most critical feature** of the mobile app. This is what makes the native app significantly more valuable than the website:

- **Instant order alerts** — vendors get notified the moment a new order comes in
- **Status updates** — customers get notified when their order is accepted/delivered
- **Cutoff reminders** — remind customers to place orders before the deadline
- **Offline-first** — notifications persist in the device notification tray

#### Current State of Notifications

| Layer | Status | Notes |
|-------|--------|-------|
| **Frontend: Notification API client** | ✅ Complete | `lib/api/notifications.ts` — all CRUD endpoints |
| **Frontend: Notification store** | ✅ Complete | `store/notifications.ts` — Zustand for push state |
| **Frontend: Permission request** | ✅ Complete | `lib/notifications.ts` — `registerForPushNotifications()` |
| **Frontend: Token registration** | ✅ Complete | `lib/notifications.ts` — `subscribePushToken()` |
| **Frontend: Foreground handler** | ✅ Complete | Shows banner + sound + badge when app is open |
| **Frontend: Tap navigation** | ✅ Complete | `NotificationPoller` — routes to order detail on tap |
| **Frontend: Unread badge** | ✅ Complete | `NotificationBell` — polls every 30s + instant push update |
| **Frontend: Notification list screen** | ✅ Complete | `notifications.tsx` — full UI with mark-read |
| **Frontend: Auth integration** | ✅ Complete | Setup on login, teardown on logout |
| **Backend: Web Push (website)** | ✅ Complete | VAPID-based, works for the website |
| **Backend: Expo Push token storage** | ✅ Complete | `POST /push/subscribe` accepts `expo:ExponentPushToken[xxx]` with empty keys |
| **Backend: Expo Push sending** | ✅ Complete | `expo_push.py` + dual routing in `NotificationService` |
| **Backend: `GET /notifications/unread-count`** | ✅ Verified | Returns `{ count: number }` — polling works |
| **Backend: Mark-read (delete)** | ✅ By Design | DELETEs notifications on mark-read — notification history not required |

#### ⚠️ CRITICAL: Expo Go Does NOT Support Push Notifications

As of Expo SDK 53+ (which we're on — SDK 54):

- **Android:** Push notifications via `expo-notifications` are **NOT available in Expo Go**. A development build is mandatory.
- **iOS:** Partial support in Expo Go, but unreliable. Development build recommended.
- **Local notifications** (in-app alerts) still work in Expo Go on both platforms.

**This means:**

1. Building and testing the full notification flow requires creating a **development build**
2. The command to create one: `npx expo run:android` or `npx expo run:ios`
3. Alternatively, via EAS: `eas build --profile development --platform android`
4. The development build installs as a separate app on the device (not Expo Go)
5. It has full native notification support including background delivery

#### Backend Changes Required (Detailed)

The existing backend uses Web Push (VAPID) for the website. For the mobile app, it needs to ALSO support Expo push tokens. Both systems must coexist:

```python
# Backend: Dual push system needed

# When a notification is created:
def send_notification(user_id, title, body, data):
    subscriptions = get_push_subscriptions(user_id)
    
    for sub in subscriptions:
        if sub.endpoint.startswith('expo:'):
            # Mobile app — use Expo push service
            expo_token = sub.endpoint.replace('expo:', '')
            send_expo_push(expo_token, title, body, data)
        else:
            # Website — use Web Push (VAPID)
            send_web_push(sub, title, body, data)

# Expo push sending:
from exponent_server_sdk import PushClient, PushMessage

def send_expo_push(token, title, body, data):
    message = PushMessage(
        to=token,
        title=title,
        body=body,
        data=data,  # { order_id: '...', type: 'order_status' }
        sound='default',
        channel_id='orders',  # Maps to Android channel
    )
    PushClient().publish(message)
```

#### Notification Data Payload Convention

The mobile app expects this structure in notification data (for tap-to-navigate):

```json
{
  "order_id": "uuid-of-order",
  "type": "order_status" | "new_order" | "cancellation" | "system",
  "action": "view_order" | "view_notifications"
}
```

The `NotificationPoller` component in the app reads `data.order_id` and navigates accordingly.

---

### 4. App-Website Sync — Must Be Flawless

The mobile app and website share the same backend, same database, same users. Sync must be seamless:

| Action on Website | Expected on Mobile App |
|---|---|
| Customer places order | Appears in mobile order history on next fetch (≤1 min) |
| Vendor accepts order on website | Status updates on mobile (polling + push notification) |
| Customer cancels order on website | Reflected immediately on mobile |
| User updates profile on website | Synced to mobile on next auth check |
| New notification created | Badge count updates (30s polling + instant push) |

| Action on Mobile App | Expected on Website |
|---|---|
| Customer places order | Appears in website order history immediately |
| Vendor accepts/delivers on mobile | Status reflected on website |
| User updates profile on mobile | Synced to website on next page load |

**Current sync mechanism:** React Query's `staleTime: 60s` ensures data is refetched on screen focus. Push notifications provide real-time updates for critical events (orders). There is no WebSocket connection — everything is HTTP polling + push.

---

### 5. Functional-First Philosophy

The current priority is:

```
1. End-to-end functionality ← WE ARE HERE
2. App-website sync verification
3. Push notification delivery
4. UI/UX polish and premium design
```

UI improvements are deferred until all features and flows work correctly. The codebase is structured to make UI changes non-breaking (styles are in `StyleSheet.create()` at the bottom of each file, colors are in `COLORS` constants).

---

## Session History

### Session 1 — 2026-02-23

**Scope:** Full codebase audit → 5-priority implementation plan → execution of all 5 priorities.

**Starting state:** Functional app with authentication (Clerk), vendor discovery, cart, checkout, orders, billing, kitchen, and analytics screens. Several gaps identified: no notification system, no profile screens, no push notifications, missing hooks layer, demo mode code, deprecated API usage.

**Ending state:** Production-ready codebase with complete notification system, push notification infrastructure, all missing screens, custom hooks layer, and all screens migrated to use hooks.

---

## What Was Done (All 5 Priorities)

### Priority 1 — Critical API/Type Fixes

**Problem:** API response types didn't match actual backend responses. The `CustomerOrderResponse` was wrapped in `{ orders: [...] }` but the API returns a flat array. The `usersApi.sync` had an incorrect return type.

**Changes:**

| File | Fix |
|------|-----|
| `lib/types.ts` | Fixed `CustomerOrderListResponse` — removed `orders` wrapper, now returns `CustomerOrderResponse[]` directly |
| `lib/api/index.ts` | Fixed `usersApi.sync` return type to `UserSyncResponse` |
| `lib/utils.ts` | Added `pluralize()` utility for proper grammar ("1 order" vs "2 orders") |

**Decision:** We kept the deprecated `userApi` export in `lib/api/index.ts` as a backward-compatibility shim but migrated all consumers to `usersApi`.

---

### Priority 2 — Foundational Infrastructure

Built the data-fetching and state management layer that all screens depend on.

#### 2a. Notification API Client (`lib/api/notifications.ts`)

- `notificationsApi` — CRUD for notifications: `getAll()`, `getUnreadCount()`, `markRead(id)`, `markAllRead()`
- `pushApi` — Push token management: `subscribe()`, `unsubscribe()`
- Follows the same pattern as `customerApi` and `vendorApi`

#### 2b. Notification Store (`store/notifications.ts`)

Zustand store managing:

- `pushToken` — Expo push token string
- `isPermissionGranted` — Whether the user allowed notifications
- `isRegistered` — Whether the token is registered with backend
- `unreadCount` — Badge count (synced from API polling)
- `clearNotificationState()` — Called on logout

#### 2c. Query Key Factory (`store/queries.ts`)

Centralized React Query key factory with namespaced keys:

```typescript
queryKeys.customer.orders()      // ['customer', 'orders']
queryKeys.customer.vendors('411001') // ['customer', 'vendors', '411001']
queryKeys.vendor.orders('2026-02-23') // ['vendor', 'orders', '2026-02-23']
queryKeys.notifications.list()   // ['notifications', 'list']
```

**Decision:** Using a factory object instead of string constants. This gives us type safety, prevents key collisions, and makes invalidation ergonomic (`queryKeys.vendor.orders()` invalidates all vendor order queries regardless of date filter).

#### 2d. Custom Hooks — Customer (`hooks/customer/`)

| Hook | Purpose |
|------|---------|
| `useVendors(pincode?)` | Vendor discovery with optional pincode filter |
| `useCustomerOrders()` | Order history list |
| `useCancelOrder()` | Cancel mutation with haptic feedback + Alert |
| `useCustomerBilling()` | Billing summary by vendor |

#### 2e. Custom Hooks — Vendor (`hooks/vendor/`)

| Hook | Purpose |
|------|---------|
| `useVendorOrders(date?)` | Orders for a specific date |
| `useUpdateOrderStatus()` | Single order accept/deliver/cancel |
| `useBulkUpdateOrders()` | Accept All / Deliver All |
| `useAcceptOrder()` / `useDeliverOrder()` | Convenience wrappers |
| `useVendorProfile()` | Vendor profile data |
| `useUpdateVendorProfile()` | Profile update mutation |
| `useVendorMenu()` | Menu items list |
| `useCreateMenuItem()` / `useUpdateMenuItem()` | Menu CRUD |
| `useToggleMenuItemAvailability()` | Convenience: `.toggle(itemId, bool)` |
| `useVendorStats()` | Analytics data |
| `useCustomerDirectory()` | Customer list for directory screen |
| `useVendorAvailability()` / `useSetAvailability()` / `useResetAvailability()` | Availability management |

#### 2f. Custom Hooks — Notifications (`hooks/useNotifications.ts`)

| Hook | Purpose |
|------|---------|
| `useNotifications()` | Paginated notification list |
| `useUnreadCount()` | Polls every 30s, syncs to Zustand store |
| `useMarkRead(id)` | Mark single notification read (optimistic) |
| `useMarkAllRead()` | Bulk mark-all-read |

**Decision:** `useUnreadCount` polls every 30s AND syncs the result to the Zustand store. The `NotificationBell` component reads from Zustand (not React Query) for instant badge updates when a push notification arrives in the foreground.

#### 2g. Shared Components

| Component | Purpose |
|-----------|---------|
| `ErrorBoundary` | Catches React render errors, shows retry UI, has Sentry hook (TODO) |
| `EmptyState` | Reusable empty state: icon + title + subtitle + optional action button |

---

### Priority 3 — Missing Screens

#### Customer Profile (`app/(auth)/customer/profile.tsx`)

- User info card: avatar (initial-based), name, email, phone, role badge
- Inline-editable delivery address with save/cancel
- Default vendor display with 21-order lock progress bar (`VENDOR_LOCK_THRESHOLD`)
- Notification link with unread badge count
- Sign-out with confirmation dialog
- App version footer

#### Vendor Customers (`app/(auth)/vendor/customers.tsx`)

- Customer directory with search-by-name
- Subscriber badge (⭐ Default) for customers who have the vendor as default
- Stats row: total billing, order count, last order date
- Sorted: subscribers first, then by total billing descending
- Uses `useCustomerDirectory` hook + `EmptyState` component

#### Order Detail (`app/(auth)/order/[id].tsx`)

- **Role-aware:** Customer sees vendor name; vendor sees customer name + phone + address
- Status badge with color coding
- Meal type indicator (🌅 Lunch / 🌙 Dinner)
- Item list with quantity × price breakdown
- Cancellation reason box (if cancelled)
- **Sticky action bar:**
  - Customer: Cancel button (if eligible based on `canCancelOrder()`)
  - Vendor: Accept + Deliver buttons (based on current status)
- Accessible via: customer orders → "View Full Details →", notification tap, vendor dashboard

#### Notifications (`app/(auth)/notifications.tsx`)

- Notification list with type-specific emoji icons and colors
- Unread dot indicator per notification
- Relative timestamps ("5m ago", "2h ago", "Yesterday")
- Critical notification badge for important alerts
- "Mark All Read" button with confirmation
- Pull-to-refresh
- Tap → navigates to order detail (if notification has order_id)
- Shared between customer and vendor roles

#### Layout Updates

| File | Change |
|------|--------|
| `app/(auth)/customer/_layout.tsx` | Added **Profile** tab (5th tab, `UserCircle` icon) |
| `app/(auth)/vendor/_layout.tsx` | Added **Customers** tab (4th tab, `Users` icon) |
| `app/(auth)/_layout.tsx` | Registered `notifications`, `vendor-settings`, `order/[id]` as Stack screens |

#### Customer Orders — Navigation Addition

- Added "View Full Details →" link in the expanded order content
- Navigates to `/(auth)/order/[id]` via `router.push()`

#### Demo Mode Removal (`app/index.tsx`)

- Removed `handleContinueDemo` function
- Removed mock user factory
- Removed "Continue in Demo Mode" button
- Error state now only shows "Try Again" and "Sign Out"
- Also removed the one-time stale auth clearing hack from `app/_layout.tsx`

---

### Priority 4 — Wiring and Integration

#### Push Notification Utility (`lib/notifications.ts`)

Full push notification lifecycle:

1. **`setupNotificationChannels()`** — Android notification channels (orders, system)
2. **`registerForPushNotifications()`** — Permission request + Expo token retrieval
3. **`subscribePushToken(token)`** — Backend registration (idempotent)
4. **`setupPushNotifications()`** — Orchestrator: channels → permissions → token → register
5. **`unregisterPushToken()`** — Backend unsubscribe + store cleanup (on logout)
6. **`setupNotificationListeners()`** — Foreground + tap event handlers

Foreground handler configured with `setNotificationHandler`: shows banner + sound + badge.

**Decision:** Push registration failures are non-fatal — logged but never block the user. The app works fine without push; it just won't get real-time notifications until the backend adds Expo push support.

#### Notification Bell (`components/shared/NotificationBell.tsx`)

- Reusable header component
- Red badge with unread count (reads from Zustand, not React Query, for instant updates)
- Tap → navigates to `/(auth)/notifications`
- Drop-in: just `<NotificationBell />` in any header

#### Notification Poller (`components/providers/NotificationPoller.tsx`)

- Wraps the authenticated Stack layout
- Activates `useUnreadCount()` polling (30s interval)
- Sets up push notification tap-to-navigate listeners
- Only runs while user is authenticated — no API calls on login screen

#### Auth Store Migration (`store/auth.ts`)

- Replaced deprecated `userApi` import with `usersApi`
- `syncUser()` now calls `usersApi.sync()` + `usersApi.getCurrentUser()`
- `clearAuth()` now also calls `useNotificationStore.getState().clearNotificationState()`
- No more orphaned notification state after sign-out

#### useAuth Hook Update (`hooks/useAuth.ts`)

- Added `setupPushNotifications()` call after sync completes (ref-guarded to prevent duplicates)
- Logout now calls `unregisterPushToken()` before clearing auth
- Push setup is fire-and-forget — failures logged, never block

#### Header Updates

| Screen | Before | After |
|--------|--------|-------|
| Customer Home | "Logout" button | `<NotificationBell />` |
| Vendor Dashboard | "Logout" text button | `<NotificationBell />` + ⚙️ Settings gear icon |

Logout is now in the Profile tab (customer) and Vendor Settings screen (vendor).

#### Vendor Settings Screen (`app/(auth)/vendor-settings.tsx`)

- Profile card: avatar, name, email, phone, vendor badge
- Business profile editing: name, address, service areas (comma-separated pincodes)
- Notification link with unread badge
- Sign-out with confirmation
- App version footer
- Registered in auth Stack layout

---

### Priority 5 — Hook Migration and Polish

Migrated all 6 main tab screens from inline `useQuery`/`useMutation` to custom hooks:

| Screen | Before (inline) | After (hooks) |
|--------|-----------------|---------------|
| Customer Home | `useQuery` + `customerApi.getVendors()` | `useVendors(pincode)` |
| Customer Orders | `useQuery` + `useMutation` + `customerApi` | `useCustomerOrders()` + `useCancelOrder()` |
| Customer Billing | `useQuery` + `customerApi.getBilling()` | `useCustomerBilling()` |
| Vendor Dashboard | `useQuery` + `useMutation` x2 + `vendorApi` | `useVendorOrders()` + `useUpdateOrderStatus()` + `useBulkUpdateOrders()` |
| Vendor Kitchen | `useQuery` x2 + `useMutation` + `vendorApi` | `useVendorProfile()` + `useVendorMenu()` + `useToggleMenuItemAvailability()` |
| Vendor Analytics | `useQuery` + `vendorApi.getStats()` | `useVendorStats()` |

**What was removed from screens:**

- Direct `customerApi` / `vendorApi` imports
- Direct `queryKeys` imports
- `useQueryClient` declarations
- Inline mutation definitions with `onSuccess`/`onError` handlers

**What was cleaned up:**

- All stale `TODO` comments removed (except 1 legitimate Sentry TODO)
- All unused imports removed
- Fixed kitchen.tsx syntax error (stray `});` that broke the function body)
- Added accessibility labels on interactive elements (Switch, TouchableOpacity)

**Screens that still use direct API calls (intentionally):**

- `order/[id].tsx` — Unique pattern (fetches both customer and vendor order by ID, role-switching logic)
- `vendor-settings.tsx` — Uses `vendorApi.updateProfile()` with `Partial<VendorProfileCreate>`
- `customer/profile.tsx` — Uses `customerApi.updateAddress()` inline
- `customer/menu/[vendorId].tsx` — Vendor-specific menu fetch with params
- `customer/checkout/index.tsx` — Order creation flow with cart clearing

These don't benefit from hooks because they're one-off patterns, not repeated across screens.

---

## Current Architecture

```
TheLSC-Mobile/
├── app/                          # Expo Router screens (22 files)
│   ├── _layout.tsx               # Root: Clerk + RQ + ErrorBoundary
│   ├── index.tsx                 # Splash → auth redirect
│   ├── (public)/                 # Unauthenticated
│   │   ├── login.tsx
│   │   └── register.tsx
│   └── (auth)/                   # Authenticated (NotificationPoller wraps)
│       ├── customer/             # 5 tabs: Home 🔔, Cart, Orders, Billing, Profile
│       │   ├── index.tsx         ← useVendors
│       │   ├── cart.tsx          ← useCart
│       │   ├── orders.tsx        ← useCustomerOrders + useCancelOrder
│       │   ├── billing.tsx       ← useCustomerBilling
│       │   ├── profile.tsx       ← direct API
│       │   ├── menu/[vendorId]   ← direct API
│       │   └── checkout/         ← direct API
│       ├── vendor/               # 4 tabs: Dashboard 🔔⚙️, Kitchen, Customers, Analytics
│       │   ├── index.tsx         ← useVendorOrders + useUpdateOrderStatus + useBulkUpdateOrders
│       │   ├── kitchen.tsx       ← useVendorProfile + useVendorMenu + useToggleMenuItemAvailability
│       │   ├── analytics.tsx     ← useVendorStats
│       │   └── customers.tsx     ← useCustomerDirectory
│       ├── notifications.tsx     ← useNotifications + useMarkRead + useMarkAllRead
│       ├── vendor-settings.tsx   ← direct API
│       └── order/[id].tsx        ← direct API (role-aware)
├── hooks/                        # Custom React Query hooks (12 files)
│   ├── customer/                 # useVendors, useCustomerOrders, useCancelOrder, useCustomerBilling
│   ├── vendor/                   # useVendorOrders, useVendorProfile, useVendorMenu, useVendorStats, etc.
│   ├── useAuth.ts                # Clerk + backend sync + push setup
│   ├── useCart.ts                # Cart operations
│   └── useNotifications.ts       # Notification queries + mutations
├── store/                        # Zustand stores (4 files)
│   ├── auth.ts                   # User state + sync (uses usersApi)
│   ├── cart.ts                   # Cart state
│   ├── notifications.ts          # Push token + unread count + permissions
│   └── queries.ts                # React Query key factory + client config
├── lib/                          # Core utilities (7 files)
│   ├── api/                      # Axios clients: client, customer, vendor, notifications
│   ├── notifications.ts          # Push notification lifecycle
│   ├── types.ts                  # 600+ lines of TypeScript interfaces
│   ├── utils.ts                  # Date, price, status, validation helpers
│   └── constants.ts              # Colors, config, thresholds
└── components/                   # Reusable components (7 files)
    ├── providers/                # NotificationPoller
    ├── shared/                   # ErrorBoundary, EmptyState, NotificationBell, LoadingScreen
    └── ui/                       # Skeleton, Toast
```

**Total source files:** 56

---

## Data Flow Diagrams

### Push Notification Lifecycle

```
User signs in
  → useAuth: setupPushNotifications()
    → setupNotificationChannels() [Android only]
    → registerForPushNotifications()
      → Request permission
      → Get Expo push token
      → Store in Zustand
    → subscribePushToken(token)
      → POST to backend

App is running (authenticated):
  → NotificationPoller activates
    → useUnreadCount() polls every 30s
    → Push notification received → store.unreadCount++
    → NotificationBell reads from Zustand → shows badge

User taps notification:
  → NotificationPoller listener fires
  → router.push('/(auth)/order/{id}') or '/(auth)/notifications'

User signs out:
  → useAuth.logout()
    → unregisterPushToken() → DELETE to backend
    → clearTokenGetter()
    → clearAuth() → clears notification store too
    → signOut() (Clerk)
    → router.replace('/')
```

### Query Invalidation Chain

```
Order status updated (vendor):
  → useUpdateOrderStatus mutation succeeds
    → Invalidates: queryKeys.vendor.orders() + queryKeys.vendor.stats()
    → Both queries refetch automatically

Order cancelled (customer):
  → useCancelOrder mutation succeeds
    → Invalidates: queryKeys.customer.orders()
    → Haptic feedback: success or error

Profile updated (vendor):
  → useUpdateVendorProfile mutation succeeds
    → Invalidates: queryKeys.vendor.profile() + queryKeys.user.current()
```

---

## Next Steps

### 🔴 Critical Before Launch

#### 1. Create Development Build (Required for Push Notification Testing)

**What:** Expo Go does NOT support push notifications on Android (SDK 53+). A development build is mandatory.

**Why:** Without this, we cannot test the entire notification flow end-to-end. This is the single biggest blocker.

**How:**

```bash
# Option A: Local build (requires Android Studio / Xcode installed)
npx expo run:android
npx expo run:ios

# Option B: Cloud build via EAS
npx -y eas-cli build --profile development --platform android
```

**Prerequisites:**

- EAS account: `npx -y eas-cli login`
- Project linked: `npx -y eas-cli init` (sets the `projectId` in `app.json`)
- For Android: No extra credentials needed for development
- For iOS: Apple Developer account + provisioning profile

**What changes:** The development build installs as a separate app (not inside Expo Go). It connects to the same Metro bundler for hot reload but has full native notification support.

#### 2. Backend: Expo Push Token Support

**Status:** ✅ **DONE** (2026-02-25)

**What was done:**

- Installed `exponent-server-sdk>=2.1.0` on the backend
- Created `backend/src/modules/notifications/services/expo_push.py` — Expo Push service with single send, batch send, and stale token cleanup
- Modified `NotificationService._queue_push_notification()` to detect `expo:` prefix and route to Expo Push vs Web Push (VAPID)
- Added `_send_expo_push_to_subscriptions()` method for mobile push delivery with analytics tracking
- Renamed `_send_single_push()` → `_send_single_web_push()` for clarity
- The subscribe endpoint (`POST /push/subscribe`) already handles Expo tokens correctly (stores `expo:ExponentPushToken[xxx]` as-is with empty p256dh/auth keys)
- Both push systems now coexist: Web Push (VAPID) for website, Expo Push for mobile app

**Files changed:**

- `backend/requirements.txt` — Added `exponent-server-sdk>=2.1.0`
- `backend/src/modules/notifications/services/expo_push.py` — NEW: Expo Push service
- `backend/src/modules/notifications/services/notification_service.py` — Dual push routing

#### 3. Backend: Verify Notification Endpoints

**What:** Verify these endpoints exist and work correctly:

| Endpoint | Status | Notes |
|----------|--------|-------|
| `GET /notifications/` | ✅ Exists | Returns list with `is_read`, `is_critical`, `read_at` fields |
| `GET /notifications/unread-count` | ✅ Verified | Returns `{ count: number }` — mobile app polls every 30s |
| `PUT /notifications/{id}/read` | ✅ Works | Deletes the notification (intentional — no need for read history) |
| `PUT /notifications/mark-all-read` | ✅ Works | Deletes all notifications (intentional) |
| `POST /push/subscribe` | ✅ Expo Ready | Accepts Expo tokens with `expo:` prefix and empty keys |
| `DELETE /push/unsubscribe` | ✅ Exists | — |

**Note on mark-read behavior:** The endpoints DELETE notifications instead of setting `is_read = true`. This is by design — notification history is not a required feature for launch.

#### 4. End-to-End Functional Testing

**What:** Full app-website sync verification.

**Checklist — Core Flow:**

- [ ] Sign in on mobile with same Clerk account as website
- [ ] User profile matches between mobile and website
- [ ] Vendors visible on mobile match website (same pincode)
- [ ] Place order on mobile → appears on website vendor dashboard
- [ ] Place order on website → appears on mobile order history
- [ ] Vendor accepts order on website → status updates on mobile
- [ ] Vendor accepts order on mobile → status updates on website
- [ ] Cancel order on mobile → reflected on website
- [ ] Cancel order on website → reflected on mobile
- [ ] Billing amounts match between mobile and website

**Checklist — Push Notifications (requires development build):**

- [ ] Sign in → Expo push token appears in console log
- [ ] Token is registered with backend (check DB)
- [ ] Trigger notification from backend → appears on device
- [ ] Tap notification → navigates to correct order detail
- [ ] Badge count updates in real-time
- [ ] Sign out → token unregistered from backend
- [ ] Sign in again → new token registered
- [ ] App killed → receive push → tap → app opens to correct screen

#### 5. EAS Build Configuration

**What:** Configure `eas.json` for development, preview, and production builds.

**Status:** ✅ **DONE** — `eas.json` created with development, preview, and production profiles. (2026-02-23 Session 2)

**Remaining:**

- Set real `projectId` in `app.json` → `expo.extra.eas.projectId` (currently placeholder)
- Android: FCM credentials (for production push delivery)
- iOS: Apple Developer account + push notification entitlement
- Run `npx -y eas-cli init` to link project

---

### 🟡 High Priority (Should-Do Soon)

#### 5. Offline Queue and Optimistic Updates

**Status:** ✅ **DONE** (2026-02-24 Session 3)

**What was done:**

- Installed `@react-native-community/netinfo` for network detection
- Created `lib/network.ts` — network listener that syncs with React Query's `onlineManager`
- Created `components/shared/OfflineBanner.tsx` — animated banner that shows when offline + shows queued mutation count
- Integrated network listener initialization in root layout (`app/_layout.tsx`)
- Configured React Query `networkMode: 'offlineFirst'` for both queries and mutations:
  - **Queries:** Serve stale cached data while offline, refetch when online
  - **Mutations:** Automatically pause when offline, resume when back online
- Added **optimistic updates** to vendor order mutations:
  - `useUpdateOrderStatus` — instant UI update on Accept/Deliver, rollback on error
  - `useBulkUpdateOrders` — instant UI update on bulk actions, rollback on error
- Migrated remaining direct mutation screens to hooks:
  - Customer Profile (`useUpdateCustomerAddress` hook)
  - Vendor Settings (`useUpdateVendorProfile` hook)
- All mutation hooks now use toast + haptics instead of Alert.alert

#### 6. Checkout Screen → usePlaceOrder Hook

**Status:** ✅ **DONE** (2026-02-23 Session 2)

**What was done:**

- Migrated `checkout/index.tsx` from inline `useMutation` + `useQuery` + `useQueryClient` to `usePlaceOrder()` and `useVendors()` hooks
- Replaced `Alert.alert` success dialog with `showToast.success()` for smoother UX
- Removed direct imports of `customerApi`, `queryKeys`, `useMutation`, `useQuery`
- Hook handles cart clearing and query invalidation internally

#### 7. Sentry Error Tracking

**What:** Wire real error reporting into `ErrorBoundary` and API interceptors.

**How:**

- `npx expo install @sentry/react-native`
- Configure in `app/_layout.tsx`
- Wire `ErrorBoundary.handleReport()` to `Sentry.captureException()`
- Add breadcrumbs in API client interceptors
- Set up Sentry alerts for production errors

#### 8. Deep Linking

**Status:** ✅ **PARTIALLY DONE** (2026-02-23 Session 2)

**What was done:**

- Added iOS `associatedDomains` for `thelsc.in` universal links
- Added Android `intentFilters` for `thelsc.in/order/*` deep links
- Scheme `thelsc` was already configured

**Remaining:**

- Host `apple-app-site-association` file on `thelsc.in/.well-known/`
- Host `assetlinks.json` on `thelsc.in/.well-known/`
- Test cold start: kill app → receive push → tap → app opens to correct screen

---

### 🟢 Nice-to-Have (Polish)

#### 9. Skeleton Loading States

**Status:** ✅ **DONE** (2026-02-23 Session 2)

**What was done:**

- Replaced `<ActivityIndicator>` spinners with content-shaped skeleton placeholders on **6 screens**:
  - Customer Home (vendor card skeletons)
  - Customer Orders (order card skeletons)
  - Customer Billing (billing card skeletons with total card shape)
  - Vendor Dashboard (stat card + order skeletons)
  - Vendor Kitchen (profile card + menu item skeletons)
  - Vendor Analytics (metric grid + section skeletons)
- Removed unused `ActivityIndicator` imports from screens that no longer use them
- Skeletons match the shape of actual content for reduced perceived loading time

#### 10. Menu Item CRUD (Kitchen Screen)

**Status:** ✅ **DONE** (2026-02-23 Session 2)

**What was done:**

- Created `components/vendor/MenuItemModal.tsx` — full bottom-sheet modal for creating/editing menu items
- Form fields: name, price, description, availability toggle
- Edit mode prefills form data and tracks changes (only sends diffs)
- Form validation with toast feedback
- Wired "Add Item" button on Kitchen screen to open modal in create mode
- Made existing menu items tappable to open modal in edit mode
- Uses `useCreateMenuItem()` and `useUpdateMenuItem()` hooks
- Success/error feedback via toast notifications

#### 11. Toast Notifications

**Status:** ✅ **DONE** (2026-02-23 Session 2)

**What was done:**

- Integrated `ToastProvider` into root layout (`app/_layout.tsx`)
- Replaced `Alert.alert` success/error dialogs with `showToast()` in:
  - `usePlaceOrder` hook (error handling)
  - `useCancelOrder` hook (success + error)
  - `useUpdateVendorProfile` hook (error)
  - `useCreateMenuItem` hook (error)
  - `useUpdateMenuItem` hook (error)
  - Checkout screen (order placed success)
  - Kitchen screen (create/edit success)
- Added haptic feedback to cancel order success/error
- `showToast.success/error/warning/info()` available for use anywhere in the app

#### 12. Image Support

**What:** Vendor avatars, menu item photos, user profile pictures.

**How:**

- `npx expo install expo-image-picker`
- Cloud storage: Cloudinary or AWS S3
- Update menu item type with `image_url` field
- Display in vendor cards and menu screens

#### 13. Internationalization (i18n)

**What:** Language support beyond English — Hindi and regional languages for pan-India reach.

**Status:** Not urgent for initial launch. All text is currently hardcoded in English. Currency is INR-only (correct for pan-India).

#### 14. Analytics / Telemetry

**What:** Track user behavior for product decisions.

**Options:** PostHog (open-source), Mixpanel, or Amplitude.

**Key events to track:**

- Screen views
- Vendor search → selection → order funnel
- Order completion rate
- Feature usage (notifications, profile edits)

---

## Key Decisions Log

| Decision | Rationale | Date |
|----------|-----------|------|
| Zustand for push/notification state, React Query for API data | Push state needs synchronous access (badge updates); API data benefits from caching/invalidation | 2026-02-23 |
| NotificationBell reads from Zustand, not React Query | Instant badge update when foreground push arrives (no 30s wait) | 2026-02-23 |
| Push failures are non-fatal | App should work without push; push is enhancement not requirement | 2026-02-23 |
| Kept direct API calls in 5 screens | One-off patterns (order detail, checkout, profile edit, menu browse, vendor settings) don't benefit from hooks | 2026-02-23 |
| `useUnreadCount` polls every 30s | Balance between freshness and battery/network cost. Real-time updates come via push. | 2026-02-23 |
| Demo mode completely removed | Production app should never have mock data injection | 2026-02-23 |
| `userApi` deprecated, `usersApi` adopted | Consistent naming with the API structure; old shim kept for safety | 2026-02-23 |
| Notification channels: 'orders' (HIGH) + 'system' (DEFAULT) | Orders need immediate attention; system notifications can be quieter | 2026-02-23 |
| Toast over Alert for mutation feedback | Non-blocking toasts provide better UX than modal Alert dialogs for success/error feedback | 2026-02-23 |
| Bottom-sheet modal for menu CRUD | Modal pattern fits mobile UX; keyboard avoidance + scroll for form usability | 2026-02-23 |
| Checkout migrated to hooks | Removes direct API imports; hook handles cart clearing + query invalidation internally | 2026-02-23 |
| React Query offlineFirst networkMode | Serves cached data while offline; pauses mutations instead of failing them | 2026-02-24 |
| Optimistic updates for vendor order actions | Instant UI feedback on Accept/Deliver; rolls back cache on API error | 2026-02-24 |
| All screens migrated to custom hooks | No more inline useMutation/useQuery in screen files; all in hooks/ folder | 2026-02-24 |
| LAUNCH_CHECKLIST.md for manual tasks | Detailed step-by-step guides for dev build, backend changes, and E2E testing | 2026-02-24 |

---

## Tech Stack Reference

All dependencies are on their latest stable versions as of 2026-02-23.

| Technology | Installed Version | Purpose |
|------------|------------------|---------|
| Expo | SDK 54 (`~54.0.31`) | React Native framework (New Architecture enabled) |
| React Native | `0.81.5` | Native runtime |
| React | `19.1.0` | UI framework |
| Expo Router | v6 (`~6.0.21`) | File-based routing |
| TypeScript | `~5.9.2` | Type safety |
| Clerk | `@clerk/clerk-expo ^2.19.17` | Authentication (Clerk Live key in use) |
| React Query | `@tanstack/react-query ^5.90.16` | Server state management |
| Zustand | `^5.0.10` | Client state management |
| Axios | `^1.13.2` | HTTP client |
| Expo Notifications | `^0.32.16` | Push notifications (requires dev build on Android) |
| Expo Device | `~8.0.10` | Device detection for push token eligibility |
| Expo Constants | `~18.0.13` | Access to app config and EAS project ID |
| Expo Haptics | `~15.0.8` | Haptic feedback on mutations |
| Expo Secure Store | `~15.0.8` | Secure token storage for Clerk |
| Expo Linking | `~8.0.11` | Deep linking (scheme: `thelsc`) |
| Expo Task Manager | `~14.0.9` | Background task support |
| Zod | `^4.3.5` | Runtime schema validation |
| date-fns | `^4.1.0` | Date formatting and manipulation |
| Lucide React Native | `^0.562.0` | Icon library |
| React Native Reanimated | `~4.1.1` | Smooth animations |
| React Native Gesture Handler | `~2.28.0` | Gesture support |
| React Native Screens | `~4.16.0` | Native screen primitives |
| React Native Safe Area Context | `~5.6.0` | Safe area insets |
| React Native SVG | `15.12.1` | SVG rendering (for Lucide icons) |

### Environment Configuration

```
# .env (currently in use)
EXPO_PUBLIC_API_URL=https://thelsc-backend-api.azurewebsites.net/api/v1
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_Y2xlcmsudGhlbHNjLmluJA

# app.json keys
bundle identifier: in.thelsc.mobile (Android + iOS)
scheme: thelsc (for deep linking)
New Architecture: enabled
```

### Backend (Shared with Website)

| Component | Details |
|-----------|--------|
| API Server | Azure App Service (`thelsc-backend-api.azurewebsites.net`) |
| Database | Neon.tech (PostgreSQL) |
| Authentication | Clerk (shared between website and mobile) |
| API Version | `/api/v1/` |
| Push (website) | Web Push (VAPID) |
| Push (mobile) | ⚠️ Expo Push — NOT YET IMPLEMENTED on backend |
