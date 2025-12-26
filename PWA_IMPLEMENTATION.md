# PWA Implementation Documentation

## Files Created, Modified, or Deleted

### Created Files

- `frontend/app/manifest.ts` - Next.js manifest route using MetadataRoute.Manifest API
- `frontend/app/_components/service-worker-registration.tsx` - Client component for service worker registration
- `frontend/app/offline/page.tsx` - Offline fallback page with Tailwind styling
- `frontend/lib/push-notifications.ts` - Push notification utilities and subscription helpers
- `backend/app/routers/push.py` - FastAPI router for push subscription endpoints
- `frontend/public/icons/icon-192.png` - PWA icon (192x192) - copied from existing favicon
- `frontend/public/icons/icon-512.png` - PWA icon (512x512) - copied from existing favicon
- `frontend/public/icons/README.md` - Documentation for icon requirements

### Modified Files

- `frontend/app/layout.tsx` - Added ServiceWorkerRegistration component, updated manifest reference to `/manifest.webmanifest`
- `frontend/public/sw.js` - Updated with network-first caching strategy and commented push handlers
- `frontend/next.config.ts` - Disabled next-pwa wrapper to avoid conflicts with custom implementation
- `backend/app/main.py` - Registered push router

### Deleted Files

- None

---

## Full Code Snippets

### `app/manifest.ts`

```typescript
import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'The LSC',
    short_name: 'The LSC',
    description: 'Connect with local tiffin vendors for daily meal delivery. Order fresh, homemade meals delivered right to your doorstep.',
    start_url: '/',
    display: 'standalone',
    background_color: '#000000',
    theme_color: '#000000',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
```

### `public/sw.js`

```javascript
// Service Worker for The LSC PWA
// Implements network-first caching strategy with offline fallback

const CACHE_NAME = 'thelsc-v1';
const OFFLINE_PAGE = '/offline';
// Precache essential routes for offline access
const PRECACHE_URLS = ['/', '/offline'];

// Install event: precache essential resources
self.addEventListener('install', (event) => {
  console.log('[SW] Installing service worker...');
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Precaching essential resources');
      return cache.addAll(PRECACHE_URLS);
    })
  );
  // Force activation of new service worker
  self.skipWaiting();
});

// Activate event: clean up old caches
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating service worker...');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('[SW] Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  // Take control of all pages immediately
  return self.clients.claim();
});

// Fetch event: network-first strategy with cache fallback
self.addEventListener('fetch', (event) => {
  // Only handle GET requests
  if (event.request.method !== 'GET') {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Network request succeeded - clone and cache the response
        const responseToCache = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseToCache);
        });
        return response;
      })
      .catch(() => {
        // Network request failed - try cache
        return caches.match(event.request).then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }
          // If no cache match and it's a navigation request, show offline page
          if (event.request.mode === 'navigate') {
            return caches.match(OFFLINE_PAGE);
          }
          // For other requests, return a basic error response
          return new Response('Offline', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'text/plain' },
          });
        });
      })
  );
});

// Push notification handler - FULLY IMPLEMENTED
self.addEventListener('push', (event) => {
  // Parse push payload safely
  let data = {};
  
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      // If JSON parsing fails, try to get text
      data = {
        title: 'The LSC',
        body: event.data.text() || 'You have a new notification',
      };
    }
  }

  // Extract notification details with fallbacks
  const title = data.title || 'The LSC';
  const options = {
    body: data.body || data.message || 'You have a new notification',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: data.tag || data.type || 'default',
    renotify: true,
    requireInteraction: data.is_critical || false,
    data: {
      url: data.url || data.data?.url || '/',
      notification_id: data.notification_id || null,
      type: data.type || 'default',
    },
  };

  // Show the notification
  event.waitUntil(self.registration.showNotification(title, options));
});

// Notification click handler - FULLY IMPLEMENTED
self.addEventListener('notificationclick', (event) => {
  // Close the notification
  event.notification.close();

  // Get the URL to open from notification data
  const notificationData = event.notification.data || {};
  const urlToOpen = notificationData.url || '/';

  // Focus existing window or open new one
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Check if there's already an open window with this URL
      for (const client of clientList) {
        // Check if the client URL matches or is the same origin
        if (client.url === urlToOpen && 'focus' in client) {
          return client.focus();
        }
      }

      // Check if there's any open window we can navigate
      for (const client of clientList) {
        if ('focus' in client && 'navigate' in client) {
          return client.focus().then(() => client.navigate(urlToOpen));
        }
      }

      // No existing window found, open a new one
      if (clients.openWindow) {
        return clients.openWindow(urlToOpen);
      }
    })
  );
});
```

