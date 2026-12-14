import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "../config";
import type { InboundMessage, Outbound } from "../types";

export interface Media {
  data: Buffer;
  mimeType: string;
}

export interface WhatsAppClient {
  send(msg: Outbound): Promise<void>;
  downloadMedia(mediaId: string): Promise<Media>;
  markRead?(messageId: string): Promise<void>;
}

// ---------- webhook parsing ----------

interface WebhookBody {
  object?: string;
  entry?: {
    changes?: {
      field?: string;
      value?: {
        contacts?: { wa_id: string; profile?: { name?: string } }[];
        messages?: WaMessage[];
      };
    }[];
  }[];
}

interface WaMessage {
  id: string;
  from: string;
  timestamp: string;
  type: string;
  text?: { body: string };
  image?: { id: string; mime_type: string; caption?: string };
  document?: { id: string; mime_type: string; caption?: string; filename?: string };
  audio?: { id: string; mime_type: string; voice?: boolean };
  interactive?: { type: string; button_reply?: { id: string; title: string } };
  button?: { payload?: string; text?: string };
}

/** Turns a Meta webhook body into Lettie's InboundMessage list. Status updates are ignored. */
export function parseWebhook(body: unknown): InboundMessage[] {
  const b = body as WebhookBody;
  if (b?.object !== "whatsapp_business_account") return [];
  const out: InboundMessage[] = [];
  for (const entry of b.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value?.messages) continue;
      const names = new Map((value.contacts ?? []).map((c) => [c.wa_id, c.profile?.name]));
      for (const m of value.messages) {
        const base = {
          id: m.id,
          from: m.from,
          timestamp: Number(m.timestamp),
          profileName: names.get(m.from) ?? undefined,
        };
        switch (m.type) {
          case "text":
            out.push({ ...base, kind: "text", text: m.text?.body ?? "" });
            break;
          case "image":
            out.push({ ...base, kind: "image", mediaId: m.image!.id, mimeType: m.image!.mime_type, caption: m.image!.caption });
            break;
          case "document":
            out.push({ ...base, kind: "document", mediaId: m.document!.id, mimeType: m.document!.mime_type, caption: m.document!.caption });
            break;
          case "audio":
            out.push({ ...base, kind: "audio", mediaId: m.audio!.id, mimeType: m.audio!.mime_type });
            break;
          case "interactive":
            if (m.interactive?.button_reply) {
              out.push({ ...base, kind: "button", buttonId: m.interactive.button_reply.id, text: m.interactive.button_reply.title });
            } else out.push({ ...base, kind: "unsupported" });
            break;
          case "request_welcome": // first time someone opens the chat (Welcome Messages switched on)
            out.push({ ...base, kind: "welcome" });
            break;
          case "button": // quick-reply button on a template
            out.push({ ...base, kind: "button", buttonId: m.button?.payload ?? "", text: m.button?.text });
            break;
          default:
            out.push({ ...base, kind: "unsupported" });
        }
      }
    }
  }
  return out;
}

/** Checks Meta's X-Hub-Signature-256 header against the raw request body. */
export function verifySignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(header.slice(7), "hex");
  const b = Buffer.from(expected, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------- outbound payloads ----------

/** Builds the Cloud API JSON body for one outbound message. */
export function toCloudApiPayload(msg: Outbound): Record<string, unknown> {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to: msg.to };
  switch (msg.type) {
    case "text":
      return { ...base, type: "text", text: { body: truncate(msg.body, 4096), preview_url: false } };
    case "image":
      return {
        ...base,
        type: "image",
        image: msg.caption ? { link: msg.link, caption: truncate(msg.caption, 1024) } : { link: msg.link },
      };
    case "buttons":
      return {
        ...base,
        type: "interactive",
        interactive: {
          type: "button",
          ...(msg.headerImage ? { header: { type: "image", image: { link: msg.headerImage } } } : {}),
          body: { text: truncate(msg.body, 1024) },
          action: {
            buttons: msg.buttons.slice(0, 3).map((b) => ({
              type: "reply",
              reply: { id: b.id.slice(0, 256), title: truncate(b.title, 20) },
            })),
          },
        },
      };
    case "template":
      return {
        ...base,
        type: "template",
        template: {
          name: msg.name,
          language: { code: msg.lang },
          components: msg.params.length
            ? [{ type: "body", parameters: msg.params.map((text) => ({ type: "text", text })) }]
            : [],
        },
      };
  }
}

function truncate(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}

// ---------- real client ----------

/** Letters are photos or short PDFs. Anything bigger is refused before it reaches the AI (and the bill). */
export const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const META_MEDIA_HOSTS = ["fbsbx.com", "fbcdn.net", "facebook.com", "whatsapp.net"];

export class MetaWhatsAppClient implements WhatsAppClient {
  constructor(
    private token: string,
    private phoneNumberId: string,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  private url(path: string) {
    return `https://graph.facebook.com/${config.graphVersion}/${path}`;
  }

  async send(msg: Outbound) {
    const res = await this.fetchImpl(this.url(`${this.phoneNumberId}/messages`), {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(toCloudApiPayload(msg)),
    });
    if (!res.ok) throw new Error(`WhatsApp send failed ${res.status}: ${await res.text()}`);
  }

  async markRead(messageId: string) {
    await this.fetchImpl(this.url(`${this.phoneNumberId}/messages`), {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      // Blue ticks plus "typing…" (shown up to 25 s or until Lettie answers).
      body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: messageId, typing_indicator: { type: "text" } }),
    }).catch(() => undefined);
  }

  async downloadMedia(mediaId: string): Promise<Media> {
    const meta = await this.fetchImpl(this.url(mediaId), { headers: { Authorization: `Bearer ${this.token}` } });
    if (!meta.ok) throw new Error(`media lookup failed ${meta.status}`);
    const { url, mime_type, file_size } = (await meta.json()) as { url: string; mime_type: string; file_size?: number };
    if (file_size && file_size > MAX_MEDIA_BYTES) throw new Error(`media too large (${file_size} bytes)`);
    // Our bearer token goes only to Meta's own hosts, never to a URL someone else could steer.
    const host = new URL(url).hostname;
    if (new URL(url).protocol !== "https:" || !META_MEDIA_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
      throw new Error("unexpected media host");
    }
    const file = await this.fetchImpl(url, { headers: { Authorization: `Bearer ${this.token}` } });
    if (!file.ok) throw new Error(`media download failed ${file.status}`);
    if (Number(file.headers.get("content-length") ?? 0) > MAX_MEDIA_BYTES) throw new Error("media too large");
    const data = Buffer.from(await file.arrayBuffer());
    if (data.length > MAX_MEDIA_BYTES) throw new Error("media too large");
    return { data, mimeType: mime_type };
  }
}

// ---------- mock client (tests + simulator) ----------

export class MockWhatsAppClient implements WhatsAppClient {
  sent: Outbound[] = [];
  media = new Map<string, Media>();

  async send(msg: Outbound) {
    this.sent.push(msg);
  }
  async downloadMedia(mediaId: string) {
    const m = this.media.get(mediaId);
    if (!m) throw new Error(`mock media ${mediaId} not found`);
    return m;
  }
  /** Returns and clears what was sent. */
  drain(): Outbound[] {
    const out = this.sent;
    this.sent = [];
    return out;
  }
}
