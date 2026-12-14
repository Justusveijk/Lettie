import { after } from "next/server";
import { processQueued } from "@/lib/engine";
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
  if (mode === "subscribe" && token && token === process.env.WHATSAPP_VERIFY_TOKEN && challenge) {
    return new Response(challenge, { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

/**
 * Incoming messages. Answer Meta within a few seconds: verify, record each message once
 * (Meta retries), reply 200, and do the slow work (download, AI, reply) after the response.
 * A maintenance schedule re-runs anything whose background work died.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (secret) {
    if (!verifySignature(raw, request.headers.get("x-hub-signature-256"), secret)) {
      return new Response("Bad signature", { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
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
