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
 * FCM tokens enable Firebase Cloud Messaging delivery which provides
 * more reliable push notification delivery on Android and when the
 * PWA is installed. The token is used alongside VAPID push for
 * hybrid delivery.
 * 
 * @param vapidKey - VAPID public key for web push
 * @param swRegistration - Optional ServiceWorkerRegistration to use for FCM.
 *   If provided, Firebase will use this SW instead of looking for firebase-messaging-sw.js.
 *   This is CRITICAL because we use a single sw.js for all SW functionality.
 * @returns FCM token or null if failed/unavailable
 */
export async function getFCMToken(
    vapidKey: string,
    swRegistration?: ServiceWorkerRegistration
): Promise<string | null> {
    // FCM is optional - silently return null on any issue
    try {
        const messaging = await getFirebaseMessaging();
        if (!messaging) {
            return null;
        }

        // Check notification permission
        if (Notification.permission !== 'granted') {
            return null;
        }

        // Build token options
        // Passing serviceWorkerRegistration tells Firebase to use our sw.js
        // instead of looking for a separate firebase-messaging-sw.js
        const tokenOptions: {
            vapidKey: string;
            serviceWorkerRegistration?: ServiceWorkerRegistration;
        } = { vapidKey };

        if (swRegistration) {
            tokenOptions.serviceWorkerRegistration = swRegistration;
        }

        // Try to get token with a timeout
        const tokenPromise = getToken(messaging, tokenOptions);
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
