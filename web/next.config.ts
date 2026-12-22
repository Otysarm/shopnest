import type { NextConfig } from "next";

const API_URL = (process.env.API_URL ?? "http://localhost:4000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  images: {
    formats: ["image/avif", "image/webp"],   // next/image converts the JPEGs to AVIF/WebP and serves responsive sizes
    minimumCacheTTL: 60 * 60 * 24 * 30,
    deviceSizes: [360, 480, 640, 828, 1080, 1280, 1600],
  },
  // The browser only ever talks to this origin. /api/* is proxied to the Express API, which keeps the auth
  // cookie first-party (no CORS, no third-party-cookie problems) and hides the API host from the client.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
  async headers() {
    return [
      { source: "/(.*)", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ] },
      { source: "/products/(.*)", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },  // product photos never change under the same name
    ];
  },
};
export default nextConfig;
