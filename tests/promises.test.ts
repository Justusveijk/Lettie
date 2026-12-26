import { afterEach, describe, expect, it, vi } from "vitest";
import { applyPaymentEvent, sendMonthlyOverviews } from "@/lib/engine";
import { createPendingFamily } from "@/lib/families";
import { MollieProvider } from "@/lib/payments";
import { isPaying } from "@/lib/plan";
import type { User } from "@/lib/types";
import { askLettie, followUp } from "@/lib/web/ask";
import type { WebDeps } from "@/lib/web/deps";
import { ResendEmailSender } from "@/lib/web/email";
import { checkPayments, mayWithdraw, withdraw } from "@/lib/web/payments";
import { addOwnReminder, sendWebReminders } from "@/lib/web/reminders";
import { setup } from "./helpers";

/** What the home page and the videos promise, checked in the web app (no WhatsApp numbers involved). */

function web(nowIso = "2027-01-10T09:00:00Z") {
  const ctx = setup(nowIso);
  const deps: WebDeps = { store: ctx.store, analyzer: ctx.analyzer, transcriber: null, email: ctx.email, now: ctx.deps.now };
  const person = (id: string, over: Partial<User> = {}) =>
    ctx.store.createUser({
      id, phone: "", email: `${id}@example.nl`, name: id, lang: "nl", consentAt: nowIso, freeUsed: 0, familyId: null, remindersOff: false,
      lastInboundAt: null, pendingMessage: null, createdAt: nowIso, shareWithFamily: false, ...over,
    });
  return { ...ctx, web: deps, person };
}

async function family(status: "active" | "pending" = "active") {
  const ctx = web();
  const fam = await createPendingFamily(ctx.store, { email: "kim@example.nl", currency: "EUR" });
  await ctx.store.updateFamily(fam.id, { status });
  const kim = await ctx.person("kim", { familyId: fam.id });
  const mum = await ctx.person("joke", { familyId: fam.id, shareWithFamily: true });
  return { ...ctx, fam, kim, mum };
}

const scam = { kind: "scam_check" as const, verdict: "scam_signs" as const, reply: "Niet betalen. Dit is oplichting." };

describe("family gets a sign when a parent receives a scam message", () => {
  it("mails the others, without what the message said, at most once a day", async () => {
    const f = await family();
    f.analyzer.next = scam;
    await askLettie(f.web, f.mum, "Hoi mam, nieuw nummer, maak 480 euro over", null);
    await askLettie(f.web, f.mum, "Nog een keer", null);
    expect(f.email.outbox.map((m) => m.to)).toEqual(["kim@example.nl"]);
    expect(f.email.outbox[0].text).toContain("joke");
    expect(f.email.outbox[0].text).not.toContain("480");
  });

  it("only when they chose to share, and only with the plan", async () => {
    const f = await family();
    f.analyzer.next = scam;
    await askLettie(f.web, f.kim, "Is dit echt?", null);
    const g = await family("pending");
    g.analyzer.next = scam;
    await askLettie(g.web, g.mum, "Is dit echt?", null);
    expect([...f.email.outbox, ...g.email.outbox]).toEqual([]);
  });

  it("the answer still arrives when the mail fails", async () => {
    const f = await family();
    f.analyzer.next = scam;
    f.email.send = async () => { throw new Error("down"); };
    expect((await askLettie(f.web, f.mum, "Is dit echt?", null)).status).toBe("ok");
  });
});

describe("monthly overview", () => {
  it("comes by email for people who use the app, once", async () => {
    const f = await family();
    f.analyzer.next = { kind: "letter" };
    await askLettie(f.web, f.mum, "Wat is dit?", null);
    f.setNow("2027-02-01T10:00:00Z");
    expect(await sendMonthlyOverviews(f.deps)).toBe(1);
    expect(await sendMonthlyOverviews(f.deps)).toBe(0);
    expect(f.email.outbox).toHaveLength(1);
    expect(f.email.outbox[0]).toMatchObject({ to: "joke@example.nl" });
    expect(f.email.outbox[0].text).toContain("1 brief uitgelegd");
  });
});

