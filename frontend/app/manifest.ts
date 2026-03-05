import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'The LSC - Tiffin Service Platform',
    short_name: 'The LSC',
    description: 'Connect with local tiffin vendors for daily meal delivery. Order fresh, homemade meals delivered right to your doorstep.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#000000',
    theme_color: '#000000',
    id: '/',
    lang: 'en',
    dir: 'ltr',
    categories: ['food', 'lifestyle', 'shopping'],
    prefer_related_applications: false,
    // Required for Chrome Push API to work correctly with GCM/FCM
    // This is a FIXED universal value for all FCM web projects — NOT your project's sender ID
    // See: https://firebase.google.com/docs/cloud-messaging/js/client
    // @ts-expect-error - gcm_sender_id is valid per Web Push spec but not in Next.js types
    gcm_sender_id: '103953800507',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'My Orders',
        short_name: 'Orders',
        description: 'View your order history',
        url: '/customer/orders',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Place Order',
        short_name: 'Order',
        description: 'Place a new tiffin order',
        url: '/customer',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
    ],
  };
}
