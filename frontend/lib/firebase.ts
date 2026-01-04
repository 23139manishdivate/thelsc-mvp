/**
 * Firebase Configuration
 * 
 * Initializes Firebase app and provides access to Firebase services.
 * Used for:
 * - Firebase Cloud Messaging (FCM) for push notifications
 * - Firebase Analytics (optional)
 */

import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, Messaging, isSupported } from 'firebase/messaging';

// Firebase configuration from environment variables
const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Initialize Firebase app (singleton pattern)
let firebaseApp: FirebaseApp | null = null;
let messaging: Messaging | null = null;

/**
 * Get or initialize the Firebase app
 */
export function getFirebaseApp(): FirebaseApp | null {
    if (typeof window === 'undefined') {
        return null; // Firebase is client-side only
    }

    if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
        console.warn('[Firebase] Configuration missing - FCM disabled');
        return null;
    }

    if (!firebaseApp && getApps().length === 0) {
        try {
            firebaseApp = initializeApp(firebaseConfig);
            console.log('[Firebase] App initialized');
        } catch (error) {
            console.error('[Firebase] Initialization failed:', error);
            return null;
        }
    } else if (!firebaseApp) {
        firebaseApp = getApps()[0];
    }

    return firebaseApp;
}

/**
 * Get Firebase Messaging instance
 * Returns null if not supported or not configured
 */
export async function getFirebaseMessaging(): Promise<Messaging | null> {
    if (typeof window === 'undefined') {
        return null;
    }

    // Check if messaging is supported
    const supported = await isSupported();
    if (!supported) {
        console.warn('[Firebase] Messaging not supported in this browser');
        return null;
    }

    const app = getFirebaseApp();
    if (!app) {
        return null;
    }

    if (!messaging) {
        try {
            messaging = getMessaging(app);
            console.log('[Firebase] Messaging initialized');
        } catch (error) {
            console.error('[Firebase] Messaging initialization failed:', error);
            return null;
        }
    }

    return messaging;
}

/**
 * Get FCM token for push notifications
 * 
 * NOTE: FCM tokens are OPTIONAL for web push notifications.
 * We primarily use VAPID for web push which works great.
 * FCM tokens are mainly useful for:
 * - Native Android apps
 * - Better delivery on Android PWAs
 * 
 * If FCM fails for any reason, we silently return null and
 * continue with VAPID-only push notifications.
 * 
 * @param vapidKey - VAPID public key for web push
 * @returns FCM token or null if failed/unavailable
 */
export async function getFCMToken(vapidKey: string): Promise<string | null> {
    // FCM is optional - silently return null on any issue
    try {
        // Skip FCM in development if not fully configured
        if (process.env.NODE_ENV === 'development') {
            console.debug('[Firebase] FCM skipped in development - using VAPID only');
            return null;
        }

        const messaging = await getFirebaseMessaging();
        if (!messaging) {
            return null;
        }

        // Check notification permission
        if (Notification.permission !== 'granted') {
            return null;
        }

        // Try to get token with a timeout
        const tokenPromise = getToken(messaging, { vapidKey });
        const timeoutPromise = new Promise<null>((resolve) =>
            setTimeout(() => resolve(null), 5000)
        );

        const token = await Promise.race([tokenPromise, timeoutPromise]);

        if (token) {
            console.debug('[Firebase] FCM token obtained');
            return token;
        }
        return null;
    } catch {
        // Silently fail - FCM is optional, VAPID works fine
        return null;
    }
}

/**
 * Set up foreground message handler
 * 
 * Called when a push notification is received while the app is in the foreground.
 * 
 * @param callback - Function to handle the message
 */
export async function onForegroundMessage(
    callback: (payload: {
        notification?: { title?: string; body?: string; image?: string };
        data?: Record<string, string>;
    }) => void
): Promise<(() => void) | null> {
    try {
        const messaging = await getFirebaseMessaging();
        if (!messaging) {
            return null;
        }

        const unsubscribe = onMessage(messaging, (payload) => {
            console.log('[Firebase] Foreground message received:', payload);
            callback(payload);
        });

        return unsubscribe;
    } catch (error) {
        console.error('[Firebase] Failed to set up foreground handler:', error);
        return null;
    }
}

/**
 * Check if Firebase is properly configured
 */
export function isFirebaseConfigured(): boolean {
    return !!(
        firebaseConfig.apiKey &&
        firebaseConfig.projectId &&
        firebaseConfig.messagingSenderId
    );
}

export { firebaseConfig };
