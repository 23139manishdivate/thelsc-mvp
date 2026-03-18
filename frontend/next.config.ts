import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable React Compiler for automatic optimizations
  reactCompiler: true,
  
  // Disable source maps in production for smaller bundles
  productionBrowserSourceMaps: false,
  
  // Enable compression
  compress: true,
  
  // Image optimization settings
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 31536000, // 1 year cache
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
  
  // Experimental optimizations - CRITICAL for bundle size
  experimental: {
    // Optimize package imports for tree-shaking heavy libraries
    // This dramatically reduces bundle size for icon libraries and large packages
    optimizePackageImports: [
      '@tabler/icons-react',
      'lucide-react',
      'recharts',
      'framer-motion',
      'date-fns',
      '@radix-ui/react-dialog',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-popover',
      '@radix-ui/react-select',
      '@radix-ui/react-tabs',
      '@radix-ui/react-tooltip',
    ],
  },
  
  // Powered by header (optional, remove for production)
  poweredByHeader: false,

  // ===== DOMAIN CANONICALIZATION =====
  // Domain canonicalization (www ↔ non-www) is handled by Vercel's domain
  // configuration in the dashboard. The primary domain is www.thelsc.in,
  // so Vercel automatically redirects thelsc.in → www.thelsc.in at the edge.
  //
  // ⚠️  DO NOT add a redirects() rule here to redirect www → non-www (or vice versa).
  //     This conflicts with Vercel's edge-level redirect and creates an infinite
  //     redirect loop (ERR_TOO_MANY_REDIRECTS), taking the entire site down.
  //     See: commit 6b1839f for the original issue.
};

// Custom PWA implementation is used instead of next-pwa
// Service worker is registered manually via app/_components/service-worker-registration.tsx
// Manifest is handled via app/manifest.ts (Next.js MetadataRoute.Manifest API)
// 
// Disabling next-pwa to avoid conflicts with custom implementation
const config = nextConfig;

// TODO: Remove next-pwa dependency if not needed elsewhere
// if (process.env.NODE_ENV === 'production') {
//   const withPWA = require("next-pwa")({
//     dest: "public",
//     disable: false,
//   });
//   config = withPWA(nextConfig);
// }

export default config;