### `app/_components/service-worker-registration.tsx`

```typescript
'use client';

import { useEffect } from 'react';

export function ServiceWorkerRegistration() {
  useEffect(() => {
    // Feature detection: check if service workers are supported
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
                  // New service worker available
                  if (process.env.NODE_ENV === 'development') {
                    console.log('[SW] New service worker available');
                  }
                }
              });
            }
          });
        } catch (error) {
          // Log errors in development only
          if (process.env.NODE_ENV === 'development') {
            console.error('[SW] Service Worker registration failed:', error);
          }
        }
      };

      registerServiceWorker();
    }
  }, []);

  // This component doesn't render anything
  return null;
}
```

### `app/offline/page.tsx`

```typescript
export default function OfflinePage() {
  return (
    <div className="min-h-screen bg-[hsl(var(--background))] flex items-center justify-center p-4">
      <div className="max-w-md w-full text-center space-y-6">
        {/* Icon/Illustration */}
        <div className="flex justify-center">
          <div className="w-24 h-24 rounded-full bg-gradient-to-br from-emerald-500 to-amber-500 flex items-center justify-center">
            <svg
              className="w-12 h-12 text-white"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M18.364 5.636a9 9 0 010 12.728m0 0l-2.829-2.829m2.829 2.829L21 21M15.536 8.464a5 5 0 010 7.072m0 0l-2.829-2.829m-4.243 2.829a4.978 4.978 0 01-1.414-2.83m-1.414 5.658a9 9 0 01-2.167-9.238m7.824 2.167a1 1 0 111.414 1.414m-1.414-1.414L3 3m8.293 8.293l1.414 1.414"
              />
            </svg>
          </div>
        </div>

        {/* Heading */}
        <h1 className="text-3xl font-bold text-[hsl(var(--foreground))] font-display">
          You're Offline
        </h1>

        {/* Description */}
        <p className="text-lg text-[hsl(var(--muted-foreground))]">
          It looks like you've lost your internet connection. Don't worry, you can still browse
          previously visited pages.
        </p>

        {/* Action Button */}
        <div className="pt-4">
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center rounded-lg bg-gradient-to-r from-emerald-500 to-amber-500 px-6 py-3 text-sm font-semibold text-white shadow-lg transition-all hover:shadow-xl hover:scale-105 active:scale-95"
          >
            Try Again
          </button>
        </div>

        {/* Additional Info */}
        <p className="text-sm text-[hsl(var(--muted-foreground))] pt-4">
          Check your network connection and try refreshing the page.
        </p>
      </div>
    </div>
  );
}
```

### `lib/push-notifications.ts`

