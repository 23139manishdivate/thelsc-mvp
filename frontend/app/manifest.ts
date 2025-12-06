import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'The LSC',
    short_name: 'The LSC',
    description: 'Connect with local tiffin vendors for daily meal delivery. Order fresh, homemade meals delivered right to your doorstep.',
    start_url: '/',
    display: 'standalone',
    background_color: '#000000',
    theme_color: '#000000',
    id: '/',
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
    // Screenshots for richer PWA install UI (optional but recommended)
    // TODO: Add actual screenshots when available
    // screenshots: [
    //   {
    //     src: '/screenshots/desktop-wide.png',
    //     sizes: '1280x720',
    //     type: 'image/png',
    //     form_factor: 'wide',
    //   },
    //   {
    //     src: '/screenshots/mobile-narrow.png',
    //     sizes: '750x1334',
    //     type: 'image/png',
    //     form_factor: 'narrow',
    //   },
    // ],
  };
}

