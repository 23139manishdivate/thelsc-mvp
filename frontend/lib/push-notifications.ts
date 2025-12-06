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