```typescript
/**
 * Push Notification Utilities
 * Handles requesting notification permission and subscribing to push notifications
 */

export interface PushSubscriptionData {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

/**
 * Request notification permission from the user
 * @returns Promise resolving to the permission status ('granted', 'denied', or 'default')
 */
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

/**
 * Subscribe to push notifications using the service worker registration
 * @param registration - Service worker registration object
 * @returns Promise resolving to the push subscription object, or null if subscription fails
 */
export async function subscribeToPushNotifications(
  registration: ServiceWorkerRegistration
): Promise<PushSubscription | null> {
  try {
    // Check if push manager is available
    if (!registration.pushManager) {
      throw new Error('Push messaging is not supported');
    }

    // TODO: Add VAPID public key here
    // The VAPID public key should be obtained from your backend
    // Example: const vapidPublicKey = 'YOUR_VAPID_PUBLIC_KEY';
    const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

    if (!vapidPublicKey) {
      console.warn(
        '[Push] VAPID public key not configured. Set NEXT_PUBLIC_VAPID_PUBLIC_KEY environment variable.'
      );
      return null;
    }

    // Convert VAPID key to Uint8Array
    const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);

    // Subscribe to push notifications
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey,
    });

    return subscription;
  } catch (error) {
    console.error('[Push] Error subscribing to push notifications:', error);
    return null;
  }
}

/**
 * Convert a base64 URL-safe string to a Uint8Array
 * Used for converting VAPID public key
 */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Get the current push subscription
 * @param registration - Service worker registration object
 * @returns Promise resolving to the current push subscription, or null if not subscribed
 */
export async function getPushSubscription(
  registration: ServiceWorkerRegistration
): Promise<PushSubscription | null> {
  try {
    if (!registration.pushManager) {
      return null;
    }

    return await registration.pushManager.getSubscription();
  } catch (error) {
    console.error('[Push] Error getting push subscription:', error);
    return null;
  }
}

/**
 * Unsubscribe from push notifications
 * @param registration - Service worker registration object
 * @returns Promise resolving to true if unsubscribed successfully, false otherwise
 */
export async function unsubscribeFromPushNotifications(
  registration: ServiceWorkerRegistration
): Promise<boolean> {
  try {
    if (!registration.pushManager) {
      return false;
    }

    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      await subscription.unsubscribe();
      return true;
    }
    return false;
  } catch (error) {
    console.error('[Push] Error unsubscribing from push notifications:', error);
    return false;
  }
}

/**
 * Send push subscription to backend
 * @param subscription - Push subscription object
 * @param apiUrl - Backend API URL (defaults to /api/push/subscribe)
 * @returns Promise resolving to true if sent successfully, false otherwise
 */
export async function sendSubscriptionToBackend(
  subscription: PushSubscription,
  apiUrl: string = '/api/push/subscribe'
): Promise<boolean> {
  try {
    const subscriptionData: PushSubscriptionData = {
      endpoint: subscription.endpoint,
      keys: {
        p256dh: arrayBufferToBase64(subscription.getKey('p256dh')!),
        auth: arrayBufferToBase64(subscription.getKey('auth')!),
      },
    };

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(subscriptionData),
    });

    if (!response.ok) {
      throw new Error(`Failed to send subscription: ${response.statusText}`);
    }

    return true;
  } catch (error) {
    console.error('[Push] Error sending subscription to backend:', error);
    return false;
  }
}

/**
 * Convert an ArrayBuffer to a base64 string
 */
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}
```

### Flask/FastAPI Route Stub (`backend/app/routers/push.py`)

```python
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from ..database import get_db
from ..utils.auth import get_current_user
from ..models import User
from pydantic import BaseModel
from typing import Optional

router = APIRouter(
    prefix="/api/push",
    tags=["push"]
)

class PushSubscriptionRequest(BaseModel):
    endpoint: str
    keys: dict
    # Expected structure:
    # {
    #   "endpoint": "https://fcm.googleapis.com/...",
    #   "keys": {
    #     "p256dh": "base64-encoded-key",
    #     "auth": "base64-encoded-key"
    #   }
    # }

class PushSubscriptionResponse(BaseModel):
    message: str
    subscription_id: Optional[str] = None

@router.post("/subscribe", response_model=PushSubscriptionResponse)
async def subscribe_to_push(
    subscription: PushSubscriptionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Store push notification subscription for the current user.
    
    TODO: 
    1. Configure VAPID keys:
       - Generate VAPID keys using: python -m pywebpush generate_vapid_key
       - Store VAPID_PRIVATE_KEY and VAPID_PUBLIC_KEY in environment variables
       - Set NEXT_PUBLIC_VAPID_PUBLIC_KEY in frontend environment
    
    2. Store subscription in Supabase:
       - Create a 'push_subscriptions' table with columns:
         * id (UUID, primary key)
         * user_id (UUID, foreign key to users)
         * endpoint (text)
         * p256dh_key (text)
         * auth_key (text)
         * created_at (timestamp)
         * updated_at (timestamp)
       - Insert subscription data for current_user.id
    
    3. Implement push sending logic:
       - Use pywebpush library to send push notifications
       - Example:
         from pywebpush import webpush, WebPushException
         webpush(
             subscription_info={
                 "endpoint": subscription.endpoint,
                 "keys": subscription.keys
             },
             data=json.dumps({"title": "New Order", "body": "You have a new order"}),
             vapid_private_key=VAPID_PRIVATE_KEY,
             vapid_claims={"sub": "mailto:your-email@example.com"}
         )
    """
    try:
        # TODO: Store subscription in Supabase
        # (Implementation details in comments above)
        
        # For now, return success without storing
        return PushSubscriptionResponse(
            message="Subscription received successfully. TODO: Implement database storage.",
            subscription_id=None
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to store push subscription: {str(e)}"
        )
```

---

## Caching Strategy Explanation

### Network-First, Cache Fallback Strategy

The service worker implements a **network-first, cache fallback** strategy for all GET requests:

1. **Primary Flow (Network Available)**:
   - Service worker attempts to fetch the resource from the network
   - If successful, the response is:
     - Returned to the client immediately
     - Cloned and stored in the cache for future offline use
   - This ensures users always get fresh content when online

