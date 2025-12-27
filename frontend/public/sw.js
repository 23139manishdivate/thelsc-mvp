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

  // Skip caching for unsupported schemes
  if (!isCacheableRequest(event.request)) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Only cache successful, valid responses
        if (!response || response.status !== 200 || response.type === 'opaque') {
          return response;
        }

        // Network request succeeded - clone and cache the response
        const responseToCache = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          if (isCacheableRequest(event.request)) {
            cache.put(event.request, responseToCache);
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