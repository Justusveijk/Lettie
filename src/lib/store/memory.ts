import type { Check, Family, InboundMessage, Reminder, User } from "../types";
import type { InboundStatus, Store } from "./types";

interface InboundRow {
  msg: InboundMessage;
  status: InboundStatus;
  receivedAt: Date;
  error?: string;
}

export class InMemoryStore implements Store {
  inbound = new Map<string, InboundRow>();
  users = new Map<string, User>();
  families = new Map<string, Family>();
  checks = new Map<string, Check>();
  reminders = new Map<string, Reminder>();
  /** Injectable clock for tests. */
  now: () => Date = () => new Date();

  async recordInbound(msg: InboundMessage) {
    if (this.inbound.has(msg.id)) return false;
    this.inbound.set(msg.id, { msg, status: "queued", receivedAt: this.now() });
    return true;
  }
  async markInbound(id: string, status: InboundStatus, error?: string) {
    const row = this.inbound.get(id);
    if (row) Object.assign(row, { status, error });
  }
  async stuckInbound(olderThan: Date, limit: number) {
    return [...this.inbound.values()]
      .filter((r) => r.status === "queued" && r.receivedAt < olderThan)
      .slice(0, limit)
      .map((r) => r.msg);
  }
  async purgeInbound(before: Date) {
    let n = 0;
    for (const [id, row] of this.inbound) {
      if (row.receivedAt < before) {
        this.inbound.delete(id);
        n++;
      }
    }
    return n;
  }

  async getUserByPhone(phone: string) {
    return [...this.users.values()].find((u) => u.phone === phone) ?? null;
  }
  async getUser(id: string) {
    return this.users.get(id) ?? null;
  }
  async createUser(user: User) {
    this.users.set(user.id, { ...user });
    return { ...user };
  }
  async updateUser(id: string, patch: Partial<User>) {
    const u = this.users.get(id);
    if (!u) throw new Error(`user ${id} not found`);
    Object.assign(u, patch);
    return { ...u };
  }
  async countFamilyMembers(familyId: string) {
    return [...this.users.values()].filter((u) => u.familyId === familyId).length;
  }
  async usersInFamily(familyId: string) {
    return [...this.users.values()].filter((u) => u.familyId === familyId).map((u) => ({ ...u }));
  }
  async deleteUserData(userId: string) {
    const user = this.users.get(userId);
    this.users.delete(userId);
    for (const [id, c] of this.checks) if (c.userId === userId) this.checks.delete(id);
    for (const [id, r] of this.reminders) if (r.userId === userId) this.reminders.delete(id);
    if (user) for (const [id, row] of this.inbound) if (row.msg.from === user.phone) this.inbound.delete(id);
  }

  async getFamily(id: string) {
    return this.families.get(id) ?? null;
  }
  async getFamilyByStartCode(code: string) {
    return [...this.families.values()].find((f) => f.startCode === code) ?? null;
  }
  async getFamilyByProviderRef(ref: { customerId?: string; subscriptionId?: string }) {
    return (
      [...this.families.values()].find(
        (f) =>
          (ref.customerId && f.providerCustomerId === ref.customerId) ||
          (ref.subscriptionId && f.providerSubscriptionId === ref.subscriptionId),
      ) ?? null
    );
  }
  async createFamily(family: Family) {
    this.families.set(family.id, { ...family });
    return { ...family };
  }
  async updateFamily(id: string, patch: Partial<Family>) {
    const f = this.families.get(id);
    if (!f) throw new Error(`family ${id} not found`);
    Object.assign(f, patch);
    return { ...f };
  }

  async createCheck(check: Check) {
    this.checks.set(check.id, { ...check });
    return { ...check };
  }
  async getCheck(id: string) {
    return this.checks.get(id) ?? null;
  }

  async createReminder(reminder: Reminder) {
    this.reminders.set(reminder.id, { ...reminder });
    return { ...reminder };
  }
  async dueReminders(now: Date, limit: number) {
    return [...this.reminders.values()]
      .filter((r) => !r.sentAt && new Date(r.dueAt) <= now)
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
      .slice(0, limit);
  }
  async markReminderSent(id: string, sentAt: Date) {
    const r = this.reminders.get(id);
    if (r) r.sentAt = sentAt.toISOString();
  }
}
