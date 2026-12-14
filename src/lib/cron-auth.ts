import { createHash, timingSafeEqual } from "node:crypto";
import { config } from "./config";

/** Scheduled routes are public URLs, so each run must carry the CRON_SECRET bearer token. */
export function cronAuthorized(request: Request): boolean {
  const secret = config.cronSecret;
  if (!secret) return process.env.NODE_ENV !== "production";
  return safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`);
}

/** Constant-time string comparison (hashing first makes the lengths equal). */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}
