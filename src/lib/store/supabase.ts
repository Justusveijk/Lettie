import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AnswerReport, Check, CreditPurchase, Family, InboundMessage, Reminder, User, VaultItem, WaitlistEntry } from "../types";
import { stripContent } from "../privacy";
import { REPORT_DAYS, UNCONSENTED_DAYS, WAITLIST_DAYS, type InboundStatus, type LimitResult, type LoginToken, type PurgeResult, type Store, type WebSession } from "./types";

/* Row <-> object mapping. Column names are snake_case in Postgres. */

type Row = Record<string, unknown>;

const userFromRow = (r: Row): User => ({
  id: r.id as string,
  phone: (r.phone as string) ?? "", // web-only users have no phone
  lang: r.lang as User["lang"],
  consentAt: (r.consent_at as string) ?? null,
  freeUsed: r.free_used as number,
  familyId: (r.family_id as string) ?? null,
  remindersOff: r.reminders_off as boolean,
  lastInboundAt: (r.last_inbound_at as string) ?? null,
  pendingMessage: (r.pending_message as InboundMessage) ?? null,
  createdAt: r.created_at as string,
  email: (r.email as string) ?? null,
  name: (r.name as string) ?? null,
  shareWithFamily: (r.share_with_family as boolean) ?? false,
  managedByFamily: (r.managed_by_family as boolean) ?? false,
  keepAnswers: (r.keep_answers as boolean) ?? true,
  allowFamilyLink: (r.allow_family_link as boolean) ?? true,
  familyLinkBy: (r.family_link_by as string) ?? null,
  addressForm: (r.address_form as User["addressForm"]) ?? null,
  country: (r.country as string) ?? null,
  timezone: (r.timezone as string) ?? null,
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
    email: "email",
    name: "name",
    shareWithFamily: "share_with_family",
    managedByFamily: "managed_by_family",
    keepAnswers: "keep_answers",
    allowFamilyLink: "allow_family_link",
    familyLinkBy: "family_link_by",
    addressForm: "address_form",
    country: "country",
    timezone: "timezone",
  };
  const row = remap(u, map);
  if (row.phone === "") row.phone = null;
  return row;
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
  interval: (r.billing_interval as Family["interval"]) ?? "month",
  pastDueSince: (r.past_due_since as string) ?? null,
  paidUntil: (r.paid_until as string) ?? null,
  extraSeats: (r.extra_seats as number) ?? 0,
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
    interval: "billing_interval",
    pastDueSince: "past_due_since",
    paidUntil: "paid_until",
    extraSeats: "extra_seats",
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
  channel: (r.channel as Check["channel"]) ?? "whatsapp",
  reply: (r.reply as string) ?? null,
  thread: (r.thread as Check["thread"]) ?? [],
});

const checkToRow = (c: Partial<Check>): Row =>
  remap(c, {
    id: "id",
    userId: "user_id",
    kind: "kind",
    verdict: "verdict",
    summary: "summary",
    deadline: "deadline",
    deadlineWhat: "deadline_what",
    createdAt: "created_at",
    channel: "channel",
    reply: "reply",
    thread: "thread",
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
  channel: (r.channel as Reminder["channel"]) ?? "whatsapp",
  doneAt: (r.done_at as string) ?? null,
});

const vaultFromRow = (r: Row): VaultItem => ({
  id: r.id as string,
  userId: r.user_id as string,
  shop: r.shop as string,
  item: r.item as string,
  purchaseDate: (r.purchase_date as string) ?? null,
  amount: (r.amount as string) ?? null,
  warrantyUntil: (r.warranty_until as string) ?? null,
  createdAt: r.created_at as string,
});

const reminderToRow = (r: Partial<Reminder>): Row =>
  remap(r, {
    id: "id",
    userId: "user_id",
    checkId: "check_id",
    dueAt: "due_at",
    what: "what",
    deadline: "deadline",
    sentAt: "sent_at",
    createdAt: "created_at",
    channel: "channel",
    doneAt: "done_at",
  });

const sessionFromRow = (r: Row): WebSession => ({
  id: r.id as string,
  userId: r.user_id as string,
  createdAt: r.created_at as string,
  expiresAt: r.expires_at as string,
});

