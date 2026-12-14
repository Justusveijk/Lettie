import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isValidBsn, maskBsn, signToken, verifyToken } from "@/lib/privacy";
import { atLocalHour, todayIn } from "@/lib/time";
import { parseWebhook, toCloudApiPayload, verifySignature } from "@/lib/whatsapp/client";

const webhook = (messages: unknown[]) => ({
  object: "whatsapp_business_account",
  entry: [{ changes: [{ field: "messages", value: { contacts: [{ wa_id: "31612345678", profile: { name: "Ria" } }], messages } }] }],
});

describe("webhook parsing", () => {
  it("parses text, image, voice and button replies", () => {
    const parsed = parseWebhook(
      webhook([
        { id: "a", from: "31612345678", timestamp: "1", type: "text", text: { body: "hoi" } },
        { id: "b", from: "31612345678", timestamp: "2", type: "image", image: { id: "M1", mime_type: "image/jpeg", caption: "brief" } },
        { id: "c", from: "31612345678", timestamp: "3", type: "audio", audio: { id: "M2", mime_type: "audio/ogg; codecs=opus", voice: true } },
        { id: "d", from: "31612345678", timestamp: "4", type: "interactive", interactive: { type: "button_reply", button_reply: { id: "consent:yes", title: "Ja" } } },
        { id: "e", from: "31612345678", timestamp: "5", type: "sticker", sticker: {} },
      ]),
    );
    expect(parsed.map((m) => m.kind)).toEqual(["text", "image", "audio", "button", "unsupported"]);
    expect(parsed[1]).toMatchObject({ mediaId: "M1", caption: "brief", profileName: "Ria" });
    expect(parsed[3].buttonId).toBe("consent:yes");
  });

  it("ignores status-only webhooks and other objects", () => {
    expect(parseWebhook({ object: "page" })).toEqual([]);
    expect(parseWebhook({ object: "whatsapp_business_account", entry: [{ changes: [{ value: { statuses: [{}] } }] }] })).toEqual([]);
  });

  it("verifies Meta's signature", () => {
    const body = JSON.stringify({ a: 1 });
    const sig = "sha256=" + createHmac("sha256", "secret").update(body).digest("hex");
    expect(verifySignature(body, sig, "secret")).toBe(true);
    expect(verifySignature(body, sig, "other")).toBe(false);
    expect(verifySignature(body, null, "secret")).toBe(false);
  });
});

describe("outbound payloads", () => {
  it("builds interactive buttons within WhatsApp limits", () => {
    const p = toCloudApiPayload({
      type: "buttons",
      to: "31",
      body: "x".repeat(2000),
      buttons: [1, 2, 3, 4].map((i) => ({ id: `b${i}`, title: "a very long button title indeed" })),
    }) as { interactive: { body: { text: string }; action: { buttons: { reply: { title: string } }[] } } };
    expect(p.interactive.body.text.length).toBe(1024);
    expect(p.interactive.action.buttons).toHaveLength(3);
    expect(p.interactive.action.buttons[0].reply.title.length).toBeLessThanOrEqual(20);
  });

  it("builds templates with body parameters", () => {
    expect(toCloudApiPayload({ type: "template", to: "31", name: "lettie_herinnering_nl", lang: "nl", params: ["betalen", "maandag"] })).toMatchObject({
      template: { name: "lettie_herinnering_nl", language: { code: "nl" }, components: [{ type: "body", parameters: [{ text: "betalen" }, { text: "maandag" }] }] },
    });
  });
});

describe("privacy helpers", () => {
  it("masks valid BSNs only", () => {
    expect(isValidBsn("111222333")).toBe(true);
    expect(isValidBsn("123456789")).toBe(false);
    expect(maskBsn("BSN 1112.22.333 en kenmerk 123456789")).toBe("BSN [BSN verborgen] en kenmerk 123456789");
  });

  it("signs and verifies tokens, rejecting tampering and expiry", () => {
    const tok = signToken({ u: "abc" });
    expect(verifyToken(tok)).toMatchObject({ u: "abc" });
    expect(verifyToken(tok.replace(/.$/, "x"))).toBeNull();
    expect(verifyToken(signToken({ u: "abc", exp: 1 }))).toBeNull();
  });
});

describe("time", () => {
  it("handles Amsterdam winter and summer time", () => {
    expect(atLocalHour("2027-01-15", 10).toISOString()).toBe("2027-01-15T09:00:00.000Z");
    expect(atLocalHour("2027-07-15", 10).toISOString()).toBe("2027-07-15T08:00:00.000Z");
    expect(todayIn(new Date("2027-01-15T23:30:00Z"))).toBe("2027-01-16");
  });

  it("turns request_welcome into a welcome event", () => {
    const parsed = parseWebhook({
      object: "whatsapp_business_account",
      entry: [{ changes: [{ value: { messages: [{ from: "31612345678", id: "wamid.W", timestamp: "1", type: "request_welcome" }] } }] }],
    });
    expect(parsed[0]).toMatchObject({ kind: "welcome", from: "31612345678" });
  });
});
