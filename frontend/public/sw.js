// Service Worker for The LSC PWA
// Enhanced implementation with background sync, periodic sync, robust notification handling,
// rich notifications, notification grouping, offline order queue, analytics tracking,
// and Firebase Cloud Messaging for background push notifications

// =============================================================================
// IMPORTANT: Event handler registration order
// =============================================================================
// Our push/notificationclick handlers MUST be registered BEFORE Firebase's SDK
// loads, because Firebase's messaging SDK adds its own push listener that
// intercepts ALL push events. If Firebase's handler fires first, it calls
// event.waitUntil(Promise.resolve()) for non-FCM messages, which causes
// showNotification() in our handler to be silently dropped by the browser.
//
// Firebase is initialized at the BOTTOM of this file, AFTER our handlers.
// =============================================================================

const CACHE_NAME = 'thelsc-v8';
const OFFLINE_PAGE = '/offline';

// Extended precache list for better offline experience
const PRECACHE_URLS = [
  '/',
  '/offline',
  '/customer',
  '/customer/orders',
  '/vendor',
  '/login',
  '/register',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

// API endpoints that should NOT be cached (always network)
const NO_CACHE_PATTERNS = [
  '/api/',
  '/auth/',
  '/notifications/',
  '/push/',
  '/vendor/orders',
  '/customer/orders',
];

// Notification queue for offline scenarios
let notificationQueue = [];

// Install event: precache essential resources
self.addEventListener('install', (event) => {
  console.log('[SW] Installing service worker v8...');
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Precaching essential resources');
      // Use addAll with error handling for each URL
      return Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          cache.add(url).catch((err) => {
            console.warn(`[SW] Failed to cache ${url}:`, err.message);
          })
        )
      );
    })
  );
  // Force activation of new service worker
  self.skipWaiting();
});

// Activate event: clean up old caches
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating service worker v8...');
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

// Helper: Check if request should bypass cache
function shouldBypassCache(request) {
  const url = new URL(request.url);
  return NO_CACHE_PATTERNS.some((pattern) => url.pathname.includes(pattern));
}

// Fetch event: network-first strategy with cache fallback
self.addEventListener('fetch', (event) => {
  // Only handle GET requests
  if (event.request.method !== 'GET') {
    return;
  }

  // Skip non-http(s) requests (chrome-extension, moz-extension, etc.)
  const requestUrl = new URL(event.request.url);
  if (!requestUrl.protocol.startsWith('http')) {
    return;
  }

  // Skip caching for API and auth requests
  if (shouldBypassCache(event.request)) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Network request succeeded - clone and cache the response
        // Only cache successful responses with http(s) URLs
        if (response.status === 200 && requestUrl.protocol.startsWith('http')) {
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            // Double-check the URL is cacheable before putting
            try {
              cache.put(event.request, responseToCache);
            } catch (e) {
              console.warn('[SW] Failed to cache:', event.request.url, e);
            }
          }).catch((e) => {
            console.warn('[SW] Cache open failed:', e);
          });
        }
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