const tokenFromRow = (r: Row): LoginToken => ({
  id: r.id as string,
  secretHash: r.secret_hash as string,
  kind: r.kind as LoginToken["kind"],
  email: (r.email as string) ?? null,
  userId: (r.user_id as string) ?? null,
  familyId: (r.family_id as string) ?? null,
  name: (r.name as string) ?? null,
  createdBy: (r.created_by as string) ?? null,
  attempts: r.attempts as number,
  expiresAt: r.expires_at as string,
  usedAt: (r.used_at as string) ?? null,
  createdAt: r.created_at as string,
});

const tokenToRow = (t: Partial<LoginToken>): Row =>
  remap(t, {
    id: "id",
    secretHash: "secret_hash",
    kind: "kind",
    email: "email",
    userId: "user_id",
    familyId: "family_id",
    name: "name",
    createdBy: "created_by",
    attempts: "attempts",
    expiresAt: "expires_at",
    usedAt: "used_at",
    createdAt: "created_at",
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
    const patch: Row = { status, error: error ?? null };
    if (status !== "queued") {
      // Handled: drop the words, captions and profile name; keep only ids for idempotency.
      const row = must(await this.db.from("inbound_messages").select("payload").eq("id", id).maybeSingle()) as Row | null;
      if (row?.payload) patch.payload = stripContent(row.payload as InboundMessage);
    }
    must(await this.db.from("inbound_messages").update(patch).eq("id", id));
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
    if (!phone) return null;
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
    if (user.phone) must(await this.db.from("inbound_messages").delete().eq("phone", user.phone));
    if (user.email) must(await this.db.from("login_tokens").delete().eq("email", user.email));
    if (user.email) must(await this.db.from("waitlist").delete().eq("email", user.email));
    // checks, reminders, web sessions and sign-in links cascade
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
  async addCreditPurchase(p: CreditPurchase) {
    const rows = must(
      await this.db
        .from("credit_purchases")
        .upsert(
          { payment_id: p.paymentId, family_id: p.familyId, questions: p.questions, amount_cents: p.amountCents, created_at: p.createdAt },
          { onConflict: "payment_id", ignoreDuplicates: true },
        )
        .select("payment_id"),
    ) as Row[] | null;
    return (rows?.length ?? 0) > 0;
  }
  async removeCreditPurchase(paymentId: string) {
    const rows = must(await this.db.from("credit_purchases").delete().eq("payment_id", paymentId).select("payment_id")) as Row[] | null;
    return (rows?.length ?? 0) > 0;
  }
  async creditsBought(familyId: string) {
    const rows = must(await this.db.from("credit_purchases").select("questions").eq("family_id", familyId)) as Row[] | null;
    return (rows ?? []).reduce((n, r) => n + Number(r.questions), 0);
  }
  async updateFamily(id: string, patch: Partial<Family>) {
    return familyFromRow(
      must(await this.db.from("families").update(familyToRow(patch)).eq("id", id).select().single()) as Row,
    );
  }

  async createCheck(check: Check) {
    return checkFromRow(must(await this.db.from("checks").insert(checkToRow(check)).select().single()) as Row);
  }
  async createReport(r: AnswerReport) {
    must(
      await this.db
        .from("answer_reports")
        .insert({ id: r.id, user_id: r.userId, check_id: r.checkId, kind: r.kind, what: r.what, created_at: r.createdAt }),
    );
  }
  async joinWaitlist(w: WaitlistEntry) {
    must(
      await this.db
        .from("waitlist")
        .upsert({ email: w.email, name: w.name, lang: w.lang, created_at: w.createdAt }, { onConflict: "email", ignoreDuplicates: true }),
    );
  }
  async getCheck(id: string) {
    const row = must(await this.db.from("checks").select("*").eq("id", id).maybeSingle()) as Row | null;
    return row ? checkFromRow(row) : null;
  }

  async createVaultItem(v: VaultItem) {
    const row = {
      id: v.id,
      user_id: v.userId,
      shop: v.shop,
      item: v.item,
      purchase_date: v.purchaseDate,
      amount: v.amount,
      warranty_until: v.warrantyUntil,
      created_at: v.createdAt,
    };
    return vaultFromRow(must(await this.db.from("vault_items").insert(row).select().single()) as Row);
  }
  async listVaultItems(userId: string) {
    const rows = must(await this.db.from("vault_items").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(200)) as Row[];
    return rows.map(vaultFromRow);
  }
  async activeFamilyIds() {
    const rows = must(await this.db.from("families").select("id").in("status", ["active", "past_due"])) as Row[];
    return rows.map((r) => r.id as string);
  }
  async createReminder(r: Reminder) {
    return reminderFromRow(must(await this.db.from("reminders").insert(reminderToRow(r)).select().single()) as Row);
  }
  async dueReminders(now: Date, limit: number) {
    const rows = must(
      await this.db
        .from("reminders")
        .select("*")
        .eq("channel", "whatsapp")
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

  // ---------------- web app ----------------
  async getUserByEmail(email: string) {
    const row = must(
      await this.db.from("users").select("*").eq("email", email.toLowerCase()).maybeSingle(),
    ) as Row | null;
    return row ? userFromRow(row) : null;
  }
  async listChecks(userId: string, limit: number) {
    const rows = must(
      await this.db.from("checks").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(limit),
    ) as Row[];
    return rows.map(checkFromRow);
  }
  async updateCheck(id: string, patch: Partial<Check>) {
    return checkFromRow(must(await this.db.from("checks").update(checkToRow(patch)).eq("id", id).select().single()) as Row);
  }
  async listReminders(userId: string, opts?: { includeDone?: boolean }) {
    const open = must(
      await this.db.from("reminders").select("*").eq("user_id", userId).is("done_at", null).order("deadline"),
    ) as Row[];
    const done = opts?.includeDone
      ? (must(
          await this.db
            .from("reminders")
            .select("*")
            .eq("user_id", userId)
            .not("done_at", "is", null)
            .order("done_at", { ascending: false })
            .limit(20),
        ) as Row[])
      : [];
    return [...open, ...done].map(reminderFromRow);
  }
  async getReminder(id: string) {
    const row = must(await this.db.from("reminders").select("*").eq("id", id).maybeSingle()) as Row | null;
    return row ? reminderFromRow(row) : null;
  }
  async updateReminder(id: string, patch: Partial<Reminder>) {
    return reminderFromRow(
      must(await this.db.from("reminders").update(reminderToRow(patch)).eq("id", id).select().single()) as Row,
    );
  }
  async deleteReminder(id: string) {
    must(await this.db.from("reminders").delete().eq("id", id));
  }
  async forgetAnswers(before: Date, userId?: string) {
    let ids: string[];
    if (userId) ids = [userId];
    else {
      const rows = must(await this.db.from("users").select("id").eq("keep_answers", false)) as Row[];
      ids = rows.map((r) => r.id as string);
    }
    if (ids.length === 0) return 0;
    const rows = must(
      await this.db
        .from("checks")
        .update({ reply: null, thread: [] })
        .in("user_id", ids)
        .eq("channel", "web")
        .not("reply", "is", null)
        .lt("created_at", before.toISOString())
        .select("id"),
    ) as Row[];
    return rows.length;
  }
  async dueWebReminders(now: Date, limit: number) {
    const rows = must(
      await this.db
        .from("reminders")
        .select("*")
        .eq("channel", "web")
        .is("sent_at", null)
        .is("done_at", null)
        .lte("due_at", now.toISOString())
        .order("due_at")
        .limit(limit),
    ) as Row[];
    return rows.map(reminderFromRow);
  }

  async createSession(s: WebSession) {
    must(
      await this.db
        .from("web_sessions")
        .insert({ id: s.id, user_id: s.userId, created_at: s.createdAt, expires_at: s.expiresAt }),
    );
  }
  async getSession(id: string) {
    const row = must(await this.db.from("web_sessions").select("*").eq("id", id).maybeSingle()) as Row | null;
    return row ? sessionFromRow(row) : null;
  }
  async deleteSession(id: string) {
    must(await this.db.from("web_sessions").delete().eq("id", id));
  }
  async deleteOtherSessions(userId: string, keepId: string | null) {
    let q = this.db.from("web_sessions").delete().eq("user_id", userId);
    if (keepId) q = q.neq("id", keepId);
    must(await q);
  }

  async createLoginToken(t: LoginToken) {
    must(await this.db.from("login_tokens").insert(tokenToRow(t)));
  }
  async getLoginTokenByHash(secretHash: string) {
    const row = must(
      await this.db.from("login_tokens").select("*").eq("secret_hash", secretHash).maybeSingle(),
    ) as Row | null;
    return row ? tokenFromRow(row) : null;
  }
  async updateLoginToken(id: string, patch: Partial<LoginToken>) {
    must(await this.db.from("login_tokens").update(tokenToRow(patch)).eq("id", id));
  }
  async latestEmailCode(email: string) {
    const row = must(
      await this.db
        .from("login_tokens")
        .select("*")
        .eq("kind", "email_code")
        .eq("email", email)
        .is("used_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ) as Row | null;
    return row ? tokenFromRow(row) : null;
  }
  async countEmailCodes(email: string, since: Date) {
    const res = await this.db
      .from("login_tokens")
      .select("id", { count: "exact", head: true })
      .eq("kind", "email_code")
      .eq("email", email)
      .gte("created_at", since.toISOString());
    if (res.error) throw new Error(res.error.message);
    return res.count ?? 0;
  }

  async claimLoginToken(id: string, usedAt: string) {
    const rows = must(
      await this.db.from("login_tokens").update({ used_at: usedAt }).eq("id", id).is("used_at", null).select("id"),
    ) as Row[];
    return rows.length === 1;
  }
  async bumpLoginAttempts(id: string, expected: number) {
    const rows = must(
      await this.db.from("login_tokens").update({ attempts: expected + 1 }).eq("id", id).eq("attempts", expected).select("id"),
    ) as Row[];
    return rows.length === 1;
  }
  async revokeMemberLinks(userId: string) {
    must(
      await this.db
        .from("login_tokens")
        .update({ used_at: new Date().toISOString() })
        .eq("kind", "link")
        .eq("user_id", userId)
        .is("used_at", null),
    );
  }

  async hitLimit(key: string, windowSeconds: number, limit: number): Promise<LimitResult> {
    const rows = must(
      await this.db.rpc("lettie_hit_limit", { p_key: key, p_window_seconds: Math.round(windowSeconds), p_limit: limit }),
    ) as { allowed: boolean; hits: number }[];
    const r = rows?.[0];
    return { allowed: !!r?.allowed, count: r?.hits ?? 0 };
  }
  async peekLimit(key: string) {
    const row = must(
      await this.db.from("rate_limits").select("hits, expires_at").eq("key", key).maybeSingle(),
    ) as Row | null;
    if (!row || new Date(row.expires_at as string) <= new Date()) return 0;
    return row.hits as number;
  }
  async refundLimit(key: string) {
    must(await this.db.rpc("lettie_refund_limit", { p_key: key }));
  }
  async purgeExpired(now: Date): Promise<PurgeResult> {
    const iso = now.toISOString();
    const count = (rows: unknown) => (rows as Row[] | null)?.length ?? 0;
    const sessions = count(must(await this.db.from("web_sessions").delete().lt("expires_at", iso).select("id")));
    const loginTokens = count(
      must(
        await this.db
          .from("login_tokens")
          .delete()
          .lt("expires_at", new Date(now.getTime() - 24 * 3600 * 1000).toISOString())
          .select("id"),
      ),
    );
    const limits = count(must(await this.db.from("rate_limits").delete().lt("expires_at", iso).select("key")));
    const reportCutoff = new Date(now.getTime() - REPORT_DAYS * 24 * 3600 * 1000).toISOString();
    const reports = count(must(await this.db.from("answer_reports").delete().lt("created_at", reportCutoff).select("id")));
    const waitlistCutoff = new Date(now.getTime() - WAITLIST_DAYS * 24 * 3600 * 1000).toISOString();
    const waitlist = count(must(await this.db.from("waitlist").delete().lt("created_at", waitlistCutoff).select("email")));
    const cutoff = new Date(now.getTime() - UNCONSENTED_DAYS * 24 * 3600 * 1000).toISOString();
    const stale = must(
      await this.db.from("users").select("id").is("consent_at", null).lt("created_at", cutoff).limit(500),
    ) as Row[];
    for (const u of stale) await this.deleteUserData(u.id as string);
    return { sessions, loginTokens, limits, unconsentedUsers: stale.length, reports, waitlist };
  }
}
