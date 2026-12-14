import type { Check, Family, InboundMessage, Reminder, User } from "../types";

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
  dueReminders(now: Date, limit: number): Promise<Reminder[]>;
  markReminderSent(id: string, sentAt: Date): Promise<void>;
}