// Push notification handler - Enhanced with rich content support
self.addEventListener('push', (event) => {
  console.log('[SW] Push notification received');
  console.log('[SW] Notification.permission:', Notification.permission);

  // Parse push payload safely
  let data = {};

  if (event.data) {
    try {
      data = event.data.json();
      console.log('[SW] Push data parsed:', JSON.stringify(data));
    } catch (e) {
      // If JSON parsing fails, try to get text
      const textData = event.data.text();
      console.log('[SW] Push data (text fallback):', textData);
      data = {
        title: 'The LSC',
        body: textData || 'You have a new notification',
      };
    }
  } else {
    console.log('[SW] Push event has no data, using defaults');
  }

  // Extract notification details with fallbacks
  const title = data.title || 'The LSC';
  const isCritical =
    data.is_critical ||
    data.type === 'new_order' ||
    data.type === 'order_cancelled_by_vendor' ||
    data.type?.includes('vendor_unavailable');

  // Get appropriate image based on notification type
  const getNotificationImage = (type) => {
    // Could point to actual product/vendor images in production
    switch (type) {
      case 'new_order':
        return data.data?.image || '/icons/order-new.png';
      case 'order_accepted':
        return data.data?.image || '/icons/order-accepted.png';
      case 'order_delivered':
        return data.data?.image || '/icons/order-delivered.png';
      case 'order_cancelled_by_vendor':
      case 'order_cancelled_by_customer':
        return data.data?.image || '/icons/order-cancelled.png';
      default:
        return null; // No image for generic notifications
    }
  };

  // Get notification badge icon based on type
  const getBadgeIcon = (type) => {
    if (type?.includes('order')) {
      return '/icons/badge-order.png';
    }
    return '/icons/icon-192.png';
  };

  // Build notification options with rich content
  const options = {
    body: data.body || data.message || 'You have a new notification',
    icon: '/icons/icon-192.png',
    badge: getBadgeIcon(data.type),
    tag: data.tag || data.type || 'default-' + Date.now(),
    renotify: true,
    requireInteraction: isCritical,
    silent: false,
    vibrate: isCritical ? [200, 100, 200, 100, 200] : [200, 100, 200],
    data: {
      url: data.url || data.data?.url || '/',
      notification_id: data.notification_id || null,
      type: data.type || 'default',
      timestamp: Date.now(),
    },
    // Action buttons for interactive notifications
    // Use backend-provided actions if available
    actions: getNotificationActions(data.type, data.actions),
  };

  // Add image if available (for rich notifications)
  const image = getNotificationImage(data.type);
  if (image) {
    options.image = image;
  }

  // Add additional context for order notifications
  if (data.data?.total_amount) {
    options.body += ` (₹${data.data.total_amount})`;
  }
  if (data.data?.customer_name && data.type === 'new_order') {
    options.body = `${data.data.customer_name}: ${options.body}`;
  }

  console.log('[SW] About to call showNotification with title:', title);
  console.log('[SW] Notification options:', JSON.stringify(options));

  // Show the notification
  event.waitUntil(
    (async () => {
      try {
        // Show individual notification (skip grouping for reliability)
        await self.registration.showNotification(title, options);
        console.log('[SW] ✅ showNotification() resolved successfully!');

        // Also notify connected clients that push was processed
        const clients = await self.clients.matchAll({ type: 'window' });
        clients.forEach(client => {
          client.postMessage({
            type: 'PUSH_RECEIVED_DEBUG',
            title: title,
            body: options.body,
            timestamp: Date.now(),
          });
        });

      } catch (showError) {
        console.error('[SW] ❌ showNotification() FAILED:', showError);
      }

      // Update badge count if supported
      try {
        if ('setAppBadge' in navigator) {
          updateAppBadge();
        }
      } catch (badgeError) {
        // Non-fatal
      }
    })()
  );
});

// Get human-readable label for notification type grouping
function getNotificationTypeLabel(type) {
  switch (type) {
    case 'new_order':
      return 'order';
    case 'order_accepted':
    case 'order_delivered':
    case 'order_cancelled_by_vendor':
    case 'order_cancelled_by_customer':
      return 'order update';
    default:
      return '';
  }
}

