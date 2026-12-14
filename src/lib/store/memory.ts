import type { Check, Family, InboundMessage, Reminder, User } from "../types";
import type { InboundStatus, LoginToken, Store, WebSession } from "./types";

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
  sessions = new Map<string, WebSession>();
  loginTokens = new Map<string, LoginToken>();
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
    if (!phone) return null;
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
    for (const [id, s] of this.sessions) if (s.userId === userId) this.sessions.delete(id);
    for (const [id, t] of this.loginTokens) if (t.userId === userId || t.createdBy === userId) this.loginTokens.delete(id);
    if (user?.email) for (const [id, t] of this.loginTokens) if (t.email === user.email) this.loginTokens.delete(id);
    if (user?.phone) for (const [id, row] of this.inbound) if (row.msg.from === user.phone) this.inbound.delete(id);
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
      .filter((r) => (r.channel ?? "whatsapp") === "whatsapp" && !r.sentAt && new Date(r.dueAt) <= now)
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
      .slice(0, limit);
  }
  async markReminderSent(id: string, sentAt: Date) {
    const r = this.reminders.get(id);
    if (r) r.sentAt = sentAt.toISOString();
  }

  // ---------------- web app ----------------
  async getUserByEmail(email: string) {
    const e = email.toLowerCase();
    const u = [...this.users.values()].find((x) => x.email?.toLowerCase() === e);
    return u ? { ...u } : null;
  }
  async listChecks(userId: string, limit: number) {
    return [...this.checks.values()]
      .filter((c) => c.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((c) => ({ ...c }));
  }
  async updateCheck(id: string, patch: Partial<Check>) {
    const c = this.checks.get(id);
    if (!c) throw new Error(`check ${id} not found`);
    Object.assign(c, patch);
    return { ...c };
  }
  async listReminders(userId: string, opts?: { includeDone?: boolean }) {
    const mine = [...this.reminders.values()].filter((r) => r.userId === userId);
    const open = mine.filter((r) => !r.doneAt).sort((a, b) => a.deadline.localeCompare(b.deadline));
    const done = opts?.includeDone
      ? mine.filter((r) => r.doneAt).sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? ""))
      : [];
    return [...open, ...done].map((r) => ({ ...r }));
  }
  async getReminder(id: string) {
    const r = this.reminders.get(id);
    return r ? { ...r } : null;
  }
  async updateReminder(id: string, patch: Partial<Reminder>) {
    const r = this.reminders.get(id);
    if (!r) throw new Error(`reminder ${id} not found`);
    Object.assign(r, patch);
    return { ...r };
  }
  async deleteReminder(id: string) {
    this.reminders.delete(id);
  }
  async forgetAnswers(before: Date, userId?: string) {
    let n = 0;
    for (const c of this.checks.values()) {
      const u = this.users.get(c.userId);
      const off = userId ? c.userId === userId : u?.keepAnswers === false;
      if (off && c.channel === "web" && new Date(c.createdAt) < before && (c.reply || c.thread?.length)) {
        c.reply = null;
        c.thread = [];
        n++;
      }
    }
    return n;
  }
  async dueWebReminders(now: Date, limit: number) {
    return [...this.reminders.values()]
      .filter((r) => r.channel === "web" && !r.sentAt && !r.doneAt && new Date(r.dueAt) <= now)
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
      .slice(0, limit);
  }

  async createSession(session: WebSession) {
    this.sessions.set(session.id, { ...session });
  }
  async getSession(id: string) {
    const s = this.sessions.get(id);
    return s ? { ...s } : null;
  }
  async deleteSession(id: string) {
    this.sessions.delete(id);
  }

  async createLoginToken(token: LoginToken) {
    this.loginTokens.set(token.id, { ...token });
  }
  async getLoginTokenByHash(secretHash: string) {
    const t = [...this.loginTokens.values()].find((x) => x.secretHash === secretHash);
    return t ? { ...t } : null;
  }
  async updateLoginToken(id: string, patch: Partial<LoginToken>) {
    const t = this.loginTokens.get(id);
    if (t) Object.assign(t, patch);
  }
  async latestEmailCode(email: string) {
    const t = [...this.loginTokens.values()]
      .filter((x) => x.kind === "email_code" && x.email === email && !x.usedAt)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return t ? { ...t } : null;
  }
  async countEmailCodes(email: string, since: Date) {
    return [...this.loginTokens.values()].filter(
      (x) => x.kind === "email_code" && x.email === email && new Date(x.createdAt) >= since,
    ).length;
  }
}
