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













