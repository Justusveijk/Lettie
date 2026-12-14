import type { Check, Family, InboundMessage, Reminder, User } from "../types";

/** A signed-in browser. The cookie holds a random token; only its SHA-256 hash is stored. */
export interface WebSession {
  id: string; // sha256(token), hex
  userId: string;
  createdAt: string;
  expiresAt: string;
}

/**
 * One-time sign-in secrets: a 6-digit email code, a sign-in link a family member made,
 * or a family invite. Only hashes are stored.
 */
export interface LoginToken {
  id: string; // uuid
  /** HMAC of the secret (for codes: of email + code). The secret itself is never stored. */
  secretHash: string;
  kind: "email_code" | "link" | "invite";
  email: string | null; // email_code
  userId: string | null; // link: who it signs in
  familyId: string | null; // invite: family to join
  name: string | null; // invite: the invitee's first name
  createdBy: string | null; // link/invite: the family member who made it
  attempts: number;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export type InboundStatus = "queued" | "done" | "failed";

/** Persistence. InMemoryStore for tests and the simulator, SupabaseStore in production. */
export interface Store {
  // idempotency + durable queue for inbound WhatsApp messages
  /** Returns false if this WhatsApp message id was already recorded (Meta retries webhooks). */
  recordInbound(msg: InboundMessage): Promise<boolean>;
  markInbound(id: string, status: InboundStatus, error?: string): Promise<void>;
  /** Messages still queued after `olderThan` (the webhook's background work died). */
  stuckInbound(olderThan: Date, limit: number): Promise<InboundMessage[]>;
  purgeInbound(before: Date): Promise<number>;

  getUserByPhone(phone: string): Promise<User | null>;
  getUser(id: string): Promise<User | null>;
  createUser(user: User): Promise<User>;
  updateUser(id: string, patch: Partial<User>): Promise<User>;
  countFamilyMembers(familyId: string): Promise<number>;
  usersInFamily(familyId: string): Promise<User[]>;
  /** Deletes the user and everything about them (WIS ALLES). */
  deleteUserData(userId: string): Promise<void>;

  getFamily(id: string): Promise<Family | null>;
  getFamilyByStartCode(code: string): Promise<Family | null>;
  getFamilyByProviderRef(ref: { customerId?: string; subscriptionId?: string }): Promise<Family | null>;
  createFamily(family: Family): Promise<Family>;
  updateFamily(id: string, patch: Partial<Family>): Promise<Family>;

  createCheck(check: Check): Promise<Check>;
  getCheck(id: string): Promise<Check | null>;

  createReminder(reminder: Reminder): Promise<Reminder>;
  /** Due WhatsApp reminders (channel "whatsapp"). The web app's reminders have their own query. */
  dueReminders(now: Date, limit: number): Promise<Reminder[]>;
  markReminderSent(id: string, sentAt: Date): Promise<void>;

  // ---------------- web app ----------------
  getUserByEmail(email: string): Promise<User | null>;
  /** Newest first. */
  listChecks(userId: string, limit: number): Promise<Check[]>;
  updateCheck(id: string, patch: Partial<Check>): Promise<Check>;
  /** Open reminders (not done) sorted by deadline, then recently done ones if asked. */
  listReminders(userId: string, opts?: { includeDone?: boolean }): Promise<Reminder[]>;
  getReminder(id: string): Promise<Reminder | null>;
  updateReminder(id: string, patch: Partial<Reminder>): Promise<Reminder>;
  deleteReminder(id: string): Promise<void>;
  dueWebReminders(now: Date, limit: number): Promise<Reminder[]>;
  /** Wipes kept web answers and follow-ups created before `before`, for people who turned saving off (or one person). */
  forgetAnswers(before: Date, userId?: string): Promise<number>;

  createSession(session: WebSession): Promise<void>;
  getSession(id: string): Promise<WebSession | null>;
  deleteSession(id: string): Promise<void>;

  createLoginToken(token: LoginToken): Promise<void>;
  getLoginTokenByHash(secretHash: string): Promise<LoginToken | null>;
  updateLoginToken(id: string, patch: Partial<LoginToken>): Promise<void>;
  /** The newest unused email code for this address, so wrong guesses count against it. */
  latestEmailCode(email: string): Promise<LoginToken | null>;
  /** How many email codes were made for this address since `since` (rate limit). */
  countEmailCodes(email: string, since: Date): Promise<number>;
}
