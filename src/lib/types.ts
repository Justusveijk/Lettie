import type { AddressForm } from "./address";
import type { Lang } from "./config";

/** "welcome" is WhatsApp's request_welcome: someone opened the chat for the first time, before typing. */
export type InboundKind = "text" | "image" | "document" | "audio" | "button" | "welcome" | "unsupported";

/** A message as it arrives from WhatsApp, after parsing the webhook. */
export interface InboundMessage {
  id: string; // WhatsApp message id (wamid...)
  from: string; // phone in E.164 digits, no "+"
  kind: InboundKind;
  timestamp: number; // unix seconds
  text?: string;
  mediaId?: string;
  mimeType?: string;
  caption?: string;
  buttonId?: string;
  profileName?: string;
}

export interface User {
  id: string;
  /** WhatsApp number. Empty string for people who only use the web app (NULL in the database). */
  phone: string;
  lang: Lang;
  consentAt: string | null;
  freeUsed: number;
  familyId: string | null;
  remindersOff: boolean;
  lastInboundAt: string | null;
  /** The message someone sent before saying yes; read only after consent. */
  pendingMessage: InboundMessage | null;
  createdAt: string;
  // ---- web app (all optional so WhatsApp-only code can ignore them) ----
  /** Sign-in email for the web app. */
  email?: string | null;
  /** First name shown in the app and to family ("Joke"). */
  name?: string | null;
  /** Family members may see this person's reminders and scam warnings (never the letters). */
  shareWithFamily?: boolean;
  /** Set when a family member created this account with an invite link; they can send a new sign-in link. */
  managedByFamily?: boolean;
  /** Keep Lettie's answers so they can be re-read (default on). Off: answers are wiped after a day. */
  keepAnswers?: boolean;
  /** For managedByFamily accounts: family may make a new sign-in link (default on). */
  allowFamilyLink?: boolean;
  /** Who may make that link: only the person who set this account up. Null: nobody. */
  familyLinkBy?: string | null;
  /** How Lettie addresses this person in Dutch. Empty until they chose; then "u". */
  addressForm?: AddressForm | null;
  /** Where this person lives, "NL". Empty: not asked. Read it through countryOf(). */
  country?: string | null;
  /** The phone's time zone, "Europe/Amsterdam", for when reminders go out. */
  timezone?: string | null;
}

export type BillingInterval = "month" | "year";
export type FamilyStatus = "pending" | "active" | "past_due" | "cancelled";

export interface Family {
  id: string;
  startCode: string;
  status: FamilyStatus;
  provider: "mollie" | "stripe" | "apple" | "google" | "mock" | null;
  providerCustomerId: string | null;
  providerSubscriptionId: string | null;
  payerEmail: string | null;
  currency: "EUR" | "USD";
  createdAt: string;
  /** Paid per month or per year. */
  interval?: BillingInterval;
  /** When the first payment failed (cleared by the next good payment); the grace period counts from here. */
  pastDueSince?: string | null;
  /** What is paid for runs until here. A cancelled plan keeps working until then. */
  paidUntil?: string | null;
  /** People paid for on top of the ones in the plan. */
  extraSeats?: number;
}

/** A paid pack of separate questions, shared by the family. One row per payment, so a replayed webhook adds nothing. */
export interface CreditPurchase {
  paymentId: string;
  familyId: string;
  questions: number;
  amountCents: number;
  createdAt: string;
}

/** Someone who wants one mail on the day Lettie launches. */
export interface WaitlistEntry {
  email: string;
  name: string | null;
  lang: "nl" | "en";
  createdAt: string;
}

/** "Dit antwoord klopt niet": what someone typed about an answer. The letter and the answer are not in it. */
export interface AnswerReport {
  id: string;
  userId: string;
  checkId: string;
  kind: CheckKind;
  what: string;
  createdAt: string;
}

export type ScamVerdict = "scam_signs" | "be_careful" | "no_warning_signs";
export type CheckKind = "letter" | "scam_check" | "shop_check" | "reply_writing" | "bill_check" | "receipt" | "tech_help" | "question" | "other";

export interface Check {
  id: string;
  userId: string;
  kind: CheckKind;
  verdict: ScamVerdict | null;
  /** Short masked summary only (no BSN, no full letter). */
  summary: string;
  deadline: string | null; // YYYY-MM-DD
  deadlineWhat: string | null;
  createdAt: string;
  // ---- web app ----
  channel?: "whatsapp" | "web";
  /** Lettie's answer (BSN/IBAN masked), kept so it can be re-read in the web app. WhatsApp checks leave it empty. */
  reply?: string | null;
  /** Follow-up questions and answers about this check (web app). */
  thread?: ThreadTurn[];
}

export interface ThreadTurn {
  /** "draft": a text Lettie wrote for the user to copy (web app; shown in a copy box, not as a turn). */
  role: "user" | "lettie" | "draft";
  text: string;
  at: string;
}

export interface Reminder {
  id: string;
  userId: string;
  checkId: string | null;
  dueAt: string; // ISO timestamp
  what: string;
  deadline: string; // YYYY-MM-DD
  sentAt: string | null;
  createdAt: string;
  // ---- web app ----
  /** Who delivers it: WhatsApp template (engine) or the web app (email + in-app). */
  channel?: "whatsapp" | "web";
  /** Ticked off by the user. */
  doneAt?: string | null;
}

/** What Lettie sends back. Mapped to WhatsApp API calls by the WhatsApp client. */
export type Outbound =
  | { type: "text"; to: string; body: string }
  /** A picture by public URL (Lettie's verdict cards). Caption max 1024 chars. */
  | { type: "image"; to: string; link: string; caption?: string }
  | {
      type: "buttons";
      to: string;
      body: string;
      buttons: { id: string; title: string }[]; // max 3, title max 20 chars
      /** Optional picture shown above the text (public URL). */
      headerImage?: string;
    }
  | {
      type: "template";
      to: string;
      name: string;
      lang: Lang;
      params: string[];
    };

/** A kept receipt or warranty: only what Lettie read from it, never the photo. */
export interface VaultItem {
  id: string;
  userId: string;
  shop: string;
  item: string;
  purchaseDate: string | null; // YYYY-MM-DD
  amount: string | null;
  warrantyUntil: string | null; // YYYY-MM-DD
  createdAt: string;
}