// Get action buttons based on notification type
// Uses backend-provided actions if available, otherwise falls back to defaults
function getNotificationActions(type, backendActions = null) {
  // Use backend-provided actions if available
  if (backendActions && Array.isArray(backendActions) && backendActions.length > 0) {
    return backendActions.map(a => ({
      action: a.action,
      title: a.title,
      icon: '/icons/icon-192.png'
    }));
  }

  // Default actions based on type
  switch (type) {
    case 'new_order':
      return [
        { action: 'view', title: '📋 View Order', icon: '/icons/icon-192.png' },
        { action: 'accept', title: '✅ Quick Accept' },
      ];
    case 'order_accepted':
    case 'order_delivered':
      return [
        { action: 'view', title: '📋 View Details', icon: '/icons/icon-192.png' },
        { action: 'snooze', title: '⏰ Remind Me' },
      ];
    case 'order_cancelled_by_vendor':
    case 'order_cancelled_by_customer':
      return [
        { action: 'view', title: '📋 View Details', icon: '/icons/icon-192.png' },
        { action: 'contact', title: '📞 Contact' },
      ];
    case 'vendor_unavailable_lunch':
    case 'vendor_unavailable_dinner':
    case 'vendor_unavailable_full_day':
      return [
        { action: 'view', title: '🔄 Find Alternative', icon: '/icons/icon-192.png' },
        { action: 'dismiss', title: 'Dismiss' },
      ];
    case 'system_announcement':
      return [
        { action: 'view', title: '📖 Read More', icon: '/icons/icon-192.png' },
        { action: 'snooze', title: '⏰ Later' },
      ];
    default:
      return [
        { action: 'view', title: 'View', icon: '/icons/icon-192.png' },
        { action: 'snooze', title: '⏰ Remind Me Later' },
      ];
  }
}

// Update app badge with unread count
async function updateAppBadge() {
  try {
    // Try to get all clients and ask them for unread count
    const clients = await self.clients.matchAll({ type: 'window' });
    if (clients.length > 0) {
      // Request unread count from main app
      clients[0].postMessage({ type: 'GET_UNREAD_COUNT' });
    }
  } catch (error) {
    console.warn('[SW] Could not update app badge:', error);
  }
}

// Notification click handler - Enhanced implementation
self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Notification clicked:', event.action);

  // Close the notification
  event.notification.close();

  // Get the URL to open from notification data
  const notificationData = event.notification.data || {};
  let urlToOpen = notificationData.url || '/';

  // Handle action buttons
  if (event.action === 'dismiss') {
    // Just close, track dismissal, don't navigate
    trackNotificationEvent('dismissed', notificationData);
    return;
  }

  if (event.action === 'snooze') {
    // Snooze notification - remind in 30 minutes
    event.waitUntil(handleSnoozeAction(notificationData));
    return;
  }

  if (event.action === 'accept') {
    // Quick accept order action
    event.waitUntil(handleQuickAcceptAction(notificationData, urlToOpen));
    return;
  }

  if (event.action === 'contact') {
    // Navigate to contact/support page
    urlToOpen = '/support';
  }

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

  // Mark notification as read via API (best effort)
  if (notificationData.notification_id) {
    markNotificationAsRead(notificationData.notification_id);

    // Track click for analytics
    trackNotificationClick(notificationData.notification_id, notificationData.type);
  }
});

// Notification close handler (for analytics)
self.addEventListener('notificationclose', (event) => {
  console.log('[SW] Notification closed without action');

  const notificationData = event.notification.data || {};

  // Track dismissal for analytics
  if (notificationData.notification_id) {
    trackNotificationDismiss(notificationData.notification_id, notificationData.type);
  }
});

// Mark notification as read via API
async function markNotificationAsRead(notificationId) {
  try {
    // Determine backend API URL
    // In production, the API is at the same origin or a configured endpoint
    // In development, the API runs on port 8000
    const apiUrl = self.location.origin.includes('localhost')
      ? 'http://127.0.0.1:8000'
      : self.location.origin;

    // This is a best-effort operation
    await fetch(`${apiUrl}/api/v1/notifications/${notificationId}/read`, {
      method: 'PUT',
      credentials: 'include',
    });
  } catch (error) {
    console.warn('[SW] Could not mark notification as read:', error);
  }
}

// Track notification click for analytics
async function trackNotificationClick(notificationId, notificationType) {
  try {
    const apiUrl = self.location.origin.includes('localhost')
      ? 'http://127.0.0.1:8000'
      : self.location.origin;

    await fetch(`${apiUrl}/realtime/analytics/notification-click?notification_id=${notificationId}&notification_type=${notificationType || 'unknown'}`, {
      method: 'POST',
      credentials: 'include',
    });
    console.log('[SW] Tracked notification click');
  } catch (error) {
    // Analytics is best-effort
    console.debug('[SW] Could not track notification click:', error);
  }
}

