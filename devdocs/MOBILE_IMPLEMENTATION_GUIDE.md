# TheLSC Mobile Implementation Guide

## React Native + Expo Development Blueprint

> **Purpose**: This guide provides a step-by-step implementation plan for building the React Native mobile app based on the existing web codebase analysis.

---

## Table of Contents

1. [Project Setup](#1-project-setup)
2. [Authentication Implementation](#2-authentication-implementation)
3. [State Management Architecture](#3-state-management-architecture)
4. [Navigation Structure](#4-navigation-structure)
5. [API Integration Layer](#5-api-integration-layer)
6. [Push Notifications Setup](#6-push-notifications-setup)
7. [Offline Support Strategy](#7-offline-support-strategy)
8. [Screen Implementation Guide](#8-screen-implementation-guide)
9. [Performance Optimization](#9-performance-optimization)
10. [Testing Strategy](#10-testing-strategy)

---

## 1. Project Setup

### 1.1 Initialize Expo Project

```bash
# Create new Expo project with TypeScript
npx create-expo-app@latest thelsc-mobile --template expo-template-blank-typescript

# Navigate to project
cd thelsc-mobile

# Install core dependencies
npx expo install expo-router expo-linking expo-constants expo-status-bar

# Install Clerk for authentication
npx expo install @clerk/clerk-expo expo-secure-store expo-web-browser

# Install networking and state management
npm install axios zustand @tanstack/react-query

# Install UI dependencies
npx expo install expo-haptics expo-blur expo-linear-gradient

# Install notifications
npx expo install expo-notifications expo-device expo-task-manager

# Install storage
npx expo install @react-native-async-storage/async-storage expo-file-system

# Additional utilities
npm install date-fns zod
```

### 1.2 Project Structure

```
/thelsc-mobile
├── app/                        # Expo Router (file-based routing)
│   ├── (auth)/                 # Protected routes group
│   │   ├── _layout.tsx         # Auth check wrapper
│   │   ├── customer/
│   │   │   ├── _layout.tsx     # Customer tab layout
│   │   │   ├── index.tsx       # Vendor discovery
│   │   │   ├── cart.tsx        # Cart/checkout
│   │   │   ├── orders.tsx      # Order history
│   │   │   └── billing.tsx     # Billing summary
│   │   └── vendor/
│   │       ├── _layout.tsx     # Vendor tab layout
│   │       ├── index.tsx       # Kitchen dashboard
│   │       ├── orders.tsx      # Order management
│   │       └── analytics.tsx   # Stats/analytics
│   ├── (public)/               # Public routes group
│   │   ├── login.tsx
│   │   └── register.tsx
│   ├── _layout.tsx             # Root layout
│   └── index.tsx               # Landing/splash
│
├── components/
│   ├── ui/                     # Base UI components
│   │   ├── Button.tsx
│   │   ├── Card.tsx
│   │   ├── Input.tsx
│   │   ├── Modal.tsx
│   │   └── Badge.tsx
│   ├── customer/               # Customer-specific components
│   │   ├── VendorCard.tsx
│   │   ├── MenuItemRow.tsx
│   │   ├── OrderCard.tsx
│   │   └── CartItem.tsx
│   ├── vendor/                 # Vendor-specific components
│   │   ├── OrderRow.tsx
│   │   ├── StatsCard.tsx
│   │   └── AvailabilityToggle.tsx
│   └── shared/                 # Shared components
│       ├── NotificationBadge.tsx
│       ├── LoadingScreen.tsx
│       └── ErrorBoundary.tsx
│
├── lib/
│   ├── api/
│   │   ├── client.ts           # Axios instance
│   │   ├── customer.ts         # Customer API methods
│   │   ├── vendor.ts           # Vendor API methods
│   │   └── notifications.ts    # Notification API methods
│   ├── types.ts                # TypeScript types
│   ├── utils.ts                # Utility functions
│   └── constants.ts            # App constants
│
├── store/
│   ├── auth.ts                 # Auth state (Zustand)
│   ├── cart.ts                 # Cart state
│   ├── notifications.ts        # Notification state
│   └── queries.ts              # React Query setup
│
├── hooks/
│   ├── useAuth.ts
│   ├── useCart.ts
│   ├── useNotifications.ts
│   └── useOrders.ts
│
└── assets/
    ├── images/
    └── fonts/
```

### 1.3 Environment Configuration

```typescript
// app.config.ts
export default {
  expo: {
    name: "TheLSC",
    slug: "thelsc",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/icon.png",
    splash: {
      image: "./assets/splash.png",
      resizeMode: "contain",
      backgroundColor: "#000000"
    },
    extra: {
      clerkPublishableKey: process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY,
      apiUrl: process.env.EXPO_PUBLIC_API_URL,
      eas: {
        projectId: "your-eas-project-id"
      }
    },
    plugins: [
      "expo-router",
      "expo-secure-store",
      [
        "expo-notifications",
        {
          icon: "./assets/notification-icon.png",
          color: "#22c55e"
        }
      ]
    ]
  }
};
```

```bash
# .env
EXPO_PUBLIC_API_URL=https://thelsc-backend.onrender.com
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_xxxxx
```

---

## 2. Authentication Implementation

### 2.1 Clerk Setup

```typescript
// app/_layout.tsx
import { ClerkProvider, ClerkLoaded } from '@clerk/clerk-expo';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';

const tokenCache = {
  async getToken(key: string) {
    try {
      return SecureStore.getItemAsync(key);
    } catch (err) {
      return null;
    }
  },
  async saveToken(key: string, value: string) {
    try {
      return SecureStore.setItemAsync(key, value);
    } catch (err) {
      return;
    }
  },
};

export default function RootLayout() {
  const publishableKey = Constants.expoConfig?.extra?.clerkPublishableKey;
  
  if (!publishableKey) {
    throw new Error('Missing Clerk Publishable Key');
  }

  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <ClerkLoaded>
        <Stack />
      </ClerkLoaded>
    </ClerkProvider>
  );
}
```

### 2.2 Auth Store

```typescript
// store/auth.ts
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '@/lib/api/client';

interface User {
  id: string;
  clerk_id: string;
  email: string;
  phone?: string;
  role: 'customer' | 'vendor';
  name: string;
}

interface AuthState {
  user: User | null;
  isSynced: boolean;
  isSyncing: boolean;
  setUser: (user: User | null) => void;
  syncUser: (userData: {
    email: string;
    name: string;
    role: 'customer' | 'vendor';
    phone?: string;
  }) => Promise<void>;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      isSynced: false,
      isSyncing: false,
      
      setUser: (user) => set({ user }),
      
      syncUser: async (userData) => {
        if (get().isSyncing) return;
        
        set({ isSyncing: true });
        
        try {
          const response = await api.post('/users/sync', userData);
          set({ 
            user: response.data,
            isSynced: true,
            isSyncing: false 
          });
        } catch (error: any) {
          // User already exists is OK
          if (error.response?.status === 400) {
            set({ isSynced: true, isSyncing: false });
          } else {
            set({ isSyncing: false });
            throw error;
          }
        }
      },
      
      clearAuth: () => set({ user: null, isSynced: false }),
    }),
    {
      name: 'auth-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ user: state.user }),
    }
  )
);
```

### 2.3 Auth Hook

```typescript
// hooks/useAuth.ts
import { useAuth as useClerkAuth, useUser } from '@clerk/clerk-expo';
import { useAuthStore } from '@/store/auth';
import { useEffect } from 'react';
import { useRouter } from 'expo-router';

export function useAuth() {
  const router = useRouter();
  const { isLoaded, isSignedIn, signOut, getToken } = useClerkAuth();
  const { user: clerkUser, isLoaded: isUserLoaded } = useUser();
  const { user, isSynced, syncUser, clearAuth } = useAuthStore();

  // Sync user to backend after Clerk auth
  useEffect(() => {
    if (isLoaded && isUserLoaded && clerkUser && !isSynced) {
      const role = (clerkUser.unsafeMetadata?.role as string) || 'customer';
      const email = clerkUser.primaryEmailAddress?.emailAddress;
      const name = clerkUser.fullName || clerkUser.firstName || 'User';
      const phone = clerkUser.unsafeMetadata?.phone as string;

      if (email) {
        syncUser({ email, name, role: role as 'customer' | 'vendor', phone });
      }
    }
  }, [isLoaded, isUserLoaded, clerkUser, isSynced]);

  const logout = async () => {
    clearAuth();
    await signOut();
    router.replace('/login');
  };

  return {
    user,
    isLoading: !isLoaded || !isUserLoaded,
    isAuthenticated: isSignedIn && isSynced,
    role: user?.role || null,
    getToken,
    logout,
  };
}
```

---

## 3. State Management Architecture

### 3.1 Cart Store

```typescript
// store/cart.ts
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MenuItem } from '@/lib/types';

interface CartItem {
  menu_item: MenuItem;
  quantity: number;
}

interface CartState {
  items: CartItem[];
  addItem: (menuItem: MenuItem, quantity?: number) => void;
  removeItem: (menuItemId: string) => void;
  updateQuantity: (menuItemId: string, quantity: number) => void;
  clearCart: () => void;
  totalAmount: () => number;
  totalItems: () => number;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      
      addItem: (menuItem, quantity = 1) => {
        set((state) => {
          const existing = state.items.find(
            (item) => item.menu_item.id === menuItem.id
          );
          
          if (existing) {
            return {
              items: state.items.map((item) =>
                item.menu_item.id === menuItem.id
                  ? { ...item, quantity: item.quantity + quantity }
                  : item
              ),
            };
          }
          
          return {
            items: [...state.items, { menu_item: menuItem, quantity }],
          };
        });
      },
      
      removeItem: (menuItemId) => {
        set((state) => ({
          items: state.items.filter((item) => item.menu_item.id !== menuItemId),
        }));
      },
      
      updateQuantity: (menuItemId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(menuItemId);
          return;
        }
        
        set((state) => ({
          items: state.items.map((item) =>
            item.menu_item.id === menuItemId ? { ...item, quantity } : item
          ),
        }));
      },
      
      clearCart: () => set({ items: [] }),
      
      totalAmount: () => {
        return get().items.reduce(
          (sum, item) => sum + item.menu_item.price * item.quantity,
          0
        );
      },
      
      totalItems: () => {
        return get().items.reduce((sum, item) => sum + item.quantity, 0);
      },
    }),
    {
      name: 'cart-storage',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
```

### 3.2 React Query Setup

```typescript
// store/queries.ts
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,        // 1 minute
      gcTime: 1000 * 60 * 5,       // 5 minutes (was cacheTime)
      retry: 2,
      refetchOnWindowFocus: false, // Mobile doesn't have window focus
    },
  },
});

// hooks/useOrders.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';

export function useCustomerOrders() {
  return useQuery({
    queryKey: ['customer', 'orders'],
    queryFn: () => api.customer.getOrders(),
  });
}

export function usePlaceOrder() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (orderData: OrderCreate) => api.customer.placeOrder(orderData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer', 'orders'] });
      queryClient.invalidateQueries({ queryKey: ['customer', 'vendor-lock-status'] });
    },
  });
}
```

---

## 4. Navigation Structure

### 4.1 Root Layout

```typescript
// app/_layout.tsx
import { Stack } from 'expo-router';
import { ClerkProvider, ClerkLoaded } from '@clerk/clerk-expo';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/store/queries';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <ClerkProvider publishableKey={clerkKey} tokenCache={tokenCache}>
      <ClerkLoaded>
        <QueryClientProvider client={queryClient}>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: '#000' },
              }}
            >
              <Stack.Screen name="index" />
              <Stack.Screen name="(public)" options={{ headerShown: false }} />
              <Stack.Screen name="(auth)" options={{ headerShown: false }} />
            </Stack>
          </GestureHandlerRootView>
        </QueryClientProvider>
      </ClerkLoaded>
    </ClerkProvider>
  );
}
```

### 4.2 Auth Group Layout (Protected Routes)

```typescript
// app/(auth)/_layout.tsx
import { Redirect, Stack } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { LoadingScreen } from '@/components/shared/LoadingScreen';

export default function AuthLayout() {
  const { isLoading, isAuthenticated, role } = useAuth();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Redirect href="/login" />;
  }

  // Redirect to appropriate dashboard based on role
  // This is handled in the child layouts

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="customer" />
      <Stack.Screen name="vendor" />
    </Stack>
  );
}
```

### 4.3 Customer Tab Layout

```typescript
// app/(auth)/customer/_layout.tsx
import { Tabs, Redirect } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { Home, ShoppingCart, ClipboardList, Wallet } from 'lucide-react-native';

export default function CustomerLayout() {
  const { role } = useAuth();

  // Redirect vendors to their dashboard
  if (role === 'vendor') {
    return <Redirect href="/(auth)/vendor" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#0a0a0a',
          borderTopColor: 'rgba(255,255,255,0.1)',
        },
        tabBarActiveTintColor: '#22c55e',
        tabBarInactiveTintColor: '#71717a',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <Home size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: 'Cart',
          tabBarIcon: ({ color }) => <ShoppingCart size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Orders',
          tabBarIcon: ({ color }) => <ClipboardList size={24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="billing"
        options={{
          title: 'Billing',
          tabBarIcon: ({ color }) => <Wallet size={24} color={color} />,
        }}
      />
    </Tabs>
  );
}
```

---

## 5. API Integration Layer

### 5.1 API Client

```typescript
// lib/api/client.ts
import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';

const API_URL = Constants.expoConfig?.extra?.apiUrl;

export const apiClient = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Track token getter function
let tokenGetter: (() => Promise<string | null>) | null = null;

export const setTokenGetter = (getter: () => Promise<string | null>) => {
  tokenGetter = getter;
};

// Request interceptor - add auth token
apiClient.interceptors.request.use(
  async (config) => {
    if (tokenGetter) {
      try {
        const token = await tokenGetter();
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      } catch (error) {
        console.warn('Failed to get auth token:', error);
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - handle errors
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status;
    
    if (status === 401) {
      // Token expired or invalid - clear auth
      // This will trigger redirect to login
      await SecureStore.deleteItemAsync('clerk-session');
    }
    
    return Promise.reject(error);
  }
);
```

### 5.2 Customer API Methods

```typescript
// lib/api/customer.ts
import { apiClient } from './client';
import type { 
  Vendor, 
  MenuItem, 
  OrderCreate, 
  CustomerOrderResponse,
  VendorLockStatus 
} from '@/lib/types';

export const customerApi = {
  // Vendor Discovery
  getVendors: async (area?: string): Promise<Vendor[]> => {
    const params = area ? { area } : {};
    const response = await apiClient.get('/customer/vendors', { params });
    return response.data;
  },

  // Default Vendor
  getDefaultVendor: async (): Promise<Vendor | null> => {
    const response = await apiClient.get('/customer/default-vendor');
    return response.data;
  },

  setDefaultVendor: async (vendorId: string): Promise<void> => {
    await apiClient.post('/customer/set-default', { vendor_id: vendorId });
  },

  getVendorLockStatus: async (): Promise<VendorLockStatus> => {
    const response = await apiClient.get('/customer/vendor-lock-status');
    return response.data;
  },

  // Menu
  getVendorMenu: async (vendorId: string): Promise<MenuItem[]> => {
    const response = await apiClient.get(`/customer/menu/${vendorId}`);
    return response.data;
  },

  // Orders
  placeOrder: async (orderData: OrderCreate): Promise<CustomerOrderResponse> => {
    const response = await apiClient.post('/customer/order', orderData);
    return response.data;
  },

  getOrders: async (): Promise<CustomerOrderResponse[]> => {
    const response = await apiClient.get('/customer/orders');
    return response.data;
  },

  cancelOrder: async (orderId: string): Promise<CustomerOrderResponse> => {
    const response = await apiClient.post(`/customer/orders/${orderId}/cancel`);
    return response.data;
  },

  // Billing
  getBilling: async () => {
    const response = await apiClient.get('/customer/billing');
    return response.data;
  },
};
```

---

## 6. Push Notifications Setup

### 6.1 Expo Notifications Configuration

```typescript
// lib/notifications.ts
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { apiClient } from './api/client';

// Configure notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerForPushNotifications(): Promise<string | null> {
  // Only on physical devices
  if (!Device.isDevice) {
    console.log('Push notifications require physical device');
    return null;
  }

  // Request permissions
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  
  if (finalStatus !== 'granted') {
    console.log('Push notification permission denied');
    return null;
  }

  // Get push token
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const token = await Notifications.getExpoPushTokenAsync({
      projectId,
    });
    
    // Register token with backend
    await apiClient.post('/push/subscribe', {
      endpoint: `expo:${token.data}`,
      keys: { p256dh: '', auth: '' },
      device_type: Platform.OS,
    });
    
    return token.data;
  } catch (error) {
    console.error('Failed to get push token:', error);
    return null;
  }
}

// Handle notification received while app is foregrounded
export function addNotificationReceivedListener(
  handler: (notification: Notifications.Notification) => void
) {
  return Notifications.addNotificationReceivedListener(handler);
}

// Handle notification tap
export function addNotificationResponseListener(
  handler: (response: Notifications.NotificationResponse) => void
) {
  return Notifications.addNotificationResponseReceivedListener(handler);
}

// Update badge count
export async function setBadgeCount(count: number): Promise<void> {
  await Notifications.setBadgeCountAsync(count);
}
```

### 6.2 Notification Context Hook

```typescript
// hooks/useNotifications.ts
import { useEffect, useCallback, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { apiClient } from '@/lib/api/client';
import { 
  registerForPushNotifications, 
  addNotificationReceivedListener,
  addNotificationResponseListener,
  setBadgeCount 
} from '@/lib/notifications';
import { useAuth } from './useAuth';
import type { Notification } from '@/lib/types';

export function useNotifications() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated, role } = useAuth();
  const notificationListener = useRef<any>();
  const responseListener = useRef<any>();

  // Fetch notifications
  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const response = await apiClient.get('/notifications/', {
        params: { limit: 50 }
      });
      return response.data as Notification[];
    },
    enabled: isAuthenticated,
  });

  // Fetch unread count
  const { data: unreadData } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: async () => {
      const response = await apiClient.get('/notifications/unread-count');
      return response.data;
    },
    enabled: isAuthenticated,
    refetchInterval: 30000, // Poll every 30 seconds
  });

  const unreadCount = unreadData?.count || 0;

  // Update badge when unread count changes
  useEffect(() => {
    setBadgeCount(unreadCount);
  }, [unreadCount]);

  // Register for push notifications
  useEffect(() => {
    if (isAuthenticated) {
      registerForPushNotifications();
    }
  }, [isAuthenticated]);

  // Handle incoming notifications
  useEffect(() => {
    notificationListener.current = addNotificationReceivedListener(
      (notification) => {
        // Refresh notifications list
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
      }
    );

    responseListener.current = addNotificationResponseListener(
      (response) => {
        const data = response.notification.request.content.data;
        
        // Navigate based on notification type
        if (data?.type === 'new_order' && role === 'vendor') {
          router.push('/(auth)/vendor/orders');
        } else if (data?.type?.startsWith('order_') && role === 'customer') {
          router.push('/(auth)/customer/orders');
        }
      }
    );

    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, [role]);

  // Mark as read
  const markAsRead = useCallback(async (notificationId: string) => {
    await apiClient.put(`/notifications/${notificationId}/read`);
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }, [queryClient]);

  // Mark all as read
  const markAllAsRead = useCallback(async () => {
    await apiClient.put('/notifications/mark-all-read');
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }, [queryClient]);

  return {
    notifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
  };
}
```

---

## 7. Offline Support Strategy

### 7.1 Offline Action Queue

```typescript
// lib/offline-queue.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { apiClient } from './api/client';

interface PendingAction {
  id: string;
  endpoint: string;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  data?: any;
  createdAt: string;
}

const QUEUE_KEY = 'offline-action-queue';

class OfflineQueue {
  private isProcessing = false;

  async add(action: Omit<PendingAction, 'id' | 'createdAt'>): Promise<void> {
    const queue = await this.getQueue();
    const newAction: PendingAction = {
      ...action,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
    };
    queue.push(newAction);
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
      } catch (error) {
        failed.push(action);
      }
    }

    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(failed));
    this.isProcessing = false;
  }

  async getPendingCount(): Promise<number> {
    const queue = await this.getQueue();
    return queue.length;
  }
}

export const offlineQueue = new OfflineQueue();

// Auto-process queue when connection is restored
NetInfo.addEventListener((state) => {
  if (state.isConnected) {
    offlineQueue.processQueue();
  }
});
```

### 7.2 Optimistic Updates

```typescript
// Example: Optimistic order cancellation
export function useCancelOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (orderId: string) => customerApi.cancelOrder(orderId),
    
    // Optimistically update before server response
    onMutate: async (orderId) => {
      await queryClient.cancelQueries({ queryKey: ['customer', 'orders'] });
      
      const previousOrders = queryClient.getQueryData(['customer', 'orders']);
      
      // Optimistically update the order status
      queryClient.setQueryData(['customer', 'orders'], (old: any[]) =>
        old?.map((order) =>
          order.id === orderId
            ? { ...order, status: 'cancelled_by_customer' }
            : order
        )
      );
      
      return { previousOrders };
    },
    
    // Rollback on error
    onError: (err, orderId, context) => {
      queryClient.setQueryData(['customer', 'orders'], context?.previousOrders);
    },
    
    // Refetch after success or error
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['customer', 'orders'] });
    },
  });
}
```

---

## 8. Screen Implementation Guide

### 8.1 Customer Home Screen (Vendor Discovery)

```typescript
// app/(auth)/customer/index.tsx
import { useState, useCallback } from 'react';
import { 
  View, 
  Text, 
  FlatList, 
  RefreshControl,
  TextInput,
  StyleSheet 
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { customerApi } from '@/lib/api/customer';
import { VendorCard } from '@/components/customer/VendorCard';
import { DefaultVendorCard } from '@/components/customer/DefaultVendorCard';
import { LoadingScreen } from '@/components/shared/LoadingScreen';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function CustomerHomeScreen() {
  const [pincode, setPincode] = useState('');
  const [searchTrigger, setSearchTrigger] = useState('');

  const { data: defaultVendor, isLoading: loadingDefault } = useQuery({
    queryKey: ['customer', 'default-vendor'],
    queryFn: customerApi.getDefaultVendor,
  });

  const { data: lockStatus } = useQuery({
    queryKey: ['customer', 'vendor-lock-status'],
    queryFn: customerApi.getVendorLockStatus,
  });

  const { 
    data: vendors = [], 
    isLoading: loadingVendors,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['customer', 'vendors', searchTrigger],
    queryFn: () => customerApi.getVendors(searchTrigger || undefined),
    enabled: !!searchTrigger,
  });

  const handleSearch = useCallback(() => {
    if (pincode.trim()) {
      setSearchTrigger(pincode.trim());
    }
  }, [pincode]);

  const renderHeader = () => (
    <View style={styles.header}>
      <Text style={styles.title}>Find Vendors</Text>
      
      {/* Default Vendor Card */}
      {defaultVendor && (
        <DefaultVendorCard 
          vendor={defaultVendor} 
          lockStatus={lockStatus} 
        />
      )}

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Enter pincode (e.g., 110001)"
          placeholderTextColor="#666"
          value={pincode}
          onChangeText={setPincode}
          onSubmitEditing={handleSearch}
          keyboardType="numeric"
          maxLength={6}
        />
        <Button title="Search" onPress={handleSearch} />
      </View>
    </View>
  );

  if (loadingDefault) {
    return <LoadingScreen />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={vendors}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <VendorCard vendor={item} />}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={
          searchTrigger && !loadingVendors ? (
            <Text style={styles.emptyText}>
              No vendors found for this pincode
            </Text>
          ) : null
        }
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor="#22c55e"
          />
        }
        contentContainerStyle={styles.listContent}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  header: {
    padding: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 16,
  },
  searchContainer: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 16,
    color: '#fff',
    fontSize: 16,
  },
  listContent: {
    paddingBottom: 100,
  },
  emptyText: {
    color: '#666',
    textAlign: 'center',
    marginTop: 32,
  },
});
```

---

## 9. Performance Optimization

### 9.1 List Performance

```typescript
// Use FlashList for better performance with large lists
import { FlashList } from '@shopify/flash-list';

<FlashList
  data={orders}
  renderItem={renderOrder}
  estimatedItemSize={120}  // Estimated row height
  keyExtractor={(item) => item.id}
/>
```

### 9.2 Image Optimization

```typescript
// Use expo-image for optimized image loading
import { Image } from 'expo-image';

<Image
  source={{ uri: imageUrl }}
  style={styles.image}
  contentFit="cover"
  placeholder={blurhash}
  transition={200}
/>
```

### 9.3 Memoization

```typescript
// Memoize expensive components
const MemoizedVendorCard = React.memo(VendorCard, (prev, next) => {
  return prev.vendor.id === next.vendor.id;
});

// Memoize callbacks with useCallback
const handlePress = useCallback(() => {
  // handler logic
}, [dependencies]);
```

---

## 10. Testing Strategy

### 10.1 Test Structure

```
/__tests__/
├── components/
│   ├── VendorCard.test.tsx
│   └── OrderCard.test.tsx
├── hooks/
│   ├── useAuth.test.ts
│   └── useCart.test.ts
├── api/
│   └── customer.test.ts
└── screens/
    └── CustomerHome.test.tsx
```

### 10.2 Example Component Test

```typescript
// __tests__/components/VendorCard.test.tsx
import { render, fireEvent } from '@testing-library/react-native';
import { VendorCard } from '@/components/customer/VendorCard';

const mockVendor = {
  id: 'vendor-1',
  business_name: 'Test Kitchen',
  address: '123 Test St',
  service_areas: ['110001'],
  is_active: true,
  availability: {
    today: { lunch: true, dinner: true },
    tomorrow: { lunch: true, dinner: true },
  },
};

describe('VendorCard', () => {
  it('renders vendor name correctly', () => {
    const { getByText } = render(<VendorCard vendor={mockVendor} />);
    expect(getByText('Test Kitchen')).toBeTruthy();
  });

  it('calls onPress when pressed', () => {
    const onPress = jest.fn();
    const { getByTestId } = render(
      <VendorCard vendor={mockVendor} onPress={onPress} />
    );
    fireEvent.press(getByTestId('vendor-card'));
    expect(onPress).toHaveBeenCalledWith(mockVendor);
  });
});
```

---

## Quick Reference: Web to Mobile Migration

| Web (Next.js) | Mobile (Expo) |
|---------------|---------------|
| `localStorage` | `AsyncStorage` |
| `useRouter()` | `useRouter()` from expo-router |
| `next/navigation` | `expo-router` |
| `document.visibilityState` | `AppState.currentState` |
| Service Worker | `expo-notifications` |
| SSE (EventSource) | Polling + Push Notifications |
| Clerk React SDK | `@clerk/clerk-expo` |
| Tailwind CSS | StyleSheet + NativeWind (optional) |
| Shadcn UI | Custom components or UI library |

---

*Last Updated: January 10, 2026*
