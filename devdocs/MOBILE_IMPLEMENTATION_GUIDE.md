# TheLSC Mobile Implementation Guide

## React Native + Expo Development Blueprint

> **Purpose**: Definitive implementation bible for building the React Native + Expo mobile application. Derived from exhaustive analysis of the live codebase as of February 2026.
>
> **Last Updated**: February 22, 2026
> **Codebase State**: Post-DDD refactoring, post-Azure/Neon migration, API v1 versioned, Clerk RS256 auth, Sentry monitoring active.

---

## Table of Contents

1. [Architecture Overview & Constraints](#1-architecture-overview--constraints)
2. [Project Setup](#2-project-setup)
3. [Authentication Implementation](#3-authentication-implementation)
4. [API Client Architecture](#4-api-client-architecture)
5. [State Management Architecture](#5-state-management-architecture)
6. [Navigation Structure](#6-navigation-structure)
7. [Customer Feature Implementation](#7-customer-feature-implementation)
8. [Vendor Feature Implementation](#8-vendor-feature-implementation)
9. [Notification System](#9-notification-system)
10. [Offline Support & Sync Strategy](#10-offline-support--sync-strategy)
11. [Performance Optimization](#11-performance-optimization)
12. [Web-to-Mobile Translation Matrix](#12-web-to-mobile-translation-matrix)
13. [Critical Business Rules](#13-critical-business-rules)
14. [Type System (Shared with Backend)](#14-type-system-shared-with-backend)
15. [Testing Strategy](#15-testing-strategy)
16. [Environment & Configuration](#16-environment--configuration)

---

## 1. Architecture Overview & Constraints

### 1.1 System Context

The mobile app shares the **same backend and database** as the website. There is no separate mobile backend.

```
┌─────────────────────────────────────────────────────────────────┐
│                    MOBILE APP (React Native + Expo)              │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │  Expo Router (file-based)  │  Clerk Expo SDK  │  Zustand  │  │
│  │  React Query               │  expo-notifications           │  │
│  └────────────────────────────────────────────────────────────┘  │
│                          │ HTTPS + Bearer JWT                    │
└──────────────────────────┼──────────────────────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│              BACKEND (FastAPI on Azure App Service)              │
│  Entrypoint: src/core/server.py → FastAPI app                   │
│  Modules: src/modules/{auth,customer,vendor,notifications,      │
│           users,realtime}                                       │
│  Shared: src/shared/{models.py, schemas.py, timezone.py}        │
│  Core: src/core/{database.py, middleware.py, cache.py,          │
│         audit_logger.py, config.py}                             │
│                          │                                       │
│       ┌──────────────────┼──────────────────────┐               │
│       ▼                  ▼                      ▼               │
│  PostgreSQL         Upstash Redis          External Services    │
│  (Azure/Neon)       (SSE pub/sub,          (Clerk, Resend,      │
│                      rate limiting)         Firebase FCM)        │
└─────────────────────────────────────────────────────────────────┘
```

### 1.2 Critical Architectural Facts

| Fact | Detail |
|------|--------|
| **API Base URL** | `https://thelsc-backend-api.azurewebsites.net` |
| **API Version** | Mobile **MUST** use `/api/v1/*` endpoints. Legacy routes exist but are deprecated. |
| **Auth Provider** | Clerk (RS256 JWTs validated via JWKS). Use `@clerk/clerk-expo`. |
| **Database** | PostgreSQL on Azure Flexible Server (prod) / SQLite (dev). Same DB as website. |
| **Timezone** | ALL timestamps are in IST (UTC+5:30). Backend uses `get_ist_now()` — returns naive datetime in IST. |
| **UUID Format** | Native PostgreSQL UUIDs in production. String(36) in SQLite dev. |
| **Caching** | In-memory TTL cache (vendor: 5min, menu: 2min, API: 1min) + optional Redis. |
| **Error Tracking** | Sentry SDK initialized in production. |
| **Middleware** | TimingMiddleware (X-Request-ID, X-Response-Time headers), SecurityHeadersMiddleware. |
| **Startup Command** | `uvicorn src.core.server:app --host 0.0.0.0 --port 8000` |

### 1.3 Non-Negotiable Constraints

1. **Same database** — Mobile and web share data. Cart on mobile is local-only (not synced to server).
2. **No payment processing** — All payments are offline (cash/UPI/monthly settlement).
3. **No delivery tracking** — No GPS, no route optimization.
4. **No subscriptions** — Each order is placed manually before cutoff.
5. **No chat/messaging** — No in-app communication.
6. **IST-only timezone** — No timezone conversion needed; all dates from API are IST.

---

## 2. Project Setup

### 2.1 Initialize Project

```bash
# Create Expo project with expo-router template
npx -y create-expo-app@latest thelsc-mobile --template tabs

# Navigate into project
cd thelsc-mobile

# Install core dependencies
npx expo install expo-router expo-linking expo-constants expo-status-bar

# Auth
npx expo install @clerk/clerk-expo expo-secure-store

# Data fetching & state
npm install @tanstack/react-query zustand axios

# UI & Navigation
npx expo install react-native-safe-area-context react-native-screens
npx expo install react-native-gesture-handler react-native-reanimated
npm install @shopify/flash-list

# Notifications
npx expo install expo-notifications expo-device expo-constants

# Storage
npx expo install @react-native-async-storage/async-storage

# Networking
npm install @react-native-community/netinfo

# Image optimization
npx expo install expo-image

# Haptics
npx expo install expo-haptics
```

### 2.2 Project Structure

```
thelsc-mobile/
├── app/                          # Expo Router file-based routing
│   ├── _layout.tsx               # Root layout (providers)
│   ├── index.tsx                 # Entry redirect
│   ├── (public)/                 # Unauthenticated routes
│   │   ├── _layout.tsx
│   │   ├── login.tsx
│   │   └── register.tsx
│   ├── (auth)/                   # Authenticated routes
│   │   ├── _layout.tsx           # Auth guard + tab navigation
│   │   ├── (customer)/           # Customer tab group
│   │   │   ├── _layout.tsx       # Customer tabs
│   │   │   ├── index.tsx         # Vendor discovery (home)
│   │   │   ├── orders.tsx        # Order history
│   │   │   ├── billing.tsx       # Billing view
│   │   │   └── profile.tsx       # Customer profile
│   │   └── (vendor)/             # Vendor tab group
│   │       ├── _layout.tsx       # Vendor tabs
│   │       ├── index.tsx         # Dashboard / Orders
│   │       ├── kitchen.tsx       # Profile + Menu + Availability
│   │       ├── customers.tsx     # Customer directory
│   │       └── analytics.tsx     # Stats & charts
│   └── (modals)/                 # Modal routes
│       ├── menu/[vendorId].tsx   # Vendor menu modal
│       ├── order-detail/[id].tsx # Order detail
│       └── notifications.tsx     # Notifications panel
├── components/
│   ├── ui/                       # Design system primitives
│   ├── customer/                 # Customer-specific components
│   ├── vendor/                   # Vendor-specific components
│   └── shared/                   # Cross-role components
├── lib/
│   ├── api/
│   │   ├── client.ts             # Axios instance + interceptors
│   │   ├── customer.ts           # Customer API module
│   │   ├── vendor.ts             # Vendor API module
│   │   ├── notifications.ts      # Notification + push API
│   │   ├── auth.ts               # Auth + user sync API
│   │   └── index.ts              # Unified export
│   ├── types/
│   │   ├── models.ts             # Domain models (shared with web)
│   │   └── api.ts                # Request/response types
│   ├── notifications.ts          # Expo push notification helpers
│   └── offline-queue.ts          # Offline action queue
├── stores/
│   ├── auth.ts                   # Auth state (Zustand)
│   ├── cart.ts                   # Cart state (Zustand + persist)
│   └── notifications.ts          # Notification state (Zustand)
├── hooks/
│   ├── useAuth.ts                # Auth hook wrapping Clerk
│   ├── useNotifications.ts       # Notification hook
│   └── useNetworkStatus.ts       # Online/offline detection
├── constants/
│   └── theme.ts                  # Design tokens
└── app.json                      # Expo config
```

### 2.3 Environment Configuration

```bash
# .env (Expo uses EXPO_PUBLIC_ prefix)
EXPO_PUBLIC_API_URL=https://thelsc-backend-api.azurewebsites.net/api/v1
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_xxxxx
EXPO_PUBLIC_SENTRY_DSN=https://xxxxx@sentry.io/xxxxx
```

**CRITICAL**: The mobile app MUST use `/api/v1` prefix. The backend mounts all routers under both legacy (root) and versioned (`/api/v1`) paths. Mobile should exclusively use versioned routes.

---

## 3. Authentication Implementation

### 3.1 Clerk Expo Setup

The backend validates Clerk RS256 JWTs via JWKS endpoint. The mobile app uses `@clerk/clerk-expo` which handles token issuance.

```typescript
// app/_layout.tsx
import { ClerkProvider, ClerkLoaded } from '@clerk/clerk-expo';
import { tokenCache } from '@/lib/auth/token-cache';

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

export default function RootLayout() {
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <ClerkLoaded>
        <Providers>
          <Slot />
        </Providers>
      </ClerkLoaded>
    </ClerkProvider>
  );
}
```

```typescript
// lib/auth/token-cache.ts
import * as SecureStore from 'expo-secure-store';
import type { TokenCache } from '@clerk/clerk-expo';

export const tokenCache: TokenCache = {
  async getToken(key: string) {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async saveToken(key: string, value: string) {
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {
      // SecureStore not available (e.g., web)
    }
  },
};
```

### 3.2 User Sync Flow

After Clerk authentication, the app MUST sync the user to the backend database via `POST /api/v1/users/sync`. This is critical because the backend's authorization checks look up users by `clerk_id`.

```typescript
// hooks/useAuth.ts
import { useUser, useAuth as useClerkAuth } from '@clerk/clerk-expo';
import { useCallback, useEffect, useState } from 'react';
import { usersApi } from '@/lib/api/auth';
import { setTokenGetter, clearTokenGetter } from '@/lib/api/client';

export interface AuthState {
  user: { id: string; email: string; name: string; role: 'customer' | 'vendor'; phone?: string } | null;
  role: 'customer' | 'vendor' | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isSynced: boolean;
}

export function useAppAuth() {
  const { user: clerkUser, isLoaded, isSignedIn } = useUser();
  const { getToken, signOut } = useClerkAuth();
  const [localUser, setLocalUser] = useState<AuthState['user']>(null);
  const [isSynced, setIsSynced] = useState(false);

  // Wire up token getter for API client
  useEffect(() => {
    if (isSignedIn) {
      setTokenGetter(() => getToken());
    } else {
      clearTokenGetter();
    }
    return () => clearTokenGetter();
  }, [isSignedIn, getToken]);

  // Sync to backend after Clerk auth
  useEffect(() => {
    if (!isSignedIn || !clerkUser) {
      setLocalUser(null);
      setIsSynced(false);
      return;
    }

    const syncUser = async () => {
      try {
        const role = (clerkUser.unsafeMetadata?.role as string) || 'customer';
        const email = clerkUser.primaryEmailAddress?.emailAddress || '';
        const name = (clerkUser.unsafeMetadata?.name as string) ||
                     clerkUser.fullName || '';
        const phone = clerkUser.primaryPhoneNumber?.phoneNumber;

        const result = await usersApi.sync({
          email,
          name,
          role: role as 'customer' | 'vendor',
          phone: phone || undefined,
        });

        setLocalUser({
          id: result.id,
          email: result.email,
          name: result.name,
          role: result.role as 'customer' | 'vendor',
          phone: result.phone || undefined,
        });
        setIsSynced(true);
      } catch (error) {
        console.error('User sync failed:', error);
        setIsSynced(false);
      }
    };

    syncUser();
  }, [isSignedIn, clerkUser]);

  const logout = useCallback(async () => {
    clearTokenGetter();
    setLocalUser(null);
    setIsSynced(false);
    await signOut();
  }, [signOut]);

  return {
    user: localUser,
    role: localUser?.role || null,
    isLoading: !isLoaded,
    isAuthenticated: !!isSignedIn,
    isSynced,
    logout,
    getToken,
  };
}
```

**CRITICAL**: Components must wait for BOTH `isAuthenticated` AND `isSynced` before making authenticated API calls. The backend looks up users by `clerk_id` from the JWT `sub` claim.

### 3.3 Auth Guard Layout

```typescript
// app/(auth)/_layout.tsx
import { useAppAuth } from '@/hooks/useAuth';
import { Redirect, Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

export default function AuthLayout() {
  const { isAuthenticated, isLoading, isSynced, role } = useAppAuth();

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' }}>
        <ActivityIndicator size="large" color="#10b981" />
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href="/(public)/login" />;
  }

  if (!isSynced) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' }}>
        <ActivityIndicator size="large" color="#10b981" />
      </View>
    );
  }

  // Route based on role
  if (role === 'vendor') {
    return <Redirect href="/(auth)/(vendor)" />;
  }

  return <Redirect href="/(auth)/(customer)" />;
}
```

---

## 4. API Client Architecture

### 4.1 Core Client

```typescript
// lib/api/client.ts
import axios, { AxiosInstance, AxiosError } from 'axios';
import { Platform } from 'react-native';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL
  || 'https://thelsc-backend-api.azurewebsites.net/api/v1';

let tokenGetter: (() => Promise<string | null>) | null = null;

export const setTokenGetter = (getter: () => Promise<string | null>) => {
  tokenGetter = getter;
};

export const clearTokenGetter = () => {
  tokenGetter = null;
};

const getTokenWithTimeout = async (timeoutMs: number = 3000): Promise<string | null> => {
  if (!tokenGetter) return null;
  return Promise.race([
    tokenGetter(),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
  ]);
};

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'X-Client-Platform': Platform.OS,      // 'ios' | 'android'
    'X-Client-Version': '1.0.0',
  },
  timeout: 15000,
});

// Request interceptor — attach Clerk JWT
apiClient.interceptors.request.use(
  async (config) => {
    try {
      const token = await getTokenWithTimeout(3000);
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (error) {
      console.warn('Failed to get auth token:', error);
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor — handle 401 globally
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      // Clerk will handle re-authentication
      console.warn('401 Unauthorized — session may have expired');
    }
    return Promise.reject(error);
  },
);

export { axios };
```

### 4.2 Customer API Module

Mirrors the web's `frontend/src/lib/api/customer.ts` exactly. All endpoints are the same because both apps share the backend.

```typescript
// lib/api/customer.ts
import { apiClient, axios } from './client';
import type {
  Vendor, MenuItem, Order, CustomerProfile,
  VendorLockStatus, BillingResponse,
  UpdateCustomerProfileRequest, SetDefaultVendorRequest, PlaceOrderRequest,
} from '@/lib/types/models';

export const customerApi = {
  // Profile
  updateProfile: async (data: UpdateCustomerProfileRequest): Promise<CustomerProfile> =>
    (await apiClient.post('/customer/profile', data)).data,

  // Vendors
  getVendors: async (area?: string): Promise<Vendor[]> =>
    (await apiClient.get('/customer/vendors', { params: area ? { area } : {} })).data,

  setDefaultVendor: async (data: SetDefaultVendorRequest): Promise<CustomerProfile> =>
    (await apiClient.post('/customer/set-default', data)).data,

  getDefaultVendor: async (): Promise<Vendor | null> => {
    try {
      return (await apiClient.get('/customer/default-vendor')).data;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) return null;
      throw error;
    }
  },

  getVendorLockStatus: async (): Promise<VendorLockStatus> =>
    (await apiClient.get('/customer/vendor-lock-status')).data,

  // Menu
  getVendorMenu: async (vendorId: string): Promise<MenuItem[]> =>
    (await apiClient.get(`/customer/menu/${vendorId}`)).data,

  // Orders
  placeOrder: async (data: PlaceOrderRequest): Promise<Order> =>
    (await apiClient.post('/customer/order', data)).data,

  getOrders: async (): Promise<Order[]> =>
    (await apiClient.get('/customer/orders')).data,

  cancelOrder: async (orderId: string): Promise<Order> =>
    (await apiClient.post(`/customer/orders/${orderId}/cancel`)).data,

  // Billing
  getBilling: async (): Promise<BillingResponse> =>
    (await apiClient.get('/customer/billing')).data,
};
```

### 4.3 Vendor API Module

```typescript
// lib/api/vendor.ts
import { apiClient } from './client';
import type {
  Vendor, MenuItem, Order,
  VendorCustomerDirectoryItem, VendorDashboardStats,
  CustomerInsight, MenuMatrixItem,
  VendorAvailabilityResponse, AvailabilityChangeResponse,
  UpdateVendorProfileRequest, CreateMenuItemRequest, UpdateMenuItemRequest,
  UpdateOrderStatusRequest, VendorAvailabilityCreate, BillingResponse,
} from '@/lib/types/models';

export const vendorApi = {
  // Profile
  updateProfile: async (data: UpdateVendorProfileRequest): Promise<Vendor> =>
    (await apiClient.post('/vendor/profile', data)).data,

  getProfile: async (): Promise<Vendor> =>
    (await apiClient.get('/vendor/profile')).data,

  // Menu
  createMenuItem: async (data: CreateMenuItemRequest): Promise<MenuItem> =>
    (await apiClient.post('/vendor/menu', data)).data,

  getMenu: async (): Promise<MenuItem[]> =>
    (await apiClient.get('/vendor/menu')).data,

  updateMenuItem: async (itemId: string, data: UpdateMenuItemRequest): Promise<MenuItem> =>
    (await apiClient.patch(`/vendor/menu/${itemId}`, data)).data,

  // Orders
  getOrders: async (orderDate?: string, startDate?: string, endDate?: string): Promise<Order[]> => {
    const params: Record<string, string> = {};
    if (orderDate) params.order_date = orderDate;
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    return (await apiClient.get('/vendor/orders', { params })).data;
  },

  updateOrderStatus: async (orderId: string, data: UpdateOrderStatusRequest): Promise<Order> =>
    (await apiClient.patch(`/vendor/orders/${orderId}`, data)).data,

  bulkUpdateOrderStatus: async (orderIds: string[], status: 'accepted' | 'delivered') =>
    (await apiClient.post('/vendor/orders/bulk-update', { order_ids: orderIds, status })).data,

  // Billing
  getBilling: async (): Promise<BillingResponse> =>
    (await apiClient.get('/vendor/billing')).data,

  // Customers
  getCustomers: async (): Promise<any[]> =>
    (await apiClient.get('/vendor/customers')).data,

  getCustomerDirectory: async (): Promise<VendorCustomerDirectoryItem[]> =>
    (await apiClient.get('/vendor/customers/directory')).data,

  getCustomerOrders: async (customerId: string): Promise<Order[]> =>
    (await apiClient.get(`/vendor/customers/${customerId}/orders`)).data,

  // Analytics
  getStats: async (startDate?: string, endDate?: string): Promise<VendorDashboardStats> => {
    const params: Record<string, string> = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    return (await apiClient.get('/vendor/stats', { params })).data;
  },

  getCustomerInsights: async (): Promise<CustomerInsight[]> =>
    (await apiClient.get('/vendor/analytics/customers')).data,

  getMenuMatrix: async (): Promise<MenuMatrixItem[]> =>
    (await apiClient.get('/vendor/analytics/menu')).data,

  // Availability
  getAvailability: async (startDate?: string, endDate?: string): Promise<VendorAvailabilityResponse[]> => {
    const params: Record<string, string> = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    return (await apiClient.get('/vendor/availability', { params })).data;
  },

  setAvailability: async (data: VendorAvailabilityCreate): Promise<AvailabilityChangeResponse> =>
    (await apiClient.post('/vendor/availability', data)).data,

  resetAvailability: async (date: string): Promise<void> => {
    await apiClient.delete(`/vendor/availability/${date}`);
  },
};
```

### 4.4 Notification & Push API Module

```typescript
// lib/api/notifications.ts
import { apiClient } from './client';
import type { Notification, UnreadCountResponse, NotificationPreferences, NotificationPreferencesUpdate } from '@/lib/types/models';

export const notificationsApi = {
  getAll: async (limit = 50, unreadOnly = false): Promise<Notification[]> =>
    (await apiClient.get('/notifications/', { params: { limit, ...(unreadOnly && { unread_only: true }) } })).data,

  getUnreadCount: async (): Promise<UnreadCountResponse> =>
    (await apiClient.get('/notifications/unread-count')).data,

  markAsRead: async (id: string): Promise<void> => {
    await apiClient.put(`/notifications/${id}/read`);
  },

  markAllAsRead: async (): Promise<void> => {
    await apiClient.put('/notifications/mark-all-read');
  },

  getPreferences: async (): Promise<NotificationPreferences> =>
    (await apiClient.get('/notifications/preferences')).data,

  updatePreferences: async (data: NotificationPreferencesUpdate): Promise<NotificationPreferences> =>
    (await apiClient.put('/notifications/preferences', data)).data,
};

export const pushApi = {
  subscribe: async (subscription: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    fcm_token?: string;
    device_type?: string;
  }): Promise<void> => {
    await apiClient.post('/push/subscribe', subscription);
  },

  unsubscribe: async (): Promise<void> => {
    await apiClient.delete('/push/unsubscribe');
  },

  updateFCMToken: async (endpoint: string, fcmToken: string): Promise<void> => {
    await apiClient.patch('/push/update-fcm-token', { endpoint, fcm_token: fcmToken });
  },
};
```

---

## 5. State Management Architecture

### 5.1 Strategy: React Query + Zustand

| Concern | Solution | Why |
|---------|----------|-----|
| **Server state** (orders, vendors, menu) | React Query | Automatic caching, refetch, stale checks |
| **Client state** (cart, UI state) | Zustand + AsyncStorage persist | Lightweight, no boilerplate |
| **Auth state** | Zustand (derived from Clerk) | Global access, fast reads |
| **Notifications** | Zustand + React Query hybrid | Badge count needs global access, list needs caching |

### 5.2 React Query Setup

```typescript
// lib/query-client.ts
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2,      // 2 minutes
      gcTime: 1000 * 60 * 10,         // 10 minutes garbage collection
      retry: 2,
      refetchOnWindowFocus: false,     // Mobile: use AppState instead
      refetchOnReconnect: true,
    },
    mutations: {
      retry: 1,
    },
  },
});
```

### 5.3 Cart Store (Zustand + AsyncStorage)

```typescript
// stores/cart.ts
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { MenuItem, CartItem } from '@/lib/types/models';

interface CartStore {
  items: CartItem[];
  addItem: (menuItem: MenuItem, quantity?: number) => void;
  removeItem: (menuItemId: string) => void;
  updateQuantity: (menuItemId: string, quantity: number) => void;
  clearCart: () => void;
  totalAmount: () => number;
  totalItems: () => number;
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (menuItem, quantity = 1) => {
        set((state) => {
          const existing = state.items.find(i => i.menu_item.id === menuItem.id);
          if (existing) {
            return {
              items: state.items.map(i =>
                i.menu_item.id === menuItem.id
                  ? { ...i, quantity: i.quantity + quantity }
                  : i
              ),
            };
          }
          return { items: [...state.items, { menu_item: menuItem, quantity }] };
        });
      },

      removeItem: (menuItemId) => {
        set((state) => ({
          items: state.items.filter(i => i.menu_item.id !== menuItemId),
        }));
      },

      updateQuantity: (menuItemId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(menuItemId);
          return;
        }
        set((state) => ({
          items: state.items.map(i =>
            i.menu_item.id === menuItemId ? { ...i, quantity } : i
          ),
        }));
      },

      clearCart: () => set({ items: [] }),

      totalAmount: () =>
        get().items.reduce((sum, i) => sum + i.menu_item.price * i.quantity, 0),

      totalItems: () =>
        get().items.reduce((sum, i) => sum + i.quantity, 0),
    }),
    {
      name: 'cart-storage',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
```

---

## 6. Navigation Structure

### 6.1 Tab Configuration

**Customer Tabs**: Home (Vendors) | Orders | Billing | Profile

**Vendor Tabs**: Orders | Kitchen | Customers | Analytics

### 6.2 Customer Tab Layout

```typescript
// app/(auth)/(customer)/_layout.tsx
import { Tabs } from 'expo-router';
import { Home, ShoppingBag, Receipt, User } from 'lucide-react-native';

export default function CustomerTabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#10b981',
        tabBarInactiveTintColor: '#666',
        tabBarStyle: { backgroundColor: '#000', borderTopColor: '#1a1a1a' },
        headerStyle: { backgroundColor: '#000' },
        headerTintColor: '#fff',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Orders',
          tabBarIcon: ({ color, size }) => <ShoppingBag size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="billing"
        options={{
          title: 'Billing',
          tabBarIcon: ({ color, size }) => <Receipt size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
```

---

## 7. Customer Feature Implementation

### 7.1 Query Hooks

```typescript
// hooks/customer/useVendors.ts
import { useQuery } from '@tanstack/react-query';
import { customerApi } from '@/lib/api/customer';

export function useVendors(pincode?: string) {
  return useQuery({
    queryKey: ['customer', 'vendors', pincode],
    queryFn: () => customerApi.getVendors(pincode),
    enabled: !!pincode,
  });
}

export function useDefaultVendor() {
  return useQuery({
    queryKey: ['customer', 'default-vendor'],
    queryFn: customerApi.getDefaultVendor,
  });
}

export function useVendorLockStatus() {
  return useQuery({
    queryKey: ['customer', 'vendor-lock-status'],
    queryFn: customerApi.getVendorLockStatus,
  });
}

export function useVendorMenu(vendorId: string) {
  return useQuery({
    queryKey: ['customer', 'menu', vendorId],
    queryFn: () => customerApi.getVendorMenu(vendorId),
    enabled: !!vendorId,
  });
}

export function useCustomerOrders() {
  return useQuery({
    queryKey: ['customer', 'orders'],
    queryFn: customerApi.getOrders,
  });
}

export function useCustomerBilling() {
  return useQuery({
    queryKey: ['customer', 'billing'],
    queryFn: customerApi.getBilling,
  });
}
```

### 7.2 Mutation Hooks

```typescript
// hooks/customer/useOrderMutations.ts
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { customerApi } from '@/lib/api/customer';
import { useCartStore } from '@/stores/cart';
import * as Haptics from 'expo-haptics';
import type { PlaceOrderRequest } from '@/lib/types/api';

export function usePlaceOrder() {
  const queryClient = useQueryClient();
  const clearCart = useCartStore((s) => s.clearCart);

  return useMutation({
    mutationFn: (data: PlaceOrderRequest) => customerApi.placeOrder(data),
    onSuccess: () => {
      clearCart();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ['customer', 'orders'] });
      queryClient.invalidateQueries({ queryKey: ['customer', 'vendor-lock-status'] });
    },
  });
}

export function useCancelOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (orderId: string) => customerApi.cancelOrder(orderId),
    // Optimistic update
    onMutate: async (orderId) => {
      await queryClient.cancelQueries({ queryKey: ['customer', 'orders'] });
      const previous = queryClient.getQueryData(['customer', 'orders']);
      queryClient.setQueryData(['customer', 'orders'], (old: any[]) =>
        old?.map((o) => o.id === orderId ? { ...o, status: 'cancelled_by_customer' } : o)
      );
      return { previous };
    },
    onError: (_err, _id, context) => {
      queryClient.setQueryData(['customer', 'orders'], context?.previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['customer', 'orders'] });
    },
  });
}
```

---

## 8. Vendor Feature Implementation

### 8.1 Query Hooks

```typescript
// hooks/vendor/useVendorData.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { vendorApi } from '@/lib/api/vendor';
import type { UpdateOrderStatusRequest } from '@/lib/types/api';

export function useVendorProfile() {
  return useQuery({
    queryKey: ['vendor', 'profile'],
    queryFn: vendorApi.getProfile,
  });
}

export function useVendorMenu() {
  return useQuery({
    queryKey: ['vendor', 'menu'],
    queryFn: vendorApi.getMenu,
  });
}

export function useVendorOrders(orderDate?: string) {
  return useQuery({
    queryKey: ['vendor', 'orders', orderDate],
    queryFn: () => vendorApi.getOrders(orderDate),
    refetchInterval: 30000, // Poll every 30s for new orders
  });
}

export function useUpdateOrderStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, data }: { orderId: string; data: UpdateOrderStatusRequest }) =>
      vendorApi.updateOrderStatus(orderId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendor', 'orders'] });
    },
  });
}

export function useBulkUpdateOrders() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderIds, status }: { orderIds: string[]; status: 'accepted' | 'delivered' }) =>
      vendorApi.bulkUpdateOrderStatus(orderIds, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendor', 'orders'] });
    },
  });
}

export function useVendorStats(startDate?: string, endDate?: string) {
  return useQuery({
    queryKey: ['vendor', 'stats', startDate, endDate],
    queryFn: () => vendorApi.getStats(startDate, endDate),
  });
}
```

---

## 9. Notification System

### 9.1 Expo Push Token Registration

The backend supports Expo push tokens via `POST /push/subscribe` with `endpoint: "expo:<token>"`.

```typescript
// lib/notifications.ts
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { pushApi } from '@/lib/api/notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerForPushNotifications(): Promise<string | null> {
  if (!Device.isDevice) {
    console.warn('Push notifications require a physical device');
    return null;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    return null;
  }

  const tokenData = await Notifications.getExpoPushTokenAsync();
  const expoPushToken = tokenData.data;

  // Register with backend
  await pushApi.subscribe({
    endpoint: `expo:${expoPushToken}`,
    keys: { p256dh: '', auth: '' },    // Not needed for Expo push
    device_type: Platform.OS,
  });

  // Android notification channel
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('orders', {
      name: 'Order Updates',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#10b981',
    });
  }

  return expoPushToken;
}
```

### 9.2 Notification Hook

```typescript
// hooks/useNotifications.ts
import { useEffect, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { notificationsApi } from '@/lib/api/notifications';
import { registerForPushNotifications } from '@/lib/notifications';

export function useNotifications(isAuthenticated: boolean, role: string | null) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const responseListener = useRef<Notifications.EventSubscription>();

  // Unread count (poll every 30s)
  const { data: unreadData } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: notificationsApi.getUnreadCount,
    enabled: isAuthenticated,
    refetchInterval: 30000,
  });

  // Register push on auth
  useEffect(() => {
    if (isAuthenticated) {
      registerForPushNotifications();
    }
  }, [isAuthenticated]);

  // Handle notification taps
  useEffect(() => {
    responseListener.current = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;

      if (data?.type === 'new_order' && role === 'vendor') {
        router.push('/(auth)/(vendor)/');
      } else if (data?.type?.toString().startsWith('order_') && role === 'customer') {
        router.push('/(auth)/(customer)/orders');
      }

      // Refresh notifications
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });

    return () => responseListener.current?.remove();
  }, [role, router, queryClient]);

  // Update badge
  useEffect(() => {
    const count = unreadData?.count || 0;
    Notifications.setBadgeCountAsync(count);
  }, [unreadData?.count]);

  const markAsRead = useCallback(async (id: string) => {
    // NOTE: Backend actually DELETES the notification, not marks it read
    await notificationsApi.markAsRead(id);
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }, [queryClient]);

  const markAllAsRead = useCallback(async () => {
    // NOTE: Backend DELETES ALL notifications for the user
    await notificationsApi.markAllAsRead();
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }, [queryClient]);

  return {
    unreadCount: unreadData?.count || 0,
    markAsRead,
    markAllAsRead,
  };
}
```

**IMPORTANT**: The backend currently sends Web Push via VAPID. For mobile, it needs to support Expo Push format (`expo:<token>` in endpoint field). The `_send_single_push` method in `NotificationService` detects Expo endpoints and should route them through Expo's push API. If this is not yet implemented, it needs to be added as a backend enhancement before mobile launch.

---

## 10. Offline Support & Sync Strategy

### 10.1 Offline Action Queue

```typescript
// lib/offline-queue.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { apiClient } from './api/client';

interface PendingAction {
  id: string;
  endpoint: string;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  data?: unknown;
  createdAt: string;
}

const QUEUE_KEY = 'offline-action-queue';

class OfflineQueue {
  private isProcessing = false;

  async add(action: Omit<PendingAction, 'id' | 'createdAt'>): Promise<void> {
    const queue = await this.getQueue();
    queue.push({
      ...action,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
    });
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  }

  async getQueue(): Promise<PendingAction[]> {
    const stored = await AsyncStorage.getItem(QUEUE_KEY);
    return stored ? JSON.parse(stored) : [];
  }

  async processQueue(): Promise<void> {
    if (this.isProcessing) return;
    const state = await NetInfo.fetch();
    if (!state.isConnected) return;

    this.isProcessing = true;
    const queue = await this.getQueue();
    const failed: PendingAction[] = [];

    for (const action of queue) {
      try {
        await apiClient.request({
          method: action.method,
          url: action.endpoint,
          data: action.data,
        });
      } catch {
        failed.push(action);
      }
    }

    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(failed));
    this.isProcessing = false;
  }

  async getPendingCount(): Promise<number> {
    return (await this.getQueue()).length;
  }
}

export const offlineQueue = new OfflineQueue();

// Auto-process when connection restored
NetInfo.addEventListener((state) => {
  if (state.isConnected) {
    offlineQueue.processQueue();
  }
});
```

---

## 11. Performance Optimization

| Technique | Implementation |
|-----------|---------------|
| **FlashList** | Use `@shopify/flash-list` for orders, vendors, menu items |
| **Image caching** | Use `expo-image` with `cachePolicy="memory-disk"` |
| **Memoization** | `React.memo` on list item components with ID comparators |
| **Lazy screens** | Use `React.lazy` for analytics/billing (heavy charts) |
| **Skeleton loading** | Custom skeleton components for each list type |
| **Debounced search** | 300ms debounce on pincode search input |
| **Prefetching** | Prefetch vendor menu on vendor card press |

---

## 12. Web-to-Mobile Translation Matrix

| Web (Next.js) | Mobile (Expo) | Notes |
|---------------|---------------|-------|
| `localStorage` | `AsyncStorage` / Zustand persist | Cart, preferences |
| `useRouter()` from `next/navigation` | `useRouter()` from `expo-router` | Same API shape |
| `document.visibilityState` | `AppState.currentState` from `react-native` | For refetch on foreground |
| Service Worker (Web Push) | `expo-notifications` | Different registration flow |
| SSE (EventSource) | Polling + Push Notifications | SSE not reliable on mobile |
| Clerk React SDK (`@clerk/nextjs`) | `@clerk/clerk-expo` | Different provider |
| Tailwind CSS | `StyleSheet.create()` | Or NativeWind optional |
| Shadcn UI components | Custom components or `tamagui`/`gluestack` | No direct equivalent |
| `sonner` (toast) | `react-native-toast-message` | Or custom toast |
| `framer-motion` | `react-native-reanimated` | Different API |
| `recharts` | `victory-native` or `react-native-chart-kit` | Vendor analytics |
| `next-intl` | `expo-localization` + `i18next` | If i18n needed |

---

## 13. Critical Business Rules

These rules are **enforced by the backend** but the mobile UI must respect them for good UX:

| Rule | Detail | UI Implication |
|------|--------|----------------|
| **Cutoff Time** | Lunch orders: before `lunch_cutoff_time`. Dinner: before `dinner_cutoff_time`. | Show countdown timer. Disable order button after cutoff. |
| **21-Order Vendor Lock** | Can't change default vendor until 21 non-cancelled orders in current month. | Show progress bar (`monthly_order_count / 21`). Disable vendor switch button. |
| **No Cutoff = Blocked** | If vendor hasn't set cutoff times, orders are blocked. | Show "Vendor not accepting orders" message. |
| **Availability Override** | No VendorAvailability record = AVAILABLE. Records created only when vendor marks unavailable. | Show availability badges on vendor cards. |
| **Order Cancellation** | Customers can cancel `pending` orders before cutoff. Vendors can cancel `pending`/`accepted`. | Conditional cancel button visibility. |
| **Critical Notifications** | Types `new_order`, `order_cancelled_by_vendor`, `vendor_unavailable_*` cannot be opted out. | Don't show toggle for these in notification preferences UI. |
| **Price at Order Time** | `price_at_time` is snapshotted at order creation. Menu price changes don't affect existing orders. | Show `price_at_time` in order details, not current menu price. |

---

## 14. Type System (Shared with Backend)

Copy types directly from `frontend/src/types/models.ts` and `frontend/src/types/api.ts`. They are the source of truth and match the backend's Pydantic schemas exactly. Key types:

- `User`, `Vendor`, `MenuItem`, `CustomerProfile`, `Order`, `OrderItem`, `CartItem`
- `OrderStatus`: `'pending' | 'accepted' | 'delivered' | 'cancelled_by_customer' | 'cancelled_by_vendor'`
- `MealType`: `'lunch' | 'dinner'`
- `NotificationType`: 12 types (see models.ts)
- All API request/response types in `api.ts`

---

## 15. Testing Strategy

```
__tests__/
├── api/          # API module tests (mocked axios)
├── hooks/        # Custom hook tests (React Query + Zustand)
├── components/   # Component snapshot and interaction tests
└── stores/       # Zustand store unit tests
```

Use `@testing-library/react-native` and `jest`. Mock `apiClient` in API tests. Mock `expo-notifications` and `expo-secure-store` in notification tests.

---

## 16. Environment & Configuration

### Backend Environment Variables (for reference — DO NOT embed in mobile app)

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | PostgreSQL connection string |
| `ENVIRONMENT` | `production` or `development` |
| `ALLOWED_ORIGINS` | CORS whitelist (add mobile deep link domains) |
| `CLERK_JWKS_URL` | `https://api.clerk.com/v1/jwks` |
| `CLERK_ISSUER` | Clerk issuer URL |
| `CLERK_AUTHORIZED_PARTIES` | Must include mobile app's authorized parties |
| `VAPID_PRIVATE_KEY` / `VAPID_PUBLIC_KEY` | Web Push keys |
| `REDIS_URL` | Upstash Redis for SSE pub/sub |
| `SENTRY_DSN` | Error tracking |

### Mobile Environment Variables

| Variable | Purpose |
|----------|---------|
| `EXPO_PUBLIC_API_URL` | Backend API base URL with `/api/v1` |
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `EXPO_PUBLIC_SENTRY_DSN` | Sentry DSN for mobile error tracking |

### Backend CORS Update Required

Add mobile app's deep link scheme to `ALLOWED_ORIGINS`:

```
ALLOWED_ORIGINS=https://thelsc.vercel.app,https://www.thelsc.in,exp://localhost:8081
```

### Clerk Authorized Parties Update Required

Add mobile app domains to `CLERK_AUTHORIZED_PARTIES` env var on the backend.

---

*This document is the definitive implementation reference for TheLSC mobile development. All code examples are derived from the actual production codebase as of February 2026.*
