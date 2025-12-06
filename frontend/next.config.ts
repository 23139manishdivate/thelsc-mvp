import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
};

// Custom PWA implementation is used instead of next-pwa
// Service worker is registered manually via app/_components/service-worker-registration.tsx
// Manifest is handled via app/manifest.ts (Next.js MetadataRoute.Manifest API)
// 
// Disabling next-pwa to avoid conflicts with custom implementation
let config = nextConfig;

// TODO: Remove next-pwa dependency if not needed elsewhere
// if (process.env.NODE_ENV === 'production') {
//   const withPWA = require("next-pwa")({
//     dest: "public",
//     disable: false,
//   });
//   config = withPWA(nextConfig);
// }

export default config;
