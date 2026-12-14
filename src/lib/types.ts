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
}

export type FamilyStatus = "pending" | "active" | "past_due" | "cancelled";

export interface Family {
  id: string;
  startCode: string;
  status: FamilyStatus;
  provider: "mollie" | "stripe" | "mock" | null;
  providerCustomerId: string | null;
  providerSubscriptionId: string | null;
  payerEmail: string | null;
  currency: "EUR" | "USD";
  createdAt: string;
}

export type ScamVerdict = "scam_signs" | "be_careful" | "no_warning_signs";
export type CheckKind = "letter" | "scam_check" | "shop_check" | "question" | "other";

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
}

/** What Lettie sends back. Mapped to WhatsApp API calls by the WhatsApp client. */
export type Outbound =
  | { type: "text"; to: string; body: string }
  | {
      type: "buttons";
      to: string;
      body: string;
      buttons: { id: string; title: string }[]; // max 3, title max 20 chars
    }
  | {
      type: "template";
      to: string;
      name: string;
      lang: Lang;
      params: string[];
    };
