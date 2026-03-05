'use client';

import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';

/**
 * Enhanced Service Worker Registration Component
 * 
 * Features:
 * - Auto-registration on mount
 * - Update detection with user prompt
 * - Background sync registration
 * - Periodic sync registration (where supported)
 */
export function ServiceWorkerRegistration() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  // Prompt user to update when new SW is available
  const promptUpdate = useCallback(() => {
    toast.info('A new version is available!', {
      description: 'Click to update and get the latest features.',
      duration: 10000,
      action: {
        label: 'Update',
        onClick: () => {
          if (registration?.waiting) {
            // Tell the waiting SW to skip waiting
            registration.waiting.postMessage({ type: 'SKIP_WAITING' });
            // Reload to get the new version
            window.location.reload();
          }
        },
      },
    });
  }, [registration]);

  useEffect(() => {
    // Feature detection: check if service workers are supported
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    const registerServiceWorker = async () => {
      try {
        // =====================================================================
        // Step 1: Clean up stale service worker registrations
        // =====================================================================
        // The old firebase-messaging-sw.js was previously registered at scope
        // /firebase-cloud-messaging-push-scope. Even though the file was deleted,
        // the browser keeps the registration cached. We must explicitly unregister
        // it, otherwise Firebase's getToken() tries to use the stale SW (404)
        // and times out repeatedly.
        // =====================================================================
        try {
          const allRegistrations = await navigator.serviceWorker.getRegistrations();
          for (const reg of allRegistrations) {
            // Unregister any SW that isn't our main sw.js at scope /
            if (reg.scope !== `${window.location.origin}/`) {
              console.log(`[SW] Unregistering stale service worker at scope: ${reg.scope}`);
              await reg.unregister();
            }
          }
        } catch (cleanupError) {
          // Non-fatal — log and continue
          console.warn('[SW] Stale SW cleanup failed:', cleanupError);
        }

        // =====================================================================
        // Step 2: Register our main service worker
        // =====================================================================
        const reg = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
          updateViaCache: 'none', // Always check for updates
        });

        setRegistration(reg);

        // Log registration success in development only
        if (process.env.NODE_ENV === 'development') {
          console.log('[SW] Service Worker registered successfully:', reg.scope);
        }

        // Check for updates immediately
        await reg.update();

        // Handle updates
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed') {
                if (navigator.serviceWorker.controller) {
                  // New service worker available, prompt user
                  setUpdateAvailable(true);
                  if (process.env.NODE_ENV === 'development') {
                    console.log('[SW] New service worker available');
                  }
                }
              }
            });
          }
        });

        // Register for background sync (if supported)
        if ('sync' in reg) {
          try {
            await (reg as ServiceWorkerRegistration & { sync: { register: (tag: string) => Promise<void> } }).sync.register('notification-sync');
            if (process.env.NODE_ENV === 'development') {
              console.log('[SW] Background sync registered');
            }
          } catch (error) {
            // Background sync not supported or failed
            if (process.env.NODE_ENV === 'development') {
              console.log('[SW] Background sync not available', error);
            }
          }
        }

        // Register for periodic background sync (if supported)
        if ('periodicSync' in reg) {
          try {
            const periodicSync = reg as ServiceWorkerRegistration & {
              periodicSync: {
                register: (tag: string, options: { minInterval: number }) => Promise<void>;
                getTags: () => Promise<string[]>;
              }
            };

            // Check if permission is granted
            const status = await navigator.permissions.query({
              name: 'periodic-background-sync' as PermissionName,
            });

            if (status.state === 'granted') {
              // Check for new notifications every 15 minutes
              await periodicSync.periodicSync.register('check-notifications', {
                minInterval: 15 * 60 * 1000, // 15 minutes
              });
              if (process.env.NODE_ENV === 'development') {
                console.log('[SW] Periodic sync registered');
              }
            }
          } catch (error) {
            // Periodic sync not supported or failed
            if (process.env.NODE_ENV === 'development') {
              console.log('[SW] Periodic sync not available', error);
            }
          }
        }

      } catch (error) {
        // Log errors in development only
        if (process.env.NODE_ENV === 'development') {
          console.error('[SW] Service Worker registration failed:', error);
        }
      }
    };

    // Register SW
    registerServiceWorker();

    // Listen for controller changes (when new SW takes over)
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // New SW has taken over, reload to ensure fresh content
      if (process.env.NODE_ENV === 'development') {
        console.log('[SW] New service worker is now in control');
      }
    });

    // Periodic update check (every 30 minutes)
    const updateInterval = setInterval(async () => {
      if (registration) {
        try {
          await registration.update();
        } catch {
          // Ignore update check errors
        }
      }
    }, 30 * 60 * 1000);

    return () => {
      clearInterval(updateInterval);
    };
  }, [registration]);

  // Show update prompt when available
  useEffect(() => {
    if (updateAvailable) {
      promptUpdate();
    }
  }, [updateAvailable, promptUpdate]);

  // This component doesn't render anything
  return null;
}

/**
 * Hook to access service worker registration
 */
export function useServiceWorker() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    navigator.serviceWorker.ready.then((reg) => {
      setRegistration(reg);
      setIsReady(true);
    });
  }, []);

  return { registration, isReady };
}
