import { createPublicKey, createSign, createVerify, type JsonWebKey } from "node:crypto";
import { config } from "./config";

/**
 * Asking Google about a purchase. A phone or a message only ever brings a purchase token; what was
 * bought, by which family and until when always comes from Google itself, so nothing can be made up.
 */

export type GoogleSubscriptionState = "ACTIVE" | "CANCELED" | "IN_GRACE_PERIOD" | "ON_HOLD" | "PAUSED" | "EXPIRED" | "PENDING" | "OTHER";

export interface GoogleSubscription {
  productId: string;
  state: GoogleSubscriptionState;
  /** The family it was bought for. */
  account: string | null;
  startedAt: string | null;
  expiresAt: string | null;
  acknowledged: boolean;
}
export interface GoogleProduct {
  orderId: string;
  purchased: boolean;
  account: string | null;
  quantity: number;
  acknowledged: boolean;
}

export interface GooglePlay {
  /** Null when Google doesn't know this token (made up, or gone long ago). */
  subscription(token: string): Promise<GoogleSubscription | null>;
  product(productId: string, token: string): Promise<GoogleProduct | null>;
  /** Google pays a purchase back after three days unless the seller says it was received. */
  acknowledge(kind: "subscriptions" | "products", productId: string, token: string): Promise<void>;
  /** Did Google's own message service send this? */
  isFromGoogle(authorization: string | null): Promise<boolean>;
}

interface ServiceAccount {
  client_email: string;
  private_key: string;
}

/** The key file of the service account, as it is or in base64. */
function serviceAccount(): ServiceAccount | null {
  const raw = config.googleServiceAccount.trim();
  if (!raw) return null;
  const json = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")) as Partial<ServiceAccount>;
  if (!json.client_email || !json.private_key) throw new Error("LETTIE_GOOGLE_SERVICE_ACCOUNT is not a service account key");
  return { client_email: json.client_email, private_key: json.private_key };
}

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const TIMEOUT_MS = 10_000;
const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

export const googleWebhookUrl = () => `${config.baseUrl}/api/payments/google/webhook`;

/** Checks an identity token of Google against Google's public keys. */
export function verifyGoogleToken(jwt: string, keys: (JsonWebKey & { kid?: string })[], expected: { audience: string; email: string }, now = Date.now()): boolean {
  try {
    const [head, body, signature] = jwt.split(".");
    const { alg, kid } = JSON.parse(Buffer.from(head, "base64url").toString()) as { alg?: string; kid?: string };
    const key = keys.find((k) => k.kid === kid);
    if (alg !== "RS256" || !key || !signature) return false;
    if (!createVerify("RSA-SHA256").update(`${head}.${body}`).verify(createPublicKey({ key, format: "jwk" }), signature, "base64url")) return false;
    const claims = JSON.parse(Buffer.from(body, "base64url").toString()) as { iss?: string; aud?: string; email?: string; email_verified?: boolean; exp?: number };
    return (
      (claims.iss === "https://accounts.google.com" || claims.iss === "accounts.google.com") &&
      claims.aud === expected.audience &&
      claims.email === expected.email &&
      claims.email_verified === true &&
      typeof claims.exp === "number" &&
      claims.exp * 1000 > now
    );
  } catch {
    return false;
  }
}

class PlayApi implements GooglePlay {
  private access: { token: string; until: number } | null = null;
  private keys: { list: (JsonWebKey & { kid?: string })[]; until: number } | null = null;

  constructor(private account: ServiceAccount) {}

  private async accessToken(): Promise<string> {
    if (this.access && this.access.until > Date.now()) return this.access.token;
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
      iss: this.account.client_email,
      scope: "https://www.googleapis.com/auth/androidpublisher",
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    })}`;
    const assertion = `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(this.account.private_key, "base64url")}`;
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Google sign-in failed: ${res.status}`);
    const json = (await res.json()) as { access_token: string; expires_in: number };
    this.access = { token: json.access_token, until: Date.now() + (json.expires_in - 120) * 1000 };
    return json.access_token;
  }

  private async call<T>(path: string, method: "GET" | "POST" = "GET"): Promise<T | null> {
    const res = await fetch(
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(config.googlePackage)}/purchases/${path}`,
      { method, headers: { authorization: `Bearer ${await this.accessToken()}` }, signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    // 400: not a token at all. 404 and 410: unknown, or too long ago.
    if (method === "GET" && [400, 404, 410].includes(res.status)) return null;
    if (!res.ok) throw new Error(`Google Play answered ${res.status}`);
    return method === "GET" ? ((await res.json()) as T) : null;
  }

  async subscription(token: string): Promise<GoogleSubscription | null> {
    const s = await this.call<{
      subscriptionState?: string;
      startTime?: string;
      acknowledgementState?: string;
      externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
      lineItems?: { productId?: string; expiryTime?: string }[];
    }>(`subscriptionsv2/tokens/${encodeURIComponent(token)}`);
    const line = s?.lineItems?.[0];
    if (!s || !line?.productId) return null;
    const state = (s.subscriptionState ?? "").replace("SUBSCRIPTION_STATE_", "") as GoogleSubscriptionState;
    return {
      productId: line.productId,
      state: ["ACTIVE", "CANCELED", "IN_GRACE_PERIOD", "ON_HOLD", "PAUSED", "EXPIRED", "PENDING"].includes(state) ? state : "OTHER",
      account: s.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? null,
      startedAt: s.startTime ?? null,
      expiresAt: line.expiryTime ?? null,
      acknowledged: s.acknowledgementState === "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
    };
  }

  async product(productId: string, token: string): Promise<GoogleProduct | null> {
    const p = await this.call<{
      orderId?: string;
      purchaseState?: number;
      quantity?: number;
      acknowledgementState?: number;
      obfuscatedExternalAccountId?: string;
    }>(`products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}`);
    if (!p?.orderId) return null;
    return {
      orderId: p.orderId,
      purchased: p.purchaseState === 0,
      account: p.obfuscatedExternalAccountId ?? null,
      quantity: p.quantity ?? 1,
      acknowledged: p.acknowledgementState === 1,
    };
  }

  async acknowledge(kind: "subscriptions" | "products", productId: string, token: string): Promise<void> {
    await this.call(`${kind}/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}:acknowledge`, "POST");
  }

  async isFromGoogle(authorization: string | null): Promise<boolean> {
    const jwt = authorization?.match(/^Bearer (\S+)$/)?.[1];
    if (!jwt) return false;
    if (!this.keys || this.keys.until < Date.now()) {
      const res = await fetch(CERTS_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`Google's keys: ${res.status}`);
      this.keys = { list: ((await res.json()) as { keys: JsonWebKey[] }).keys, until: Date.now() + 3600_000 };
    }
    return verifyGoogleToken(jwt, this.keys.list, { audience: googleWebhookUrl(), email: this.account.client_email });
  }
}

let cached: GooglePlay | null = null;

/** Null until the service account is set: then nothing can be bought through Google Play yet. */
export function getGooglePlay(): GooglePlay | null {
  if (cached) return cached;
  const account = serviceAccount();
  return account ? (cached = new PlayApi(account)) : null;
}
