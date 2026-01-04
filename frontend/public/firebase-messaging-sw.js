/**
 * Firebase Cloud Messaging Service Worker
 * 
 * This is a separate service worker specifically for Firebase messaging.
 * Firebase requires this file to handle background push notifications.
 * 
 * In production, this is merged with the main sw.js, but Firebase SDK
 * looks for this file specifically.
 */

// Import Firebase scripts (for messaging in service worker)
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

// Firebase configuration (same as in lib/firebase.ts)
// Note: In production, these would be injected at build time
const firebaseConfig = {
    apiKey: "AIzaSyA0yJh-vb7SbJ-_9-hL_6LhbB177JQ9LsM",
    authDomain: "thelsc-web.firebaseapp.com",
    projectId: "thelsc-web",
    storageBucket: "thelsc-web.firebasestorage.app",
    messagingSenderId: "1091289015130",
    appId: "1:1091289015130:web:93693e0b8156a04eef0963",
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

// Get messaging instance
const messaging = firebase.messaging();

console.log('[Firebase SW] Initialized');

/**
 * Handle background messages from FCM
 * 
 * This is called when:
 * - App is in background
 * - App is closed
 * - User has not interacted with the app
 */
messaging.onBackgroundMessage((payload) => {
    console.log('[Firebase SW] Background message received:', payload);

    // Extract notification data
    const notificationTitle = payload.notification?.title || 'The LSC';
    const notificationOptions = {
        body: payload.notification?.body || 'You have a new notification',
        icon: payload.notification?.icon || '/icons/icon-192x192.png',
        badge: '/icons/badge-72x72.png',
        tag: payload.data?.type || 'fcm-notification',
        data: {
            ...payload.data,
            fcm: true, // Mark as FCM notification
            url: payload.data?.url || '/',
        },
        // Rich notification options
        image: payload.notification?.image,
        requireInteraction: payload.data?.is_critical === 'true',
        vibrate: [200, 100, 200],
        actions: [
            { action: 'view', title: 'View', icon: '/icons/icon-192.png' },
            { action: 'dismiss', title: 'Dismiss' },
        ],
    };

    // Show the notification
    return self.registration.showNotification(notificationTitle, notificationOptions);
});

/**
 * Handle notification clicks from FCM notifications
 */
self.addEventListener('notificationclick', (event) => {
    // Only handle FCM notifications (marked with fcm: true in data)
    if (!event.notification.data?.fcm) {
        return; // Let main sw.js handle non-FCM notifications
    }

    console.log('[Firebase SW] Notification click:', event.action);

    event.notification.close();

    if (event.action === 'dismiss') {
        return;
    }

    const urlToOpen = event.notification.data?.url || '/';

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true })
            .then((clientList) => {
                // Try to focus existing window
                for (const client of clientList) {
                    if ('focus' in client) {
                        return client.focus().then(() => {
                            if ('navigate' in client) {
                                return client.navigate(urlToOpen);
                            }
                        });
                    }
                }
                // Open new window
                return clients.openWindow(urlToOpen);
            })
    );
});

console.log('[Firebase SW] Ready');