describe("having a letter written", () => {
  it("a follow-up question can ask for one, and the text is kept", async () => {
    const f = await family();
    f.analyzer.next = { kind: "letter" };
    const r = await askLettie(f.web, f.mum, "Wat is dit?", null);
    if (r.status !== "ok") throw new Error(r.status);
    f.analyzer.next = { kind: "reply_writing", reply: "Ik heb een bezwaar geschreven.", draft: "Geachte heer, mevrouw, ik maak bezwaar." };
    const a = await followUp(f.web, f.mum, r.check.id, "Schrijf een bezwaar");
    expect(a.status === "ok" && a.check.thread!.find((t) => t.role === "draft")?.text).toContain("ik maak bezwaar");
    // "Kan het korter?": Lettie sees the text she wrote, and the new one replaces it.
    f.analyzer.next = { ...f.analyzer.next, draft: "Ik maak bezwaar." };
    const b = await followUp(f.web, f.mum, r.check.id, "Kan het korter?");
    expect(JSON.stringify(f.analyzer.calls.at(-1))).toContain("Geachte heer, mevrouw");
    expect(b.status === "ok" && b.check.thread!.filter((t) => t.role === "draft").map((t) => t.text)).toEqual(["Ik maak bezwaar."]);
  });

  it("without the plan: one letter free (with changes), then the plan is offered", async () => {
    const f = await family("pending");
    f.analyzer.next = { kind: "reply_writing", draft: "Eerste brief." };
    const r = await askLettie(f.web, f.mum, "Schrijf een opzegging", null);
    if (r.status !== "ok") throw new Error(r.status);
    f.analyzer.next = { kind: "reply_writing", draft: "Kortere brief." };
    const a = await followUp(f.web, f.mum, r.check.id, "Kan het korter?");
    expect(a.status === "ok" && a.check.thread!.some((t) => t.role === "draft" && t.text === "Kortere brief.")).toBe(true);
    f.analyzer.next = { kind: "letter", draft: null };
    const other = await askLettie(f.web, f.mum, "Wat is dit?", null);
    if (other.status !== "ok") throw new Error(other.status);
    f.analyzer.next = { kind: "reply_writing", draft: "Tweede brief." };
    const b = await followUp(f.web, f.mum, other.check.id, "Schrijf een bezwaar");
    expect(b.status === "ok" && JSON.stringify(b.check.thread)).not.toContain("Tweede brief");
    expect(b.status === "ok" && b.check.thread!.at(-1)!.text).toContain("/app/abonnement");
  });

  it("keeps the date of a letter you have to answer, so you can be reminded", async () => {
    const f = await family();
    f.analyzer.next = { kind: "reply_writing", draft: "Bezwaar.", deadline: { date: "2027-02-10", what: "bezwaar maken" } };
    const r = await askLettie(f.web, f.mum, "Schrijf een bezwaar", null);
    expect(r.status === "ok" && r.check.deadline).toBe("2027-02-10");
  });
});