2. **Fallback Flow (Network Unavailable)**:
   - If the network request fails, the service worker checks the cache
   - If a cached version exists, it's returned immediately
   - For navigation requests (page loads), if no cache match is found, the offline page (`/offline`) is shown
   - For other requests (API calls, images, etc.), a 503 Service Unavailable response is returned

3. **Runtime Behavior**:
   - **Install Event**: Precaches essential routes (`/` and `/offline`) during service worker installation
   - **Activate Event**: Cleans up old cache versions when a new service worker activates
   - **Fetch Event**: Intercepts all GET requests and applies the network-first strategy
   - **Cache Updates**: Cache is updated on every successful network request, keeping cached content relatively fresh

4. **Benefits**:
   - Fast offline access to previously visited pages
   - Always serves fresh content when online
   - Graceful degradation when offline
   - Automatic cache updates without manual intervention

---

## DevTools and Lighthouse Verification Steps

### Chrome DevTools - Application Tab

1. **Verify Manifest**:
   - Open Chrome DevTools (F12)
   - Go to **Application** tab
   - Click **Manifest** in the left sidebar
   - Verify:
     - Manifest is valid (no errors shown)
     - App name: "The LSC"
     - Icons are loaded correctly
     - Theme color: #000000
     - Display mode: standalone

2. **Verify Service Worker**:
   - In **Application** tab, click **Service Workers** in the left sidebar
   - Verify:
     - Service worker is registered and shows status "activated and is running"
     - Source: `/sw.js`
     - Scope: `/`
   - Check console for `[SW]` logs (in development mode)

3. **Verify Cache Storage**:
   - In **Application** tab, click **Cache Storage** in the left sidebar
   - Verify cache named `thelsc-v1` exists
   - Click on the cache to see cached resources
   - Should contain `/` and `/offline` at minimum

### Lighthouse PWA Audit

1. **Run Lighthouse**:
   - Open Chrome DevTools (F12)
   - Go to **Lighthouse** tab
   - Select **Progressive Web App** category
   - Click **Generate report**

2. **Expected Results**:
   - ✅ Installable (if all criteria met)
   - ✅ Offline support
   - ✅ Service worker registered
   - ✅ Manifest valid
   - ✅ Icons provided

3. **Common Issues to Check**:
   - If "Installable" fails, check:
     - Manifest is valid
     - Icons are provided (192x192 and 512x512)
     - Service worker is registered
     - Site is served over HTTPS (required for production)
   - If "Offline support" fails, verify service worker is caching routes

### Testing Installability Locally

1. **Local Testing**:

   ```bash
   # Start development server
   cd frontend
   npm run dev
   ```

2. **Test Install Prompt**:
   - Open `http://localhost:3000` in Chrome
   - Look for install icon in address bar (or Chrome menu)
   - Click to install
   - App should install as standalone PWA

3. **Verify Installation**:
   - Check if app appears in installed apps
   - Launch installed app
   - Should open in standalone window (no browser UI)

### Testing Offline Fallback

1. **Enable Offline Mode in DevTools**:
   - Open Chrome DevTools (F12)
   - Go to **Network** tab
   - Check **Offline** checkbox
   - Refresh the page

2. **Expected Behavior**:
   - Previously visited pages should load from cache
   - New navigation should show `/offline` page
   - API calls should fail gracefully

3. **Test on Production**:
   - Deploy to Vercel
   - Visit the site and browse a few pages
   - Disable network connection (airplane mode or network tab)
   - Navigate to a previously visited page - should load from cache
   - Navigate to a new page - should show offline page

---

## VAPID Keys Setup and Push Notification Configuration

### Step 1: Generate VAPID Keys

1. **Install pywebpush** (if not already installed):

   ```bash
   pip install pywebpush
   ```

2. **Generate VAPID Keys**:

   ```bash
   python -m pywebpush generate_vapid_key
   ```

   This will output:

   ```text
   Public Key: <your-public-key>
   Private Key: <your-private-key>
   ```

### Step 2: Configure Environment Variables

1. **Backend (Render)**:
   - Add to Render environment variables:
     - `VAPID_PRIVATE_KEY`: Your private key
     - `VAPID_PUBLIC_KEY`: Your public key
     - `VAPID_EMAIL`: Your email (used in VAPID claims)

