/**
 * Push Notification Utilities
 * Handles requesting notification permission and subscribing to push notifications
 * Supports both VAPID (web push) and FCM (Firebase) for hybrid delivery
 */

export interface PushSubscriptionData {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  fcm_token?: string;  // Optional FCM token for Firebase delivery
  device_type?: string; // 'web', 'android', 'ios', 'desktop'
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

    // Get VAPID public key from environment or fetch from backend
    let vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

    if (!vapidPublicKey) {
      // Try to fetch from backend
      try {
        const { api } = await import('./api');
        const response = await api.push.getVapidPublicKey();
        vapidPublicKey = response.public_key;
      } catch {
        console.warn(
          '[Push] VAPID public key not configured. Set NEXT_PUBLIC_VAPID_PUBLIC_KEY environment variable or configure backend.'
        );
        return null;
      }
    }

    if (!vapidPublicKey) {
      console.warn('[Push] VAPID public key not available.');
      return null;
    }

    // Convert VAPID key to Uint8Array
    const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);

    // Subscribe to push notifications
    // Uint8Array is a valid BufferSource for applicationServerKey
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey,
    } as PushSubscriptionOptionsInit);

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
 * Includes both VAPID subscription and FCM token for hybrid delivery
 * @param subscription - Push subscription object
 * @returns Promise resolving to true if sent successfully, false otherwise
 */
export async function sendSubscriptionToBackend(
  subscription: PushSubscription
): Promise<boolean> {
  try {
    const { api } = await import('./api');

    // Build subscription data with VAPID keys
    const subscriptionData: PushSubscriptionData = {
      endpoint: subscription.endpoint,
      keys: {
        p256dh: arrayBufferToBase64(subscription.getKey('p256dh')!),
        auth: arrayBufferToBase64(subscription.getKey('auth')!),
      },
      device_type: detectDeviceType(),
    };

    // Send VAPID subscription immediately (don't wait for FCM)
    await api.push.subscribe(subscriptionData);

    // Try to get FCM token in background (non-blocking)
    // This will update the subscription later if successful
    tryGetFCMTokenInBackground(subscription.endpoint);

    return true;
  } catch (error) {
    console.error('[Push] Error sending subscription to backend:', error);
    return false;
  }
}

/**
 * Try to get FCM token in background without blocking
 * Updates the subscription separately if successful
 */
async function tryGetFCMTokenInBackground(endpoint: string): Promise<void> {
  // Don't block — just try in the background after a short delay
  setTimeout(async () => {
    try {
      const { getFCMToken, isFirebaseConfigured } = await import('./firebase');

      if (!isFirebaseConfigured()) {
        return;
      }

      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidKey) {
        return;
      }

      // Get SW registration to pass to Firebase
      // This tells Firebase to use our sw.js instead of looking for firebase-messaging-sw.js
      const swRegistration = await navigator.serviceWorker.ready;
      const fcmToken = await getFCMToken(vapidKey, swRegistration);
      if (fcmToken) {
        console.debug('[Push] FCM token obtained in background');

        // Update subscription with FCM token
        try {
          const { api } = await import('./api');
          await api.push.updateFCMToken(endpoint, fcmToken);
          console.debug('[Push] FCM token updated on backend');
        } catch {
          // Silently fail - FCM is optional
        }
      }
    } catch {
      // FCM is completely optional, silently fail
    }
  }, 2000); // Wait 2 seconds before trying FCM
}


/**
 * Detect the device type for analytics
 */
function detectDeviceType(): string {
  if (typeof window === 'undefined') return 'unknown';

  const ua = navigator.userAgent.toLowerCase();

  if (/android/.test(ua)) return 'android';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/windows phone/.test(ua)) return 'windows_phone';
  if (/mobile/.test(ua)) return 'mobile';
  if (/tablet/.test(ua)) return 'tablet';

  return 'desktop';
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

/**
 * Force-refresh the push subscription.
 * Unsubscribes from the old one and creates a brand new subscription.
 * 
 * This fixes the case where a subscription has expired on the push service
 * (410 Gone) but the browser still returns the stale subscription.
 * 
 * @returns Promise<boolean> - true if re-subscribed successfully
 */
