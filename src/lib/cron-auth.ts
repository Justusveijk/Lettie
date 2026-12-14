import { config } from "./config";

/** Scheduled routes are public URLs, so each run must carry the CRON_SECRET bearer token. */
export function cronAuthorized(request: Request): boolean {
  const secret = config.cronSecret;
  if (!secret) return process.env.NODE_ENV !== "production";
  return request.headers.get("authorization") === `Bearer ${secret}`;
}