2. **Frontend (Vercel)**:
   - Add to Vercel environment variables:
     - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`: Your public key (same as backend)

### Step 3: Update Backend Push Router

1. **Install Dependencies**:

   ```bash
   cd backend
   pip install pywebpush
   ```

2. **Update `backend/app/routers/push.py`**:
   - Uncomment and implement the TODO sections
   - Add VAPID key retrieval from environment
   - Implement Supabase storage for subscriptions
   - Add push sending logic

3. **Create Supabase Table**:

   ```sql
   CREATE TABLE push_subscriptions (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     user_id UUID NOT NULL REFERENCES users(id),
     endpoint TEXT NOT NULL,
     p256dh_key TEXT NOT NULL,
     auth_key TEXT NOT NULL,
     created_at TIMESTAMP DEFAULT NOW(),
     updated_at TIMESTAMP DEFAULT NOW(),
     UNIQUE(user_id, endpoint)
   );
   ```

### Step 4: Update Service Worker

1. **Uncomment Push Handlers** in `public/sw.js`:
   - Uncomment the `push` event handler
   - Uncomment the `notificationclick` event handler
   - Implement notification display logic

### Step 5: Test Push Notifications

1. **Subscribe from Frontend**:

   ```typescript
   import { 
     requestNotificationPermission, 
     subscribeToPushNotifications,
     sendSubscriptionToBackend 
   } from '@/lib/push-notifications';

   // In your component
   const handleSubscribe = async () => {
     const permission = await requestNotificationPermission();
     if (permission === 'granted') {
       const registration = await navigator.serviceWorker.ready;
       const subscription = await subscribeToPushNotifications(registration);
       if (subscription) {
         await sendSubscriptionToBackend(subscription);
       }
     }
   };
   ```

2. **Send Test Push**:
   - Use a tool like [web-push-codelab](https://web-push-codelab.glitch.me/) or
   - Create a test endpoint in your backend to send push notifications
   - Send a test notification to verify end-to-end flow

---

## Platform Caveats

### iOS Limitations

1. **PWA Installation**:
   - iOS Safari supports PWAs, but installation is less prominent
   - Users must use "Add to Home Screen" from Safari share menu
   - No install prompt like Chrome/Edge

2. **Push Notifications**:
   - **iOS does NOT support web push notifications** for PWAs
   - iOS 16.4+ added support for web push, but only for web apps added to home screen
   - Limited to Safari on iOS, not other browsers
   - Requires user to explicitly add to home screen first
   - Notifications work differently than Android/Desktop

3. **Service Worker**:
   - Service workers work on iOS Safari
   - Offline functionality works as expected
   - Cache API is supported

4. **Best Practices for iOS**:
   - Provide clear instructions for "Add to Home Screen"
   - Don't rely on push notifications for iOS users
   - Consider alternative notification methods (email, in-app notifications)

### Android Limitations

1. **Chrome on Android**:
   - Full PWA support
   - Push notifications work well
   - Install prompts appear automatically

2. **Other Android Browsers**:
   - Firefox, Samsung Internet support PWAs
   - Push notification support varies

### Desktop Limitations

1. **Chrome/Edge**:
   - Full PWA support
   - Install prompts work well
   - Push notifications work

2. **Firefox**:
   - PWA support is limited
   - No install prompt
   - Push notifications work

3. **Safari (macOS)**:
   - Limited PWA support
   - No install prompt
   - Push notifications not supported

---

## Remaining TODOs

1. **Icons**: Icons have been copied from existing favicon, but should be verified/optimized for PWA use
2. **VAPID Keys**: Generate and configure VAPID keys for push notifications
3. **Supabase Table**: Create `push_subscriptions` table in Supabase
4. **Push Implementation**: Complete push notification sending logic in backend
5. **Service Worker Push Handlers**: Uncomment and implement push/notificationclick handlers in `sw.js`
6. **Testing**: Test installability and offline functionality on production
7. **next-pwa Cleanup**: Consider removing `next-pwa` dependency if not needed elsewhere

---

## Quick Verification Checklist

- [ ] Manifest accessible at `/manifest.webmanifest`
- [ ] Service worker registered in DevTools Application tab
- [ ] Cache storage shows `thelsc-v1` cache
- [ ] Offline page accessible at `/offline`
- [ ] Lighthouse PWA audit passes
- [ ] Install prompt appears (Chrome/Edge)
- [ ] Offline mode works (test in DevTools Network tab)
- [ ] Icons display correctly in manifest
- [ ] App installs and launches in standalone mode












