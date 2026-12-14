import { after } from "next/server";
import { processQueued } from "@/lib/engine";
import { safeEqual } from "@/lib/cron-auth";
import { getDeps } from "@/lib/deps";
import { parseWebhook, verifySignature } from "@/lib/whatsapp/client";
import type { InboundMessage } from "@/lib/types";

export const maxDuration = 180; // shop checks search the web first

/** Meta's one-time webhook verification handshake. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (mode === "subscribe" && token && expected && safeEqual(token, expected) && challenge && /^[\w-]{1,128}$/.test(challenge)) {
    return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

/**
 * Incoming messages. Answer Meta within a few seconds: verify, record each message once
 * (Meta retries), reply 200, and do the slow work (download, AI, reply) after the response.
 * A maintenance schedule re-runs anything whose background work died.
 */
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > 1024 * 1024) return new Response("Too large", { status: 413 });
  const raw = await request.text();
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (secret) {
    if (!verifySignature(raw, request.headers.get("x-hub-signature-256"), secret)) {
      getDeps().log?.("security_bad_signature", { source: "whatsapp" });
      return new Response("Bad signature", { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production" || process.env.WHATSAPP_TOKEN) {
    // Never accept unsigned posts where they could reach real people or real data.
    return new Response("WHATSAPP_APP_SECRET not set", { status: 500 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  const deps = getDeps();
  const fresh: InboundMessage[] = [];
  for (const msg of parseWebhook(body)) {
    if (await deps.store.recordInbound(msg)) fresh.push(msg);
  }
  if (fresh.length) {
    after(async () => {
      for (const msg of fresh) await processQueued(deps, msg);
    });
  }
  return new Response("OK", { status: 200 });
}