export async function refreshPushSubscription(): Promise<boolean> {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      return false;
    }

    const registration = await navigator.serviceWorker.ready;

    // Unsubscribe from old subscription (if any)
    const oldSub = await registration.pushManager.getSubscription();
    if (oldSub) {
      console.log('[Push] Unsubscribing old subscription to force refresh...');
      await oldSub.unsubscribe();
    }

    // Create fresh subscription
    const newSub = await subscribeToPushNotifications(registration);
    if (!newSub) {
      console.warn('[Push] Failed to create new subscription during refresh');
      return false;
    }

    // Send to backend
    const sent = await sendSubscriptionToBackend(newSub);
    console.log('[Push] ✅ Subscription refreshed and sent to backend:', sent);

    // Record refresh timestamp
    try {
      localStorage.setItem('push_subscription_refreshed_at', Date.now().toString());
    } catch {
      // localStorage might not be available
    }

    return sent;
  } catch (error) {
    console.error('[Push] Error refreshing subscription:', error);
    return false;
  }
}

/**
 * Check if the push subscription should be refreshed.
 * Returns true if subscription is older than 7 days.
 */
function shouldRefreshSubscription(): boolean {
  try {
    const lastRefreshed = localStorage.getItem('push_subscription_refreshed_at');
    if (!lastRefreshed) return true; // Never refreshed

    const daysSinceRefresh = (Date.now() - parseInt(lastRefreshed, 10)) / (1000 * 60 * 60 * 24);
    return daysSinceRefresh > 7;
  } catch {
    return true;
  }
}

/**
 * Automatically subscribe vendor to push notifications after login.
 * - Checks if browser supports notifications
 * - Requests permission only if 'default' (never denied)
 * - Creates subscription and sends to backend
 * - Force-refreshes subscription if older than 7 days
 * - Only runs once per session (uses sessionStorage flag)
 * 
 * @returns Promise<boolean> - true if subscribed, false otherwise
 */
export async function autoSubscribeVendorToPush(): Promise<boolean> {
  // Skip if not in browser
  if (typeof window === 'undefined') {
    return false;
  }

  // Check if already attempted this session
  const sessionKey = 'vendor_push_subscribed';
  if (sessionStorage.getItem(sessionKey)) {
    return false;
  }

  // Mark as attempted for this session
  sessionStorage.setItem(sessionKey, 'true');

  // Check browser support
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    if (process.env.NODE_ENV === 'development') {
      console.log('[Push] Browser does not support notifications or service workers');
    }
    return false;
  }

  // Check current permission
  const permission = Notification.permission;

  // If denied, do nothing
  if (permission === 'denied') {
    if (process.env.NODE_ENV === 'development') {
      console.log('[Push] Notification permission denied, skipping auto-subscribe');
    }
    return false;
  }

  try {
    // If default, request permission
    if (permission === 'default') {
      if (process.env.NODE_ENV === 'development') {
        console.log('[Push] Requesting notification permission for vendor');
      }
      const newPermission = await Notification.requestPermission();
      if (newPermission !== 'granted') {
        if (process.env.NODE_ENV === 'development') {
          console.log('[Push] Notification permission not granted:', newPermission);
        }
        return false;
      }
    }

    // Permission is granted, get service worker registration
    const registration = await navigator.serviceWorker.ready;
    if (!registration) {
      if (process.env.NODE_ENV === 'development') {
        console.log('[Push] Service worker not ready');
      }
      return false;
    }

    // Force refresh if subscription is stale (>7 days old)
    if (shouldRefreshSubscription()) {
      console.log('[Push] Subscription is stale, force refreshing...');
      return await refreshPushSubscription();
    }

    // Check if already subscribed
    const existingSubscription = await getPushSubscription(registration);
    if (existingSubscription) {
      // Already subscribed, just send to backend to ensure it's registered
      const sent = await sendSubscriptionToBackend(existingSubscription);
      if (process.env.NODE_ENV === 'development') {
        console.log('[Push] Existing subscription sent to backend:', sent);
      }
      return sent;
    }

    // Create new subscription
    const subscription = await subscribeToPushNotifications(registration);
    if (!subscription) {
      if (process.env.NODE_ENV === 'development') {
        console.log('[Push] Failed to create push subscription');
      }
      return false;
    }

    // Send subscription to backend
    const sent = await sendSubscriptionToBackend(subscription);
    if (process.env.NODE_ENV === 'development') {
      console.log('[Push] New subscription sent to backend:', sent);
    }

    // Record subscription time
    try {
      localStorage.setItem('push_subscription_refreshed_at', Date.now().toString());
    } catch {
      // Ignore
    }

    return sent;

  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('[Push] Error in auto-subscribe:', error);
    }
    return false;
  }
}
