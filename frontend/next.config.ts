import type { NextConfig } from "next";

function getBackendOrigin(): string {
  const configured = process.env.BACKEND_API_INTERNAL_URL?.trim();
  if (!configured) {
    if (process.env.NODE_ENV === "production") throw new Error("BACKEND_API_INTERNAL_URL must be set for production.");
    return "http://localhost:4000";
  }
  let url: URL;
  try { url = new URL(configured); }
  catch { throw new Error("BACKEND_API_INTERNAL_URL must be an absolute HTTP(S) URL."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash ||
      (url.pathname !== "/" && url.pathname !== "")) {
    throw new Error("BACKEND_API_INTERNAL_URL must be an origin only, without credentials, path, query or fragment.");
  }
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("Production BACKEND_API_INTERNAL_URL must use HTTPS.");
  }
  return url.origin;
}

const backendOrigin = getBackendOrigin();
const production = process.env.NODE_ENV === "production";
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  ...(production ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : [])
];
const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  async rewrites() { return [{ source: "/api/v1/:path*", destination: backendOrigin + "/api/v1/:path*" }]; },
  async headers() { return [{ source: "/:path*", headers: securityHeaders }]; }
};
export default config;
