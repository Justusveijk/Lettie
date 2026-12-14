import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Check, Family, InboundMessage, Reminder, User } from "../types";
import type { InboundStatus, Store } from "./types";

/* Row <-> object mapping. Column names are snake_case in Postgres. */

type Row = Record<string, unknown>;

const userFromRow = (r: Row): User => ({
  id: r.id as string,
  phone: r.phone as string,
  lang: r.lang as User["lang"],
  consentAt: (r.consent_at as string) ?? null,
  freeUsed: r.free_used as number,
  familyId: (r.family_id as string) ?? null,
  remindersOff: r.reminders_off as boolean,
  lastInboundAt: (r.last_inbound_at as string) ?? null,
  pendingMessage: (r.pending_message as InboundMessage) ?? null,
  createdAt: r.created_at as string,
});

const userToRow = (u: Partial<User>): Row => {
  const map: Record<keyof User, string> = {
    id: "id",
    phone: "phone",
    lang: "lang",
    consentAt: "consent_at",
    freeUsed: "free_used",
    familyId: "family_id",
    remindersOff: "reminders_off",
    lastInboundAt: "last_inbound_at",
    pendingMessage: "pending_message",
    createdAt: "created_at",
  };
  return remap(u, map);
};

const familyFromRow = (r: Row): Family => ({
  id: r.id as string,
  startCode: r.start_code as string,
  status: r.status as Family["status"],
  provider: (r.provider as Family["provider"]) ?? null,
  providerCustomerId: (r.provider_customer_id as string) ?? null,
  providerSubscriptionId: (r.provider_subscription_id as string) ?? null,
  payerEmail: (r.payer_email as string) ?? null,
  currency: r.currency as Family["currency"],
  createdAt: r.created_at as string,
});

const familyToRow = (f: Partial<Family>): Row =>
  remap(f, {
    id: "id",
    startCode: "start_code",
    status: "status",
    provider: "provider",
    providerCustomerId: "provider_customer_id",
    providerSubscriptionId: "provider_subscription_id",
    payerEmail: "payer_email",
    currency: "currency",
    createdAt: "created_at",
  });

const checkFromRow = (r: Row): Check => ({
  id: r.id as string,
  userId: r.user_id as string,
  kind: r.kind as Check["kind"],
  verdict: (r.verdict as Check["verdict"]) ?? null,
  summary: r.summary as string,
  deadline: (r.deadline as string) ?? null,
  deadlineWhat: (r.deadline_what as string) ?? null,
  createdAt: r.created_at as string,
});

const reminderFromRow = (r: Row): Reminder => ({
  id: r.id as string,
  userId: r.user_id as string,
  checkId: (r.check_id as string) ?? null,
  dueAt: r.due_at as string,
  what: r.what as string,
  deadline: r.deadline as string,
  sentAt: (r.sent_at as string) ?? null,
  createdAt: r.created_at as string,
});

