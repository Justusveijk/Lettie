import { ClaudeAnalyzer, MockAnalyzer, type Analyzer } from "./ai/analyzer";
import { config } from "./config";
import type { Deps } from "./engine";
import { MockPaymentProvider, MollieProvider, StripeProvider, type PaymentProvider } from "./payments";
import { InMemoryStore } from "./store/memory";
import { SupabaseStore } from "./store/supabase";
import type { Store } from "./store/types";
import { HttpTranscriber, MockTranscriber, type Transcriber } from "./stt";
import { getEmailSender } from "./web/email";
import { MetaWhatsAppClient, MockWhatsAppClient, type WhatsAppClient } from "./whatsapp/client";

/**
 * Picks real services when their keys are set and safe stand-ins when not, so the whole
 * app runs locally with zero accounts. /api/health reports which ones are stand-ins.
 */

type Global = typeof globalThis & {
  __lettieMemoryStore?: InMemoryStore;
  __lettieSim?: { store: InMemoryStore; wa: MockWhatsAppClient; payments: MockPaymentProvider };
};
const g = globalThis as Global;

const log = (event: string, data?: Record<string, unknown>) =>
  // Structured, content-free logs: never log message text or phone numbers.
  console.log(JSON.stringify({ at: new Date().toISOString(), event, ...data }));

function analyzer(): Analyzer {
  return process.env.ANTHROPIC_API_KEY ? new ClaudeAnalyzer() : new MockAnalyzer();
}

function transcriber(): Transcriber | null {
  const { STT_API_URL, STT_API_KEY, STT_MODEL } = process.env;
  if (STT_API_URL && STT_API_KEY) return new HttpTranscriber(STT_API_URL, STT_API_KEY, STT_MODEL ?? "whisper-1");
  return null;
}

function store(): Store {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) return new SupabaseStore(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  return (g.__lettieMemoryStore ??= new InMemoryStore());
}

function whatsapp(): WhatsAppClient {
  const { WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID } = process.env;
  if (WHATSAPP_TOKEN && WHATSAPP_PHONE_NUMBER_ID) return new MetaWhatsAppClient(WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID);
  return new MockWhatsAppClient();
}

/** Production wiring (webhooks, cron). */
export function getDeps(): Deps {
  return { store: store(), wa: whatsapp(), analyzer: analyzer(), transcriber: transcriber(), log, email: getEmailSender() };
}

export function getPaymentProvider(currency: "EUR" | "USD"): PaymentProvider {
  if (currency === "EUR" && process.env.MOLLIE_API_KEY) return new MollieProvider(process.env.MOLLIE_API_KEY);
  const { STRIPE_SECRET_KEY, STRIPE_PRICE_ID, STRIPE_WEBHOOK_SECRET } = process.env;
  if (currency === "USD" && STRIPE_SECRET_KEY && STRIPE_PRICE_ID && STRIPE_WEBHOOK_SECRET) {
    return new StripeProvider(STRIPE_SECRET_KEY, STRIPE_PRICE_ID, STRIPE_WEBHOOK_SECRET);
  }
  return new MockPaymentProvider();
}

/**
 * The fake payment flow may only run where no real money or real database is involved:
 * locally, or on a demo deployment without Supabase. LETTIE_ALLOW_MOCK_PAYMENTS=true overrides
 * this for a throwaway test database only.
 */
export function mockPaymentsAllowed(): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  if (process.env.LETTIE_ALLOW_MOCK_PAYMENTS === "true") return true;
  return !process.env.SUPABASE_URL;
}

/** Can someone really pay now? False on the live site until Mollie (or Stripe) is connected. */
export function paymentsReady(currency: "EUR" | "USD"): boolean {
  return getPaymentProvider(currency).name !== "mock" || (config.simulatorEnabled && mockPaymentsAllowed());
}

/** Simulator wiring: always in-memory and mock WhatsApp, real Claude if a key is set. */
export function getSimulator() {
  // Without Supabase, the simulator shares the app's memory store, so the paywall link,
  // the checkout page and the mock payment all see the same users.
  const shared = process.env.SUPABASE_URL ? new InMemoryStore() : (g.__lettieMemoryStore ??= new InMemoryStore());
  g.__lettieSim ??= { store: shared, wa: new MockWhatsAppClient(), payments: new MockPaymentProvider() };
  const sim = g.__lettieSim;
  const deps: Deps = {
    store: sim.store,
    wa: sim.wa,
    analyzer: analyzer(),
    transcriber: transcriber() ?? new MockTranscriber(),
    log,
  };
  return { ...sim, deps };
}

export function resetSimulator() {
  g.__lettieSim = undefined;
  g.__lettieMemoryStore = undefined;
}

/** A Mollie test key shows pretend payments: fine to try, not to launch with. */
export function mollieMode(): "live" | "test" | null {
  const key = process.env.MOLLIE_API_KEY;
  return !key ? null : key.startsWith("live_") ? "live" : "test";
}

/** Which services are real. Used by /api/health and the launch check script. */
export function serviceStatus() {
  const e = process.env;
  return {
    claude: !!e.ANTHROPIC_API_KEY,
    whatsapp: !!(e.WHATSAPP_TOKEN && e.WHATSAPP_PHONE_NUMBER_ID && e.WHATSAPP_APP_SECRET && e.WHATSAPP_VERIFY_TOKEN),
    database: !!(e.SUPABASE_URL && e.SUPABASE_SERVICE_ROLE_KEY),
    mollie: !!e.MOLLIE_API_KEY,
    stripe: !!(e.STRIPE_SECRET_KEY && e.STRIPE_PRICE_ID && e.STRIPE_WEBHOOK_SECRET),
    apple: !!e.LETTIE_APPLE_APP_ID,
    google: !!e.LETTIE_GOOGLE_SERVICE_ACCOUNT,
    voice: !!(e.STT_API_URL && e.STT_API_KEY),
    linkSecret: (e.LETTIE_LINK_SECRET ?? "").length >= 32 && e.LETTIE_LINK_SECRET !== "dev-only-secret-change-me",
    cronSecret: !!e.CRON_SECRET,
    email: !!e.RESEND_API_KEY,
  };
}
