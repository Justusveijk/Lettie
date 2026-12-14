/**
 * All tunable settings in one place. Everything can be overridden with an
 * environment variable, so nothing here needs a code change before launch.
 */

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`${name} must be a number, got "${raw}"`);
  return n;
}

function str(name: string, fallback: string): string {
  const raw = process.env[name];
  return raw === undefined || raw === "" ? fallback : raw;
}

function list(name: string, fallback: string[]): string[] {
  const raw = process.env[name];
  if (!raw) return fallback;
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

export const config = {
  /** Open decision (3 or 5). Change with LETTIE_FREE_CHECKS; the wording follows automatically. */
  get freeChecks() {
    return num("LETTIE_FREE_CHECKS", 3);
  },
  /** Public site URL, used in payment links and wa.me links. */
  get baseUrl() {
    return str("NEXT_PUBLIC_BASE_URL", "http://localhost:3000").replace(/\/$/, "");
  },
  /** The WhatsApp number people message, digits only (e.g. 31612345678). */
  get whatsappNumber() {
    return str("NEXT_PUBLIC_WHATSAPP_NUMBER", "31600000000");
  },
  /**
   * Country calling codes that may use WhatsApp. WhatsApp's Business Solution Terms allow
   * AI-first services only for EEA (and Brazil) numbers, so the default is NL + BE.
   */
  get allowedCountryCodes() {
    return list("LETTIE_WHATSAPP_COUNTRIES", ["31", "32"]);
  },
  get priceEurCents() {
    return num("LETTIE_PRICE_EUR_CENTS", 999);
  },
  get priceUsdCents() {
    return num("LETTIE_PRICE_USD_CENTS", 1299);
  },
  get familySeats() {
    return num("LETTIE_FAMILY_SEATS", 6);
  },
  /** Days before a deadline that the reminder goes out. */
  get reminderDaysBefore() {
    return num("LETTIE_REMINDER_DAYS_BEFORE", 3);
  },
  /** Hour of day (Europe/Amsterdam) reminders are sent. */
  get reminderHour() {
    return num("LETTIE_REMINDER_HOUR", 10);
  },
  /** Raw inbound message records are deleted after this many days. */
  get retentionDays() {
    return num("LETTIE_RETENTION_DAYS", 30);
  },
  get timezone() {
    return str("LETTIE_TIMEZONE", "Europe/Amsterdam");
  },
  get model() {
    return str("LETTIE_MODEL", "claude-opus-5-5");
  },
  get graphVersion() {
    return str("WHATSAPP_GRAPH_VERSION", "v26.0");
  },
  /** Secret for signing payment links and thank-you pages. Must be set in production. */
  get linkSecret() {
    return str("LETTIE_LINK_SECRET", "dev-only-secret-change-me");
  },
  get cronSecret() {
    return process.env.CRON_SECRET ?? "";
  },
  get simulatorEnabled() {
    return process.env.LETTIE_SIMULATOR === "true" || process.env.NODE_ENV !== "production";
  },
  /** Kill switch: when true, Lettie answers every message with a short "back soon" note. */
  get paused() {
    return process.env.LETTIE_PAUSED === "true";
  },
  get supportEmail() {
    return str("NEXT_PUBLIC_SUPPORT_EMAIL", "hallo@vraaglettie.nl");
  },
};

export type Lang = "nl" | "en";
