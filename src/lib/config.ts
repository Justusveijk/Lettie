/**
 * All tunable settings in one place. Everything can be overridden with an
 * environment variable, so nothing here needs a code change before launch.
 */

const WHATSAPP_PLACEHOLDER = "31600000000";
const DEV_SECRET = "dev-only-secret-change-me";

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
    // Preview deployments have no base URL of their own; Vercel tells them where they live.
    const preview = process.env.VERCEL_ENV === "preview" && process.env.VERCEL_BRANCH_URL;
    return str("NEXT_PUBLIC_BASE_URL", preview ? `https://${preview}` : "http://localhost:3000").replace(/\/$/, "");
  },
  /** The WhatsApp number people message, digits only (e.g. 31612345678). */
  get whatsappNumber() {
    return str("NEXT_PUBLIC_WHATSAPP_NUMBER", WHATSAPP_PLACEHOLDER);
  },
  /**
   * False until the real Lettie number is filled in. The web app goes live before WhatsApp, so
   * until then every button and link goes to the app instead of to a number nobody answers.
   */
  get whatsappReady() {
    return this.whatsappNumber !== WHATSAPP_PLACEHOLDER;
  },
  /**
   * Country calling codes that may use WhatsApp. WhatsApp's Business Solution Terms allow
   * AI-first services only for EEA (and Brazil) numbers, so the default is NL + BE.
   */
  get allowedCountryCodes() {
    return list("LETTIE_WHATSAPP_COUNTRIES", ["31", "32"]);
  },
  get priceEurCents() {
    return num("LETTIE_PRICE_EUR_CENTS", 1299);
  },
  /** The same plan paid once a year. */
  get priceYearEurCents() {
    return num("LETTIE_PRICE_YEAR_EUR_CENTS", 12900);
  },
  /** After a failed payment the plan keeps working this many days, so there is time to fix it. */
  get graceDays() {
    return num("LETTIE_GRACE_DAYS", 14);
  },
  get priceUsdCents() {
    return num("LETTIE_PRICE_USD_CENTS", 1299);
  },
  /** A pack of separate questions instead of the family plan (16 Dec): how many, and the price. */
  get packQuestions() {
    return Math.min(100, Math.max(1, num("LETTIE_PACK_QUESTIONS", 3)));
  },
  get packEurCents() {
    return num("LETTIE_PACK_EUR_CENTS", 499);
  },
  get packUsdCents() {
    return num("LETTIE_PACK_USD_CENTS", 599);
  },
  /** People included in the family plan (26 Dec: a family of 4). */
  get familySeats() {
    return num("LETTIE_FAMILY_SEATS", 4);
  },
  /** The most people one family can have, extra ones included. */
  get maxSeats() {
    return num("LETTIE_MAX_SEATS", 8);
  },
  /** Each extra person, on the monthly and on the yearly plan. */
  get extraSeatEurCents() {
    return num("LETTIE_EXTRA_SEAT_EUR_CENTS", 199);
  },
  get extraSeatYearEurCents() {
    return num("LETTIE_EXTRA_SEAT_YEAR_EUR_CENTS", 1990);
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
  /** WhatsApp: after this many ms without an answer, send one "still working on it" message (0 = never). */
  get holdMessageMs() {
    return num("LETTIE_HOLD_MESSAGE_MS", 15000);
  },
  get model() {
    return str("LETTIE_MODEL", "claude-opus-5-5");
  },
  get graphVersion() {
    return str("WHATSAPP_GRAPH_VERSION", "v26.0");
  },
  /**
   * Secret for signing payment/cancel links and hashing sign-in codes. Must be a long random
   * string in production: with the public fallback anyone could forge links, so we refuse to run.
   */
  get linkSecret() {
    const raw = process.env.LETTIE_LINK_SECRET ?? "";
    if (raw.length >= 16 && raw !== DEV_SECRET) return raw;
    if (process.env.NODE_ENV === "production") {
      throw new Error("LETTIE_LINK_SECRET must be set to a long random string (32+ characters)");
    }
    return raw || DEV_SECRET;
  },
  get cronSecret() {
    return process.env.CRON_SECRET ?? "";
  },
  /**
   * Safety caps against runaway AI spend. Per person per day, a short burst limit, and one
   * ceiling for the whole service per day (when hit, everyone gets a "busy" note and an alert is logged).
   */
  get checksPerUserPerDay() {
    return num("LETTIE_CHECKS_PER_USER_PER_DAY", 40);
  },
  get checksPerUserPer10Min() {
    return num("LETTIE_CHECKS_PER_USER_PER_10MIN", 8);
  },
  get checksPerDayTotal() {
    return num("LETTIE_CHECKS_PER_DAY_TOTAL", 3000);
  },
  /** Free checks (not paid) per network address per day on the web app, across accounts. */
  get freeWebChecksPerIpPerDay() {
    return num("LETTIE_FREE_WEB_CHECKS_PER_IP_PER_DAY", 10);
  },
  /** The iPhone app: its id at Apple, its number in App Store Connect, and the developer team. */
  get appleBundleId() {
    return str("LETTIE_APPLE_BUNDLE_ID", "app.numinalabs.lettie");
  },
  get appleAppId() {
    return num("LETTIE_APPLE_APP_ID", 0);
  },
  get appleTeamId() {
    return str("LETTIE_APPLE_TEAM_ID", "");
  },
  /** The Android app: its id, the key file that may ask Google about purchases, and who signed the app. */
  get googlePackage() {
    return str("LETTIE_GOOGLE_PACKAGE", "app.numinalabs.lettie");
  },
  get googleServiceAccount() {
    return str("LETTIE_GOOGLE_SERVICE_ACCOUNT", "");
  },
  get googleCertFingerprints(): string[] {
    return str("LETTIE_GOOGLE_CERT_SHA256", "").split(",").map((f) => f.trim()).filter(Boolean);
  },
  /**
   * Apple's and Google's reviewers must be able to sign in, but can't read our mail. This one address gets a
   * fixed 6-digit code and no mail. Off unless both are set; the account holds only example data.
   */
  get reviewLogin(): { email: string; code: string } | null {
    const email = str("LETTIE_REVIEW_EMAIL", "").trim().toLowerCase();
    const code = str("LETTIE_REVIEW_CODE", "");
    return email && /^\d{6}$/.test(code) ? { email, code } : null;
  },
  get simulatorEnabled() {
    return process.env.LETTIE_SIMULATOR === "true" || process.env.NODE_ENV !== "production";
  },
  /**
   * May the sign-in page show the code instead of mailing it? Handy in a demo, but next to the real
   * database anyone could then sign in as anyone, so never there, whatever the settings say.
   */
  get codeOnScreen() {
    if (process.env.NODE_ENV === "production" && process.env.SUPABASE_URL) return false;
    return this.simulatorEnabled;
  },
  /** Kill switch: when true, Lettie answers every message with a short "back soon" note. */
  get paused() {
    return process.env.LETTIE_PAUSED === "true";
  },
  get supportEmail() {
    return str("NEXT_PUBLIC_SUPPORT_EMAIL", "lettie@numinalabs.app");
  },
  /** The site's host name for messages, e.g. "lettie.numinalabs.app". */
  get siteHost() {
    try {
      return new URL(this.baseUrl).host;
    } catch {
      return "lettie.numinalabs.app";
    }
  },
};

export type Lang = "nl" | "en";
