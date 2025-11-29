import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  turbopack: {},
};

// Conditionally apply PWA wrapper
let config = nextConfig;

if (process.env.NODE_ENV === 'production') {
  const withPWA = require("next-pwa")({
    dest: "public",
    disable: false,
  });
  config = withPWA(nextConfig);
}

export default config;