// Track notification dismissal for analytics
async function trackNotificationDismiss(notificationId, notificationType) {
  try {
    const apiUrl = self.location.origin.includes('localhost')
      ? 'http://127.0.0.1:8000'
      : self.location.origin;

    await fetch(`${apiUrl}/realtime/analytics/notification-dismiss?notification_id=${notificationId}&notification_type=${notificationType || 'unknown'}`, {
      method: 'POST',
      credentials: 'include',
    });
    console.log('[SW] Tracked notification dismissal');
  } catch (error) {
    // Analytics is best-effort
    console.debug('[SW] Could not track notification dismissal:', error);
  }
}

// Unified notification event tracker
async function trackNotificationEvent(eventType, notificationData) {
  const notificationId = notificationData?.notification_id;
  const notificationType = notificationData?.type;

  if (eventType === 'dismissed') {
    await trackNotificationDismiss(notificationId, notificationType);
  } else if (eventType === 'clicked') {
    await trackNotificationClick(notificationId, notificationType);
  }
}

// Handle snooze action - show notification again later
async function handleSnoozeAction(notificationData) {
  const snoozeMinutes = 30; // Default snooze time
  const snoozeTime = Date.now() + (snoozeMinutes * 60 * 1000);

  console.log(`[SW] Snoozing notification for ${snoozeMinutes} minutes`);

  // Store snoozed notification for later
  const snoozedNotification = {
    ...notificationData,
    snoozeTime: snoozeTime,
    originalTimestamp: notificationData.timestamp,
  };

  try {
    // Use the broadcast channel to tell the app about the snooze
    const clients = await self.clients.matchAll({ type: 'window' });
    if (clients.length > 0) {
      clients[0].postMessage({
        type: 'NOTIFICATION_SNOOZED',
        data: snoozedNotification,
        remindAt: new Date(snoozeTime).toISOString(),
      });
    }

    // Store in pending notifications queue
    await storeSnoozeReminder(snoozedNotification);

    // Show confirmation
    await self.registration.showNotification('⏰ Reminder Set', {
      body: `You'll be reminded in ${snoozeMinutes} minutes`,
      icon: '/icons/icon-192x192.png',
      badge: '/icons/badge-72x72.png',
      tag: 'snooze-confirmation',
      requireInteraction: false,
      silent: true,
    });

  } catch (error) {
    console.error('[SW] Failed to handle snooze:', error);
  }
}

// Store snooze reminder for later delivery
async function storeSnoozeReminder(notification) {
  try {
    // Open IndexedDB
    const db = await openNotificationDB();
    const tx = db.transaction('snoozed_notifications', 'readwrite');
    const store = tx.objectStore('snoozed_notifications');

    await store.add({
      id: notification.notification_id + '_snoozed',
      notification: notification,
      snoozeTime: notification.snoozeTime,
      createdAt: Date.now(),
    });

    await tx.done;
    console.log('[SW] Stored snooze reminder');
  } catch (error) {
    console.warn('[SW] Could not store snooze reminder:', error);
  }
}

