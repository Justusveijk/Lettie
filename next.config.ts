import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
const isPreview = process.env.VERCEL_ENV === "preview";

/**
 * Content Security Policy. Without nonces, because the app uses Partial Prerendering
 * (nonces would force every page to render per request). React escapes all output and no
 * page renders user HTML, so 'unsafe-inline' for Next's own bootstrap scripts is the trade-off.
 * form-action: the checkout forms go to our own route, whose small page moves on to the bank by itself
 * (src/lib/pay-redirect.ts). A redirect would be checked at every hop, and banks can't all be listed.
 * Vercel's preview toolbar (vercel.live) is allowed on preview deployments only.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${isPreview ? " https://vercel.live" : ""}`,
  `style-src 'self' 'unsafe-inline'${isPreview ? " https://vercel.live" : ""}`,
  `img-src 'self' blob: data:${isPreview ? " https://vercel.live https://vercel.com" : ""}`,
  "media-src 'self' blob:",
  `font-src 'self'${isPreview ? " https://vercel.live https://assets.vercel.com" : ""}`,
  `connect-src 'self'${isPreview ? " https://vercel.live wss://ws-us3.pusher.com" : ""}`,
  `frame-src ${isPreview ? "https://vercel.live" : "'none'"}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://www.mollie.com https://checkout.stripe.com",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Two years, all subdomains. Safe because numinalabs.app is on the HSTS preload list (.app is HTTPS-only).
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  // Sign-in, invite, payment and cancel links carry secrets in the URL: never leak them to other sites.
  { key: "Referrer-Policy", value: "no-referrer" },
  // Microphone for voice questions and camera for photos, only on our own pages. Nothing else.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // The voice that reads answers aloud: a native library, and a model that scripts/get-voice.mjs fetches.
  serverExternalPackages: ["sherpa-onnx-node"],
  outputFileTracingIncludes: {
    "/api/app/voice": ["./voice-model/*.onnx", "./voice-model/*.bin", "./voice-model/tts.json", "./node_modules/sherpa-onnx-linux-x64/*"],
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      // Personal pages and API answers must never sit in a shared or browser cache.
      { source: "/app/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default nextConfig;
