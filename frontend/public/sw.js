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

// Helper function to check if a URL is cacheable
function isCacheableRequest(request) {
  const url = new URL(request.url);
  // Only cache http and https requests, skip chrome-extension, data, blob, etc.
  return url.protocol === 'http:' || url.protocol === 'https:';
}

// Fetch event: network-first strategy with cache fallback
self.addEventListener('fetch', (event) => {
  // Only handle GET requests
  if (event.request.method !== 'GET') {
    return;
  }

  // Skip caching for unsupported schemes (chrome-extension, data, blob, etc.)
  if (!isCacheableRequest(event.request)) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Only cache successful responses
        if (!response || response.status !== 200 || response.type === 'opaque') {
          return response;
        }

        // Network request succeeded - clone and cache the response
        const responseToCache = response.clone();
        // Cache asynchronously to avoid blocking the response
        caches.open(CACHE_NAME).then((cache) => {
          // Double-check the request is cacheable before putting in cache
          if (isCacheableRequest(event.request)) {
            cache.put(event.request, responseToCache).catch((err) => {
              // Silently fail if caching fails (e.g., quota exceeded)
              console.warn('[SW] Failed to cache request:', event.request.url, err);
            });
          }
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

// Push notification handler
self.addEventListener('push', (event) => {
  console.log('[SW] Push notification received');
  
  let data = {};
  
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      console.error('[SW] Failed to parse push data:', e);
      data = { body: event.data.text() };
    }
  }
  
  const title = data.title || 'The LSC';
  const options = {
    body: data.body || data.message || 'You have a new notification',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    vibrate: [100, 50, 100],
    tag: data.tag || 'default',
    renotify: true,
    requireInteraction: data.is_critical || false,
    data: {
      url: data.url || '/',
      notificationId: data.notification_id,
      type: data.type,
    },
    actions: data.actions || [],
  };
  
  event.waitUntil(self.registration.showNotification(title, options));
});

// Notification click handler
self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Notification clicked');
  event.notification.close();
  
  const data = event.notification.data || {};
  let urlToOpen = data.url || '/';
  
  // Route to appropriate page based on notification type
  if (data.type) {
    switch (data.type) {
      case 'new_order':
      case 'order_cancelled_by_customer':
        urlToOpen = '/vendor';
        break;
      case 'order_accepted':
      case 'order_delivered':
      case 'order_cancelled_by_vendor':
        urlToOpen = '/customer/orders';
        break;
      case 'vendor_unavailable_lunch':
      case 'vendor_unavailable_dinner':
      case 'vendor_unavailable_full_day':
        urlToOpen = '/customer/orders';
        break;
      default:
        urlToOpen = '/';
    }
  }
  
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Check if there's already a window open
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          // Navigate to the URL if different
          client.navigate(urlToOpen);
          return;
        }
      }
      // Open new window if none exists
      if (clients.openWindow) {
        return clients.openWindow(urlToOpen);
      }
    })
  );
});

// Handle notification close
self.addEventListener('notificationclose', (event) => {
  console.log('[SW] Notification closed');
});