// Handle quick accept order action
async function handleQuickAcceptAction(notificationData, fallbackUrl) {
  const orderId = notificationData?.order_id || notificationData?.url?.match(/order[_-]?id[=\/]([a-f0-9-]+)/i)?.[1];

  if (!orderId) {
    console.warn('[SW] No order ID found for quick accept');
    // Fall back to opening the URL
    if (clients.openWindow) {
      await clients.openWindow(fallbackUrl);
    }
    return;
  }

  console.log('[SW] Quick accepting order:', orderId);

  try {
    const apiUrl = self.location.origin.includes('localhost')
      ? 'http://127.0.0.1:8000'
      : self.location.origin;

    const response = await fetch(`${apiUrl}/vendor/orders/${orderId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({ status: 'accepted' }),
    });

    if (response.ok) {
      // Show success notification
      await self.registration.showNotification('✅ Order Accepted!', {
        body: 'The order has been accepted successfully',
        icon: '/icons/icon-192x192.png',
        badge: '/icons/badge-72x72.png',
        tag: 'order-accept-success',
        requireInteraction: false,
      });

      // Notify the app
      const clients = await self.clients.matchAll({ type: 'window' });
      if (clients.length > 0) {
        clients[0].postMessage({
          type: 'ORDER_ACCEPTED',
          orderId: orderId,
        });
      }
    } else {
      // Show error and open the page
      await self.registration.showNotification('Could not accept order', {
        body: 'Please open the app to accept this order',
        icon: '/icons/icon-192x192.png',
        tag: 'order-accept-error',
        data: { url: fallbackUrl },
      });

      if (clients.openWindow) {
        await clients.openWindow(fallbackUrl);
      }
    }
  } catch (error) {
    console.error('[SW] Quick accept failed:', error);

    // Fall back to opening the URL
    if (clients.openWindow) {
      await clients.openWindow(fallbackUrl);
    }
  }
}

// Open IndexedDB for notification storage
function openNotificationDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('thelsc_sw_notifications', 1);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains('snoozed_notifications')) {
        const store = db.createObjectStore('snoozed_notifications', { keyPath: 'id' });
        store.createIndex('snoozeTime', 'snoozeTime', { unique: false });
      }
    };
  });
}

// Background sync handler - for queued notifications and offline actions
self.addEventListener('sync', (event) => {
  console.log('[SW] Background sync event:', event.tag);

  if (event.tag === 'notification-sync') {
    event.waitUntil(syncNotifications());
  }

  if (event.tag === 'order-sync') {
    event.waitUntil(syncPendingOrdersFromIndexedDB());
  }
});

// Sync queued notifications when back online
async function syncNotifications() {
  console.log('[SW] Syncing notifications...');
  try {
    // Notify all clients to refresh notifications
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach((client) => {
      client.postMessage({ type: 'SYNC_NOTIFICATIONS' });
    });
  } catch (error) {
    console.error('[SW] Failed to sync notifications:', error);
  }
}

// Sync pending orders from IndexedDB when back online
async function syncPendingOrdersFromIndexedDB() {
  console.log('[SW] Syncing pending orders from IndexedDB...');

  try {
    // Open IndexedDB
    const db = await openIndexedDB();
    if (!db) {
      console.log('[SW] IndexedDB not available, delegating to client');
      return syncPendingOrdersViaClient();
    }

    // Get all pending orders
    const pendingOrders = await getAllPendingOrders(db);
    console.log(`[SW] Found ${pendingOrders.length} pending orders`);

    if (pendingOrders.length === 0) {
      return;
    }

    // Sync each order
    for (const order of pendingOrders) {
      try {
        const success = await submitOrderToServer(order);
        if (success) {
          await removePendingOrder(db, order.id);
          console.log(`[SW] Synced order: ${order.id}`);

          // Show success notification
          await self.registration.showNotification('Order Synced', {
            body: `Your offline order has been successfully submitted.`,
            icon: '/icons/icon-192.png',
            tag: 'order-sync-success',
          });
        } else {
          // Increment retry count
          await updateOrderRetryCount(db, order.id, order.retryCount + 1, 'Server rejected order');
        }
      } catch (error) {
        console.error(`[SW] Failed to sync order ${order.id}:`, error);
        await updateOrderRetryCount(db, order.id, order.retryCount + 1, error.message);
      }
    }

    db.close();

  } catch (error) {
    console.error('[SW] Background sync failed:', error);
    // Fallback to client-side sync
    await syncPendingOrdersViaClient();
  }
}

// Open IndexedDB from service worker
function openIndexedDB() {
  return new Promise((resolve) => {
    const request = indexedDB.open('thelsc_offline', 1);
    request.onerror = () => resolve(null);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('pending_orders')) {
        db.createObjectStore('pending_orders', { keyPath: 'id' });
      }
    };
  });
}

// Get all pending orders from IndexedDB
function getAllPendingOrders(db) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['pending_orders'], 'readonly');
    const store = transaction.objectStore('pending_orders');
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

// Remove a pending order after successful sync
function removePendingOrder(db, orderId) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['pending_orders'], 'readwrite');
    const store = transaction.objectStore('pending_orders');
    const request = store.delete(orderId);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

// Update order retry count
function updateOrderRetryCount(db, orderId, retryCount, lastError) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['pending_orders'], 'readwrite');
    const store = transaction.objectStore('pending_orders');
    const getRequest = store.get(orderId);

    getRequest.onsuccess = () => {
      const order = getRequest.result;
      if (order) {
        order.retryCount = retryCount;
        order.lastError = lastError;
        store.put(order);
        resolve();
      } else {
        resolve();
      }
    };
    getRequest.onerror = () => reject(getRequest.error);
  });
}

// Submit order to server
async function submitOrderToServer(order) {
  try {
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({
        vendor_id: order.vendorId,
        items: order.items.map(item => ({
          menu_item_id: item.menuItemId,
          quantity: item.quantity,
        })),
        meal_type: order.mealType,
        order_date: order.orderDate,
        notes: order.notes,
      }),
    });

    return response.ok;
  } catch (error) {
    console.error('[SW] Order submission failed:', error);
    return false;
  }
}

// Fallback: notify client to sync orders
async function syncPendingOrdersViaClient() {
  console.log('[SW] Delegating order sync to client...');
  try {
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach((client) => {
      client.postMessage({ type: 'SYNC_ORDERS' });
    });
  } catch (error) {
    console.error('[SW] Failed to notify clients:', error);
  }
}

// Periodic background sync handler - for checking new notifications
self.addEventListener('periodicsync', (event) => {
  console.log('[SW] Periodic sync event:', event.tag);

  if (event.tag === 'check-notifications') {
    event.waitUntil(checkForNewNotifications());
  }

  if (event.tag === 'check-snoozed-reminders') {
    event.waitUntil(checkSnoozedReminders());
  }
});

// Check for snoozed reminders that are due
async function checkSnoozedReminders() {
  try {
    const db = await openNotificationDB();
    const tx = db.transaction('snoozed_notifications', 'readwrite');
    const store = tx.objectStore('snoozed_notifications');
    const index = store.index('snoozeTime');

    const now = Date.now();
    const dueReminders = [];

    // Get all snoozed notifications due
    const cursor = index.openCursor(IDBKeyRange.upperBound(now));

    cursor.onsuccess = async (event) => {
      const cursor = event.target.result;
      if (cursor) {
        dueReminders.push(cursor.value);
        cursor.continue();
      } else {
        // Process due reminders
        for (const reminder of dueReminders) {
          await showSnoozedReminder(reminder);
          await store.delete(reminder.id);
        }
      }
    };

    await tx.done;
    db.close();

    console.log(`[SW] Checked snoozed reminders, found ${dueReminders.length} due`);
  } catch (error) {
    console.warn('[SW] Failed to check snoozed reminders:', error);
  }
}

// Show a snoozed reminder notification
async function showSnoozedReminder(reminder) {
  const notification = reminder.notification;

  await self.registration.showNotification(`⏰ Reminder: ${notification.title || 'The LSC'}`, {
    body: notification.body || notification.message || 'You asked to be reminded about this',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/badge-72x72.png',
    tag: `reminder-${notification.notification_id}`,
    data: notification,
    requireInteraction: true,
    actions: [
      { action: 'view', title: '📋 View', icon: '/icons/icon-192.png' },
      { action: 'snooze', title: '⏰ Snooze Again' },
    ],
  });
}

// Check for new notifications in background
async function checkForNewNotifications() {
  console.log('[SW] Checking for new notifications...');
  try {
    // Fetch unread count from API
    const response = await fetch('/notifications/unread-count', {
      credentials: 'include',
    });

    if (response.ok) {
      const data = await response.json();
      if (data.count > 0) {
        // Update badge
        if ('setAppBadge' in navigator) {
          navigator.setAppBadge(data.count);
        }
      }
    }
  } catch (error) {
    console.warn('[SW] Could not check for notifications:', error);
  }
}

// Message handler - for communication with main app
self.addEventListener('message', (event) => {
  console.log('[SW] Message received:', event.data?.type);

  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data?.type === 'UPDATE_BADGE') {
    const count = event.data.count || 0;
    if ('setAppBadge' in navigator) {
      if (count > 0) {
        navigator.setAppBadge(count);
      } else {
        navigator.clearAppBadge();
      }
    }
  }

  if (event.data?.type === 'QUEUE_NOTIFICATION') {
    // Queue notification for when back online
    notificationQueue.push(event.data.notification);
  }
});

// Handle service worker errors
self.addEventListener('error', (event) => {
  console.error('[SW] Error:', event.error);
});

self.addEventListener('unhandledrejection', (event) => {
  console.error('[SW] Unhandled rejection:', event.reason);
});

console.log('[SW] Service Worker v8 loaded');

// =============================================================================
// Firebase Cloud Messaging — Background Push Support
// =============================================================================
// Firebase is initialized AFTER all our event handlers above. This is critical
// because Firebase's messaging SDK adds its own push listener. If Firebase
// loads first, its handler intercepts ALL push events (even VAPID ones) and
// prevents our showNotification() from working.
//
// With Firebase loaded last:
// 1. VAPID pushes (from pywebpush) → our push handler fires first → shows notification ✅
// 2. FCM pushes → Firebase's handler + onBackgroundMessage → shows notification ✅
// 3. DevTools test pushes → our push handler fires first → shows notification ✅
// =============================================================================

try {
  importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

  firebase.initializeApp({
    apiKey: 'AIzaSyA0yJh-vb7SbJ-_9-hL_6LhbB177JQ9LsM',
    authDomain: 'thelsc-web.firebaseapp.com',
    projectId: 'thelsc-web',
    storageBucket: 'thelsc-web.firebasestorage.app',
    messagingSenderId: '1091289015130',
    appId: '1:1091289015130:web:93693e0b8156a04eef0963',
  });

  const fcmMessaging = firebase.messaging();

  console.log('[SW] Firebase Cloud Messaging initialized in service worker');

  // Handle background messages specifically from FCM
  // This fires when a push arrives via FCM while the app is in background/closed.
  // For VAPID pushes, our 'push' event handler above already handled it.
  fcmMessaging.onBackgroundMessage((payload) => {
    console.log('[SW] FCM Background message received:', payload);

    const title = payload.notification?.title || payload.data?.title || 'The LSC';
    const body = payload.notification?.body || payload.data?.body || payload.data?.message || 'You have a new notification';
    const type = payload.data?.type || 'fcm-notification';
    const isCritical = payload.data?.is_critical === 'true' ||
      type === 'new_order' ||
      type === 'order_cancelled_by_vendor' ||
      type?.includes('vendor_unavailable');

    const options = {
      body: body,
      icon: payload.notification?.icon || '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: type,
      renotify: true,
      silent: false,
      data: {
        url: payload.data?.url || '/',
        notification_id: payload.data?.notification_id || null,
        type: type,
        timestamp: Date.now(),
      },
      requireInteraction: isCritical,
      vibrate: isCritical ? [200, 100, 200, 100, 200] : [200, 100, 200],
      actions: getNotificationActions(type),
    };

    if (payload.notification?.image) {
      options.image = payload.notification.image;
    }

    return self.registration.showNotification(title, options);
  });
} catch (firebaseError) {
  // Firebase is optional — VAPID push works without it
  console.warn('[SW] Firebase initialization failed (non-fatal):', firebaseError);
}