describe("reminder mails", () => {
  it("one address that fails doesn't stop the others, and is tried again", async () => {
    const f = await family();
    await addOwnReminder(f.web, f.mum, { what: "belasting betalen", date: "2027-01-12", daysBefore: 1 });
    await addOwnReminder(f.web, f.kim, { what: "tandarts", date: "2027-01-12", daysBefore: 1 });
    f.setNow("2027-01-11T10:00:00Z");
    const send = f.email.send.bind(f.email);
    f.email.send = async (m) => { if (m.to === "joke@example.nl") throw new Error("down"); return send(m); };
    await sendWebReminders(f.web);
    expect(f.email.outbox.map((m) => m.subject)).toContain("Herinnering: tandarts");
    f.email.send = send;
    await sendWebReminders(f.web);
    expect(f.email.outbox.filter((m) => m.to === "joke@example.nl")).toHaveLength(1);
  });

  it("waits and tries again when the mail service says it is too busy", async () => {
    vi.useFakeTimers();
    const statuses = [429, 200];
    const fetchImpl = vi.fn(async () => new Response("{}", { status: statuses.shift() }));
    const done = new ResendEmailSender("k", "x@y.nl", fetchImpl as unknown as typeof fetch).send({ to: "a@b.nl", subject: "s", text: "t" });
    await vi.runAllTimersAsync();
    await done;
    vi.useRealTimers();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

// ---------------- paying ----------------

type Pay = Record<string, unknown> & { id: string };
function mollie(payments: Pay[]) {
  const subs: { id: string; status: string; metadata?: unknown }[] = [];
  const provider = new MollieProvider("test_dummy");
  (provider as unknown as { mollie: unknown }).mollie = {
    payments: { get: async (id: string) => payments.find((p) => p.id === id), page: async () => payments },
    customerPayments: { page: async () => payments.filter((p) => p.customerId) },
    customerSubscriptions: {
      page: async () => subs.map((s) => ({ ...s })),
      create: async (p: { metadata?: { paymentId?: string } }) => {
        // Mollie's idempotency key: the same payment gives the same subscription back.
        const same = subs.find((s) => (s.metadata as { paymentId?: string })?.paymentId === p.metadata?.paymentId);
        if (same) return same;
        subs.push({ id: `sub_${subs.length + 1}`, status: "active", ...p });
        return subs.at(-1);
      },
      cancel: async (id: string) => { subs.find((s) => s.id === id)!.status = "canceled"; },
    },
  };
  return { provider, subs };
}
const eur = (value: string) => ({ currency: "EUR", value });
const paid = (familyId: string, over: Record<string, unknown> = {}): Pay => ({
  id: "tr_1", status: "paid", sequenceType: "first", customerId: "cst_1", amount: eur("12.99"),
  createdAt: "2027-01-10T08:59:00Z", paidAt: "2027-01-10T09:00:00Z", metadata: { familyId, kind: "first", interval: "month" }, ...over,
});
async function buyer(payments: (id: string) => Pay[]) {
  const f = await family("pending");
  await f.store.updateFamily(f.fam.id, { providerCustomerId: "cst_1", provider: "mollie" });
  const m = mollie(payments(f.fam.id));
  const get = async () => (await f.store.getFamily(f.fam.id))!;
  return { ...f, ...m, get };
}

describe("coming back from the bank", () => {
  it("the plan starts at once, also when Mollie's own message is late", async () => {
    const f = await buyer((id) => [paid(id)]);
    await checkPayments(f.deps, f.provider, await f.get());
    expect(isPaying(await f.get(), new Date("2027-01-10T09:01:00Z"))).toBe(true);
    expect(f.subs).toHaveLength(1);
  });

  it("both at the same moment give one running subscription", async () => {
    const f = await buyer((id) => [paid(id)]);
    await Promise.all([f.provider.handleWebhook("id=tr_1"), f.provider.handleWebhook("id=tr_1")]);
    expect(f.subs.map((s) => s.status)).toEqual(["active"]);
  });

  it("bought questions arrive once", async () => {
    const f = await buyer((id) => [paid(id, { id: "tr_p", customerId: undefined, sequenceType: "oneoff", amount: eur("4.99"), metadata: { familyId: id, kind: "pack", questions: 3 } })]);
    await checkPayments(f.deps, f.provider, await f.get());
    await checkPayments(f.deps, f.provider, await f.get());
    expect(await f.store.creditsBought(f.fam.id)).toBe(3);
  });

  it("someone else's payment, or one that didn't go through, changes nothing", async () => {
    const f = await buyer((id) => [paid(id, { status: "canceled" }), paid("other", { id: "tr_2" })]);
    await checkPayments(f.deps, f.provider, await f.get());
    expect((await f.get()).status).toBe("pending");
  });

  it("an old payment doesn't bring back a plan that stopped after a failed one", async () => {
    const f = await buyer((id) => [paid(id)]);
    await checkPayments(f.deps, f.provider, await f.get());
    f.setNow("2027-02-12T09:00:00Z");
    await applyPaymentEvent(f.deps, { type: "past_due", familyId: f.fam.id }, "mollie");
    await checkPayments(f.deps, f.provider, await f.get());
    expect((await f.get()).status).toBe("past_due");
  });
});

describe("mail after paying", () => {
  it("says what was bought, what comes next and how to stop, once", async () => {
    const f = await buyer((id) => [paid(id)]);
    await checkPayments(f.deps, f.provider, await f.get());
    await checkPayments(f.deps, f.provider, await f.get());
    const mails = f.email.outbox.filter((m) => m.to === "kim@example.nl");
    expect(mails).toHaveLength(1);
    for (const s of ["€12,99", "10 februari 2027", "opzeggen", "14 dagen", "/voorwaarden"]) expect(mails[0].text).toContain(s);
  });
});

describe("14 days to change your mind", () => {
  it("stops the plan at once, confirms by mail and tells Lettie's mailbox to pay back", async () => {
    const f = await buyer((id) => [paid(id)]);
    await checkPayments(f.deps, f.provider, await f.get());
    f.email.outbox.length = 0;
    f.setNow("2027-01-20T09:00:00Z");
    expect(await mayWithdraw(f.deps, f.provider, await f.get(), f.kim)).toBe(true);
    expect(await withdraw(f.deps, f.provider, await f.get(), f.kim)).toBe(true);
    expect(isPaying(await f.get(), new Date("2027-01-20T09:00:01Z"))).toBe(false);
    expect(f.subs[0].status).toBe("canceled");
    expect(f.email.outbox.map((m) => m.to)).toEqual(["lettie@numinalabs.app", "kim@example.nl"]);
    expect(f.email.outbox[0].text).toContain("cst_1");
  });

  it("only for the payer, and not after the 14 days or a later monthly payment", async () => {
    const f = await buyer((id) => [paid(id), paid(id, { id: "tr_feb", sequenceType: "recurring", metadata: {}, createdAt: "2027-02-10T03:00:00Z", paidAt: "2027-02-12T03:00:00Z" })]);
    await checkPayments(f.deps, f.provider, await f.get());
    f.setNow("2027-01-12T09:00:00Z");
    expect(await mayWithdraw(f.deps, f.provider, await f.get(), f.mum)).toBe(false);
    f.setNow("2027-02-13T09:00:00Z");
    await f.store.updateFamily(f.fam.id, { paidUntil: "2027-03-12T03:00:00Z" });
    expect(await mayWithdraw(f.deps, f.provider, await f.get(), f.kim)).toBe(false);
    expect(await withdraw(f.deps, f.provider, await f.get(), f.kim)).toBe(false);
    expect(f.subs[0].status).toBe("active");
  });
});

afterEach(() => vi.useRealTimers());