function remap<T extends object>(obj: Partial<T>, map: Record<keyof T, string>): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[map[k as keyof T]] = v;
  }
  return out;
}

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export class SupabaseStore implements Store {
  private db: SupabaseClient;

  constructor(url: string, serviceKey: string) {
    this.db = createClient(url, serviceKey, { auth: { persistSession: false } });
  }

  async recordInbound(msg: InboundMessage) {
    const res = await this.db
      .from("inbound_messages")
      .insert({ id: msg.id, phone: msg.from, payload: msg });
    if (res.error) {
      if (res.error.code === "23505") return false; // duplicate key: Meta retried
      throw new Error(res.error.message);
    }
    return true;
  }
  async markInbound(id: string, status: InboundStatus, error?: string) {
    must(await this.db.from("inbound_messages").update({ status, error: error ?? null }).eq("id", id));
  }
  async stuckInbound(olderThan: Date, limit: number) {
    const rows = must(
      await this.db
        .from("inbound_messages")
        .select("payload")
        .eq("status", "queued")
        .lt("received_at", olderThan.toISOString())
        .limit(limit),
    ) as Row[];
    return rows.map((r) => r.payload as InboundMessage);
  }
  async purgeInbound(before: Date) {
    const rows = must(
      await this.db.from("inbound_messages").delete().lt("received_at", before.toISOString()).select("id"),
    ) as Row[];
    return rows.length;
  }

  async getUserByPhone(phone: string) {
    const row = must(await this.db.from("users").select("*").eq("phone", phone).maybeSingle()) as Row | null;
    return row ? userFromRow(row) : null;
  }
  async getUser(id: string) {
    const row = must(await this.db.from("users").select("*").eq("id", id).maybeSingle()) as Row | null;
    return row ? userFromRow(row) : null;
  }
  async createUser(user: User) {
    return userFromRow(must(await this.db.from("users").insert(userToRow(user)).select().single()) as Row);
  }
  async updateUser(id: string, patch: Partial<User>) {
    return userFromRow(
      must(await this.db.from("users").update(userToRow(patch)).eq("id", id).select().single()) as Row,
    );
  }
  async countFamilyMembers(familyId: string) {
    const res = await this.db.from("users").select("id", { count: "exact", head: true }).eq("family_id", familyId);
    if (res.error) throw new Error(res.error.message);
    return res.count ?? 0;
  }
  async usersInFamily(familyId: string) {
    const rows = must(await this.db.from("users").select("*").eq("family_id", familyId)) as Row[];
    return rows.map(userFromRow);
  }
  async deleteUserData(userId: string) {
    const user = await this.getUser(userId);
    if (!user) return;
    must(await this.db.from("inbound_messages").delete().eq("phone", user.phone));
    // checks and reminders cascade
    must(await this.db.from("users").delete().eq("id", userId));
  }

  async getFamily(id: string) {
    const row = must(await this.db.from("families").select("*").eq("id", id).maybeSingle()) as Row | null;
    return row ? familyFromRow(row) : null;
  }
  async getFamilyByStartCode(code: string) {
    const row = must(
      await this.db.from("families").select("*").eq("start_code", code).maybeSingle(),
    ) as Row | null;
    return row ? familyFromRow(row) : null;
  }
  async getFamilyByProviderRef(ref: { customerId?: string; subscriptionId?: string }) {
    let q = this.db.from("families").select("*");
    if (ref.subscriptionId) q = q.eq("provider_subscription_id", ref.subscriptionId);
    else if (ref.customerId) q = q.eq("provider_customer_id", ref.customerId);
    else return null;
    const row = must(await q.maybeSingle()) as Row | null;
    return row ? familyFromRow(row) : null;
  }
  async createFamily(family: Family) {
    return familyFromRow(must(await this.db.from("families").insert(familyToRow(family)).select().single()) as Row);
  }
  async updateFamily(id: string, patch: Partial<Family>) {
    return familyFromRow(
      must(await this.db.from("families").update(familyToRow(patch)).eq("id", id).select().single()) as Row,
    );
  }

  async createCheck(check: Check) {
    const row = {
      id: check.id,
      user_id: check.userId,
      kind: check.kind,
      verdict: check.verdict,
      summary: check.summary,
      deadline: check.deadline,
      deadline_what: check.deadlineWhat,
      created_at: check.createdAt,
    };
    return checkFromRow(must(await this.db.from("checks").insert(row).select().single()) as Row);
  }
  async getCheck(id: string) {
    const row = must(await this.db.from("checks").select("*").eq("id", id).maybeSingle()) as Row | null;
    return row ? checkFromRow(row) : null;
  }

  async createReminder(r: Reminder) {
    const row = {
      id: r.id,
      user_id: r.userId,
      check_id: r.checkId,
      due_at: r.dueAt,
      what: r.what,
      deadline: r.deadline,
      sent_at: r.sentAt,
      created_at: r.createdAt,
    };
    return reminderFromRow(must(await this.db.from("reminders").insert(row).select().single()) as Row);
  }
  async dueReminders(now: Date, limit: number) {
    const rows = must(
      await this.db
        .from("reminders")
        .select("*")
        .is("sent_at", null)
        .lte("due_at", now.toISOString())
        .order("due_at")
        .limit(limit),
    ) as Row[];
    return rows.map(reminderFromRow);
  }
  async markReminderSent(id: string, sentAt: Date) {
    must(await this.db.from("reminders").update({ sent_at: sentAt.toISOString() }).eq("id", id));
  }
}
