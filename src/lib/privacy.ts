import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { config } from "./config";
import type { InboundMessage } from "./types";

/**
 * Masks Dutch citizen service numbers (BSN). A BSN is 9 digits (sometimes 8 with a
 * leading zero dropped) that passes the "elfproef". Only numbers that pass are masked,
 * so amounts and reference numbers are left alone.
 */
export function isValidBsn(digits: string): boolean {
  const s = digits.padStart(9, "0");
  if (!/^\d{9}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 8; i++) sum += Number(s[i]) * (9 - i);
  sum -= Number(s[8]);
  return sum % 11 === 0 && s !== "000000000";
}

export function maskBsn(text: string): string {
  return text.replace(/\b(\d{4})[ .]?(\d{2})[ .]?(\d{3})\b|\b(\d{8,9})\b/g, (match) => {
    const digits = match.replace(/\D/g, "");
    return isValidBsn(digits) ? "[BSN verborgen]" : match;
  });
}

/** IBANs are not secret, but there is no reason to keep them. */
export function maskIban(text: string): string {
  return text.replace(/\b[A-Z]{2}\d{2}[ ]?(?:[A-Z0-9]{4}[ ]?){2,7}[A-Z0-9]{1,4}\b/g, (m) =>
    m.length >= 15 ? `${m.slice(0, 4)}…${m.replace(/\s/g, "").slice(-4)}` : m,
  );
}

export function redact(text: string): string {
  return maskIban(maskBsn(text));
}

// ---------- signed tokens (payment links, thank-you pages) ----------

function sign(payload: string): string {
  return createHmac("sha256", config.linkSecret).update(payload).digest("base64url").slice(0, 22);
}

/**
 * What a signed link is for. A token made for one purpose is refused for another, so a
 * payment link can't be replayed as a cancel link (and the other way round).
 */
export type TokenPurpose = "pay" | "cancel" | "thanks";

/** Creates "payload.signature" where payload is base64url JSON. */
export function signToken(data: Record<string, string | number>, purpose?: TokenPurpose): string {
  const payload = Buffer.from(JSON.stringify(purpose ? { ...data, p: purpose } : data)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyToken<T = Record<string, string | number>>(token: string | null | undefined, purpose?: TokenPurpose): T | null {
  if (!token || token.length > 2000) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as T & { exp?: number; p?: string };
    if (data.exp && Date.now() / 1000 > data.exp) return null;
    if (purpose && data.p !== purpose) return null;
    return data;
  } catch {
    return null;
  }
}

/** Human-friendly start code for the pay-for-a-parent link, e.g. "K7Q2". No 0/O/1/I. */
export function newStartCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) code += alphabet[bytes[i] % alphabet.length];
  return code;
}

export function newId(): string {
  return crypto.randomUUID();
}

/** After a message is handled, keep only what idempotency and debugging need: no words, no names. */
export function stripContent(msg: InboundMessage): InboundMessage {
  const { text: _t, caption: _c, profileName: _p, ...rest } = msg;
  void _t;
  void _c;
  void _p;
  return rest as InboundMessage;
}
