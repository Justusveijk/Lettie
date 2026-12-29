import { afterEach, describe, expect, it } from "vitest";
import {
  createInvite,
  createMemberLink,
  peekInvite,
  redeemInvite,
  redeemMemberLink,
  requestEmailCode,
  startSession,
  userForSession,
  verifyEmailCode,
} from "@/lib/web/accounts";
import { answerFor, answerIdFor, askLettie, followUp, MAX_FOLLOW_UPS } from "@/lib/web/ask";
import { entitlement } from "@/lib/plan";
import type { WebDeps } from "@/lib/web/deps";
import { familyOverview } from "@/lib/web/family";
import { addOwnReminder, deleteReminder, remindFromCheck, sendWebReminders, setReminderDone } from "@/lib/web/reminders";
import { InMemoryStore } from "@/lib/store/memory";
import { sendDueReminders } from "@/lib/engine";
import { CheckedEmailSender, setup } from "./helpers";

function webSetup(nowIso = "2027-01-10T09:00:00Z") {
  const base = setup(nowIso);
  const email = new CheckedEmailSender();
  let now = new Date(nowIso);
  base.store.now = () => now;
  const deps: WebDeps = { store: base.store, analyzer: base.analyzer, transcriber: null, email, now: () => now };
  return {
    ...base,
    email,
    deps,
    setNow(iso: string) {
      now = new Date(iso);
      base.setNow(iso);
    },
  };
}

async function signedUp(ctx: ReturnType<typeof webSetup>, email = "joke@example.nl") {
  await requestEmailCode(ctx.deps, email);
  const code = ctx.email.outbox.at(-1)!.subject.match(/\d{6}/)![0];
  const res = await verifyEmailCode(ctx.deps, email, code);
  if (!res.ok) throw new Error("sign up failed");
  return res.user;
}

afterEach(() => {
  delete process.env.LETTIE_FREE_CHECKS;
});

describe("email sign-in", () => {
  it("mails a 6-digit code and creates a consented web user on the right code", async () => {
    const ctx = webSetup();
    const res = await requestEmailCode(ctx.deps, " Joke@Example.nl ");
    expect(res.ok).toBe(true);
    expect(ctx.email.outbox[0].to).toBe("joke@example.nl");
    const code = ctx.email.outbox[0].subject.match(/\d{6}/)![0];
    const v = await verifyEmailCode(ctx.deps, "joke@example.nl", code);
    expect(v.ok && v.isNew).toBe(true);
    expect(v.ok && v.user.consentAt).toBeTruthy();
    expect(v.ok && v.user.phone).toBe("");
    // signing in again finds the same person
    await requestEmailCode(ctx.deps, "joke@example.nl");
    const code2 = ctx.email.outbox[1].subject.match(/\d{6}/)![0];
    const v2 = await verifyEmailCode(ctx.deps, "JOKE@example.nl", code2);
    expect(v2.ok && !v2.isNew && v2.user.id).toBe(v.ok && v.user.id);
  });

  it("never stores the code itself", async () => {
    const ctx = webSetup();
    await requestEmailCode(ctx.deps, "joke@example.nl");
    const code = ctx.email.outbox[0].subject.match(/\d{6}/)![0];
    const stored = JSON.stringify([...ctx.store.loginTokens.values()]);
    expect(stored).not.toContain(code);
  });

  it("locks a code after 5 wrong tries and expires it after 15 minutes", async () => {
    const ctx = webSetup();
    await requestEmailCode(ctx.deps, "a@b.nl");
    const code = ctx.email.outbox[0].subject.match(/\d{6}/)![0];
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) expect(await verifyEmailCode(ctx.deps, "a@b.nl", wrong)).toEqual({ ok: false, reason: "wrong" });
    expect(await verifyEmailCode(ctx.deps, "a@b.nl", wrong)).toEqual({ ok: false, reason: "too_many" });
    expect(await verifyEmailCode(ctx.deps, "a@b.nl", code)).toEqual({ ok: false, reason: "too_many" });

    await requestEmailCode(ctx.deps, "c@d.nl");
    const c2 = ctx.email.outbox.at(-1)!.subject.match(/\d{6}/)![0];
    ctx.setNow("2027-01-10T09:16:00Z");
    expect(await verifyEmailCode(ctx.deps, "c@d.nl", c2)).toEqual({ ok: false, reason: "expired" });
  });

  it("allows 5 codes an hour per address and rejects bad addresses", async () => {
    const ctx = webSetup();
    for (let i = 0; i < 5; i++) expect((await requestEmailCode(ctx.deps, "a@b.nl")).ok).toBe(true);
    expect(await requestEmailCode(ctx.deps, "a@b.nl")).toEqual({ ok: false, reason: "rate" });
    expect(await requestEmailCode(ctx.deps, "not-an-email")).toEqual({ ok: false, reason: "invalid" });
  });

  it("keeps sessions by hash, and they end on expiry or deletion", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    const { token } = await startSession(ctx.deps, user.id);
    expect([...ctx.store.sessions.keys()]).not.toContain(token);
    expect((await userForSession(ctx.deps, token))?.id).toBe(user.id);
    expect(await userForSession(ctx.deps, "nonsense")).toBeNull();
    await ctx.store.deleteUserData(user.id);
    expect(await userForSession(ctx.deps, token)).toBeNull();
  });
});

describe("asking from the web app", () => {
  it("answers, keeps the masked answer, and counts a free check", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    ctx.analyzer.next = { reply: "Uw BSN 111222333 staat erop. Betaal vóór 31 januari.", deadline: { date: "2027-01-31", what: "aanslag betalen" } };
    const res = await askLettie(ctx.deps, user, "Wat moet ik doen?", { data: Buffer.from("img"), mimeType: "image/jpeg" });
    expect(res.status).toBe("ok");
    if (res.status !== "ok") return;
    expect(res.check.channel).toBe("web");
    expect(res.check.reply).toContain("[BSN verborgen]");
    expect(res.check.deadline).toBe("2027-01-31");
    expect(ctx.analyzer.calls[0]).toMatchObject({ type: "image", caption: "Wat moet ik doen?" });
    expect((await ctx.store.getUser(user.id))!.freeUsed).toBe(1);
  });

  it("shows the paywall after the free checks, and not to a paying family", async () => {
    process.env.LETTIE_FREE_CHECKS = "1";
    const ctx = webSetup();
    let user = await signedUp(ctx);
    expect((await askLettie(ctx.deps, user, "vraag", null)).status).toBe("ok");
    user = (await ctx.store.getUser(user.id))!;
    expect((await askLettie(ctx.deps, user, "nog een", null)).status).toBe("paywall");
    expect(ctx.analyzer.calls).toHaveLength(1);

    const invite = await createInvite(ctx.deps, user, "Mam");
    expect(invite.ok).toBe(true);
    user = (await ctx.store.getUser(user.id))!;
    await ctx.store.updateFamily(user.familyId!, { status: "active" });
    expect((await askLettie(ctx.deps, user, "nog een", null)).status).toBe("ok");
  });

  it("sends several photos as pages of one letter", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    const page = { data: Buffer.from("img"), mimeType: "image/jpeg" };
    expect((await askLettie(ctx.deps, user, "", [page, page, page])).status).toBe("ok");
    expect(ctx.analyzer.calls[0]).toMatchObject({ type: "pages" });
    expect(ctx.analyzer.calls[0].type === "pages" && ctx.analyzer.calls[0].pages).toHaveLength(3);
    expect(await askLettie(ctx.deps, user, "", Array(6).fill(page))).toEqual({ status: "invalid", reason: "too_many" });
  });

  it("rejects empty questions and unreadable file types before calling the AI", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    expect(await askLettie(ctx.deps, user, "  ", null)).toEqual({ status: "invalid", reason: "empty" });
    expect(await askLettie(ctx.deps, user, "", { data: Buffer.from("x"), mimeType: "application/zip" })).toEqual({
      status: "invalid",
      reason: "file_type",
    });
    expect(ctx.analyzer.calls).toHaveLength(0);
  });

  it("answers follow-ups from the kept explanation, only for the owner, up to a limit", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    const other = await signedUp(ctx, "other@example.nl");
    const res = await askLettie(ctx.deps, user, "brief", null);
    if (res.status !== "ok") throw new Error();
    ctx.analyzer.next = { reply: "Bel de gemeente voor een betalingsregeling." };
    const f = await followUp(ctx.deps, user, res.check.id, "Wat als ik niet kan betalen?");
    expect(f.status).toBe("ok");
    expect(f.status === "ok" && f.check.thread?.map((t) => t.role)).toEqual(["user", "lettie"]);
    const last = ctx.analyzer.calls.at(-1)!;
    expect(last.type === "text" && last.text).toContain("Dit is een aanslag van de gemeente");
    expect(await followUp(ctx.deps, other, res.check.id, "hoi")).toEqual({ status: "not_found" });
    for (let i = 1; i < MAX_FOLLOW_UPS; i++) await followUp(ctx.deps, user, res.check.id, `vraag ${i}`);
    expect(await followUp(ctx.deps, user, res.check.id, "nog één")).toEqual({ status: "invalid", reason: "limit" });
    // follow-ups don't use up free checks
    expect((await ctx.store.getUser(user.id))!.freeUsed).toBe(1);
  });
});

describe("web reminders", () => {
  it("sets a reminder from a letter once, and mails it when due", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    ctx.analyzer.next = { deadline: { date: "2027-01-31", what: "aanslag betalen" } };
    const res = await askLettie(ctx.deps, user, "brief", null);
    if (res.status !== "ok") throw new Error();
    const r = await remindFromCheck(ctx.deps, user, res.check.id);
    expect(r.ok).toBe(true);
    expect(await remindFromCheck(ctx.deps, user, res.check.id)).toEqual({ ok: false, reason: "exists" });

    ctx.email.outbox = [];
    expect(await sendWebReminders(ctx.deps)).toBe(0);
    ctx.setNow("2027-01-28T09:30:00Z"); // 3 days before, after 10:00 Amsterdam
    expect(await sendWebReminders(ctx.deps)).toBe(1);
    expect(ctx.email.outbox[0]).toMatchObject({ to: "joke@example.nl", subject: "Herinnering: aanslag betalen" });
    expect(await sendWebReminders(ctx.deps)).toBe(0);
  });

  it("keeps web reminders away from the WhatsApp sender", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    await addOwnReminder(ctx.deps, user, { what: "huisarts bellen", date: "2027-01-12", daysBefore: 1 });
    ctx.setNow("2027-01-11T12:00:00Z");
    expect(await sendDueReminders(ctx.deps as never)).toBe(0);
    expect(ctx.wa.drain()).toHaveLength(0);
    expect(await sendWebReminders(ctx.deps)).toBe(1);
  });

  it("lets people add, tick off and remove their own reminders, and nobody else's", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    const other = await signedUp(ctx, "x@y.nl");
    expect(await addOwnReminder(ctx.deps, user, { what: "x", date: "2027-01-01", daysBefore: 1 })).toEqual({ ok: false, reason: "past" });
    const r = await addOwnReminder(ctx.deps, user, { what: "Huisarts bellen", date: "2027-02-01", daysBefore: 7 });
    if (!r.ok) throw new Error();
    expect(r.reminder.dueAt).toBe("2027-01-25T09:00:00.000Z");
    expect(await setReminderDone(ctx.deps, other, r.reminder.id, true)).toBe(false);
    expect(await setReminderDone(ctx.deps, user, r.reminder.id, true)).toBe(true);
    expect(await ctx.store.listReminders(user.id)).toHaveLength(0);
    expect(await ctx.store.listReminders(user.id, { includeDone: true })).toHaveLength(1);
    expect(await deleteReminder(ctx.deps, other, r.reminder.id)).toBe(false);
    expect(await deleteReminder(ctx.deps, user, r.reminder.id)).toBe(true);
  });
});

describe("family", () => {
  it("invites a parent without email; the link opens nothing until accepted, and works once", async () => {
    const ctx = webSetup();
    const child = await signedUp(ctx, "sanne@example.nl");
    await ctx.store.updateUser(child.id, { name: "Sanne" });
    const inv = await createInvite(ctx.deps, (await ctx.store.getUser(child.id))!, "Mam");
    if (!inv.ok) throw new Error();
    expect(await peekInvite(ctx.deps, inv.secret)).toMatchObject({ name: "Mam", inviterName: "Sanne" });
    expect(await redeemInvite(ctx.deps, inv.secret, { consent: false, shareWithFamily: true })).toEqual({ ok: false, reason: "consent" });
    const res = await redeemInvite(ctx.deps, inv.secret, { consent: true, shareWithFamily: true });
    expect(res.ok && res.user).toMatchObject({ name: "Mam", managedByFamily: true, email: null, shareWithFamily: true });
    expect(await redeemInvite(ctx.deps, inv.secret, { consent: true, shareWithFamily: true })).toEqual({ ok: false, reason: "invalid" });
  });

  it("shows a member's reminders and warnings only when they share, never their letters", async () => {
    const ctx = webSetup();
    const child = await signedUp(ctx, "sanne@example.nl");
    const inv = await createInvite(ctx.deps, child, "Mam");
    if (!inv.ok) throw new Error();
    const res = await redeemInvite(ctx.deps, inv.secret, { consent: true, shareWithFamily: false });
    if (!res.ok) throw new Error();
    const mam = res.user;
    await askLettie(ctx.deps, mam, "brief", null); // a letter
    ctx.analyzer.next = { kind: "scam_check", verdict: "scam_signs", summary: "Nep-bericht van de bank" };
    await askLettie(ctx.deps, mam, "sms", null);
    await addOwnReminder(ctx.deps, mam, { what: "Huisarts bellen", date: "2027-01-20", daysBefore: 1 });

    const sanne = (await ctx.store.getUser(child.id))!;
    let view = await familyOverview(ctx.deps, sanne);
    let m = view.members.find((x) => x.id === mam.id)!;
    expect(m).toMatchObject({ sharing: false, reminders: [], warnings: [] });

    await ctx.store.updateUser(mam.id, { shareWithFamily: true });
    view = await familyOverview(ctx.deps, sanne);
    m = view.members.find((x) => x.id === mam.id)!;
    expect(m.reminders.map((r) => r.what)).toEqual(["Huisarts bellen"]);
    expect(m.warnings.map((c) => c.summary)).toEqual(["Nep-bericht van de bank"]);
    expect(JSON.stringify(view)).not.toContain("Aanslag gemeente"); // the letter stays private
  });

  it("emails sharing members' reminders to family with an email address", async () => {
    const ctx = webSetup();
    const child = await signedUp(ctx, "sanne@example.nl");
    const inv = await createInvite(ctx.deps, child, "Mam");
    if (!inv.ok) throw new Error();
    const res = await redeemInvite(ctx.deps, inv.secret, { consent: true, shareWithFamily: true });
    if (!res.ok) throw new Error();
    await addOwnReminder(ctx.deps, res.user, { what: "Huisarts bellen", date: "2027-01-12", daysBefore: 1 });
    ctx.email.outbox = [];
    ctx.setNow("2027-01-11T12:00:00Z");
    expect(await sendWebReminders(ctx.deps)).toBe(1);
    expect(ctx.email.outbox[0]).toMatchObject({ to: "sanne@example.nl", subject: "Mam: Huisarts bellen" });
  });

  it("lets family make a new sign-in link only for a member they set up", async () => {
    const ctx = webSetup();
    const child = await signedUp(ctx, "sanne@example.nl");
    const stranger = await signedUp(ctx, "x@y.nl");
    const inv = await createInvite(ctx.deps, child, "Mam");
    if (!inv.ok) throw new Error();
    const res = await redeemInvite(ctx.deps, inv.secret, { consent: true, shareWithFamily: false });
    if (!res.ok) throw new Error();
    const sanne = (await ctx.store.getUser(child.id))!;
    expect(await createMemberLink(ctx.deps, stranger, res.user.id)).toBeNull();
    expect(await createMemberLink(ctx.deps, res.user, sanne.id)).toBeNull(); // Sanne has her own email sign-in
    const secret = await createMemberLink(ctx.deps, sanne, res.user.id);
    expect(secret).toBeTruthy();
    expect((await redeemMemberLink(ctx.deps, secret!))?.id).toBe(res.user.id);
    expect(await redeemMemberLink(ctx.deps, secret!)).toBeNull();
  });

  it("caps the family at the seat limit", async () => {
    process.env.LETTIE_FAMILY_SEATS = "2";
    try {
      const ctx = webSetup();
      const child = await signedUp(ctx);
      const first = await createInvite(ctx.deps, child, "Oma"); // makes the family
      if (!first.ok) throw new Error();
      await ctx.store.updateFamily((await ctx.store.getUser(child.id))!.familyId!, { status: "active" });
      const a = await createInvite(ctx.deps, (await ctx.store.getUser(child.id))!, "Mam");
      const b = await createInvite(ctx.deps, (await ctx.store.getUser(child.id))!, "Pap");
      const c = await createInvite(ctx.deps, (await ctx.store.getUser(child.id))!, "Opa");
      if (!a.ok || !b.ok || !c.ok) throw new Error();
      // The child only pays and never asked anything, so both parents fit.
      expect((await redeemInvite(ctx.deps, a.secret, { consent: true, shareWithFamily: false })).ok).toBe(true);
      expect((await redeemInvite(ctx.deps, b.secret, { consent: true, shareWithFamily: false })).ok).toBe(true);
      expect(await redeemInvite(ctx.deps, c.secret, { consent: true, shareWithFamily: false })).toEqual({ ok: false, reason: "full" });
    } finally {
      delete process.env.LETTIE_FAMILY_SEATS;
    }
  });
});

describe("store", () => {
  it("deleting a web user removes their sessions and sign-in codes too", async () => {
    const store = new InMemoryStore();
    const ctx = webSetup();
    const user = await signedUp(ctx);
    await startSession(ctx.deps, user.id);
    await ctx.store.deleteUserData(user.id);
    expect(ctx.store.sessions.size).toBe(0);
    expect(ctx.store.loginTokens.size).toBe(0);
    expect(store.users.size).toBe(0);
  });
});

describe("shop checks in the web app", () => {
  it("keeps the verdict and shows risky shops to sharing family", async () => {
    const ctx = webSetup();
    const child = await signedUp(ctx, "sanne@example.nl");
    const inv = await createInvite(ctx.deps, child, "Pap");
    if (!inv.ok) throw new Error();
    const res = await redeemInvite(ctx.deps, inv.secret, { consent: true, shareWithFamily: true });
    if (!res.ok) throw new Error();
    ctx.analyzer.next = { kind: "shop_check", verdict: "scam_signs", summary: "Webwinkel met te lage prijzen" };
    const ask = await askLettie(ctx.deps, res.user, "is deze winkel te vertrouwen?", null);
    expect(ask.status === "ok" && ask.check.verdict).toBe("scam_signs");
    const view = await familyOverview(ctx.deps, (await ctx.store.getUser(child.id))!);
    expect(view.members.find((m) => m.id === res.user.id)!.warnings.map((w) => w.summary)).toEqual(["Webwinkel met te lage prijzen"]);
  });
});

describe("settings from Justus's review", () => {
  it("wipes kept answers after a day for people who turned saving off", async () => {
    const ctx = webSetup();
    const keep = await signedUp(ctx, "keep@x.nl");
    let off = await signedUp(ctx, "off@x.nl");
    off = await ctx.store.updateUser(off.id, { keepAnswers: false });
    const a = await askLettie(ctx.deps, keep, "brief", null);
    const b = await askLettie(ctx.deps, off, "brief", null);
    if (a.status !== "ok" || b.status !== "ok") throw new Error();
    const { forgetOldAnswers } = await import("@/lib/web/reminders");
    expect(await forgetOldAnswers(ctx.deps)).toBe(0); // still readable today
    ctx.setNow("2027-01-11T10:00:00Z");
    expect(await forgetOldAnswers(ctx.deps)).toBe(1);
    expect((await ctx.store.getCheck(b.check.id))!.reply).toBeNull();
    expect((await ctx.store.getCheck(b.check.id))!.summary).toBe("Aanslag gemeente");
    expect((await ctx.store.getCheck(a.check.id))!.reply).toBeTruthy();
  });

  it("lets an invited parent refuse family sign-in links", async () => {
    const ctx = webSetup();
    const child = await signedUp(ctx, "sanne@example.nl");
    const inv = await createInvite(ctx.deps, child, "Mam");
    if (!inv.ok) throw new Error();
    const res = await redeemInvite(ctx.deps, inv.secret, { consent: true, shareWithFamily: false, allowFamilyLink: false });
    if (!res.ok) throw new Error();
    const sanne = (await ctx.store.getUser(child.id))!;
    expect(await createMemberLink(ctx.deps, sanne, res.user.id)).toBeNull();
    const view = await familyOverview(ctx.deps, sanne);
    expect(view.members.find((m) => m.id === res.user.id)!.canRelink).toBe(false);
  });
});

describe("free and paid (same rules as WhatsApp)", () => {
  const letterWithDeadline = { kind: "letter" as const, summary: "Aanslag", deadline: { date: "2027-02-01", what: "Betalen" } };

  it("gives help after a scam for free, also when the free questions are used, without the AI", async () => {
    process.env.LETTIE_FREE_CHECKS = "1";
    const ctx = webSetup();
    const user = await signedUp(ctx);
    expect((await askLettie(ctx.deps, user, "brief", null)).status).toBe("ok");
    expect((await askLettie(ctx.deps, user, "nog een brief", null)).status).toBe("paywall");
    const calls = ctx.analyzer.calls.length;
    const res = await askLettie(ctx.deps, user, "Ik heb net betaald aan een nepbank, wat nu?", null);
    expect(res.status).toBe("ok");
    if (res.status !== "ok") return;
    expect(res.check.reply).toContain("Bel direct uw bank");
    expect(ctx.analyzer.calls.length).toBe(calls);
    // Asking again the same day gives the same answer, not a new stored one.
    const again = await askLettie(ctx.deps, user, "Ik heb net betaald, help", null);
    expect(again.status === "ok" && again.check.id).toBe(res.check.id);
  });

  it("does not give the free questions back next month (3 in total)", async () => {
    process.env.LETTIE_FREE_CHECKS = "1";
    const ctx = webSetup("2027-01-20T09:00:00Z");
    const user = await signedUp(ctx);
    expect((await askLettie(ctx.deps, user, "brief", null)).status).toBe("ok");
    expect((await askLettie(ctx.deps, user, "brief", null)).status).toBe("paywall");
    ctx.setNow("2027-02-02T09:00:00Z");
    expect((await askLettie(ctx.deps, (await ctx.store.getUser(user.id))!, "brief", null)).status).toBe("paywall");
  });

  it("lets a free user try one shop check in full, then gives a teaser (a clear fake shop is always said)", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    ctx.analyzer.next = { kind: "shop_check", verdict: "be_careful", reply: "De site is pas 3 weken oud." };
    const first = await askLettie(ctx.deps, user, "is deze webwinkel goed?", null);
    expect(first.status === "ok" && first.check.reply).toContain("3 weken oud");
    expect(first.status === "ok" && first.check.reply).toContain("gratis proef van de winkelcheck");
    ctx.analyzer.next = { kind: "shop_check", verdict: "be_careful", reply: "Reviews zijn wisselend." };
    const second = await askLettie(ctx.deps, user, "en deze?", null);
    expect(second.status === "ok" && second.check.reply).not.toContain("wisselend");
    expect(second.status === "ok" && second.check.reply).toContain("/app/abonnement");
    ctx.analyzer.next = { kind: "shop_check", verdict: "scam_signs", reply: "Nepwinkel: de site is 2 weken oud." };
    const third = await askLettie(ctx.deps, user, "en deze?", null);
    expect(third.status === "ok" && third.check.reply).toContain("Nepwinkel");
  });

  it("lets a free user set one reminder, then asks for the plan; paying is unlimited", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    ctx.analyzer.next = letterWithDeadline;
    const a = await askLettie(ctx.deps, user, "brief", null);
    if (a.status !== "ok") throw new Error();
    const first = await remindFromCheck(ctx.deps, user, a.check.id);
    expect(first.ok && first.taste).toBe(true);
    expect(await addOwnReminder(ctx.deps, user, { what: "Tandarts", date: "2027-01-20", daysBefore: 1 })).toEqual({ ok: false, reason: "paywall" });

    const invite = await createInvite(ctx.deps, user, "Mam"); // makes a family (the free family try)
    expect(invite.ok).toBe(true);
    const me = (await ctx.store.getUser(user.id))!;
    await ctx.store.updateFamily(me.familyId!, { status: "active" });
    const paid = await addOwnReminder(ctx.deps, me, { what: "Tandarts", date: "2027-01-20", daysBefore: 1 });
    expect(paid.ok && paid.taste).toBe(false);
  });

  it("does not use up the free reminder on a refused one", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    expect((await addOwnReminder(ctx.deps, user, { what: "", date: "2027-01-20", daysBefore: 1 })).ok).toBe(false);
    expect((await addOwnReminder(ctx.deps, user, { what: "Oud", date: "2026-12-01", daysBefore: 1 })).ok).toBe(false);
    expect((await addOwnReminder(ctx.deps, user, { what: "Tandarts", date: "2027-01-20", daysBefore: 1 })).ok).toBe(true);
  });

  it("lets a free user send one family invite to try it", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    expect((await createInvite(ctx.deps, user, "Mam")).ok).toBe(true);
    expect(await createInvite(ctx.deps, (await ctx.store.getUser(user.id))!, "Pap")).toEqual({ ok: false, reason: "paywall" });
  });
});

describe("launch features in the app", () => {
  it("writes one reply for free with a draft to copy, then gives a teaser and doesn't count the question", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    ctx.analyzer.next = { kind: "reply_writing", reply: "Hier is een bezwaar.", draft: "Geachte heer,\n\nIk maak bezwaar. [uw naam]" };
    const first = await askLettie(ctx.deps, user, "schrijf een bezwaar", null);
    if (first.status !== "ok") throw new Error();
    expect(first.check.thread?.find((t) => t.role === "draft")?.text).toContain("Ik maak bezwaar");
    expect(first.check.reply).toContain("gratis proef");

    ctx.analyzer.next = { kind: "reply_writing", reply: "Hier is een opzegging.", draft: "Ik zeg op." };
    const before = (await ctx.store.getUser(user.id))!;
    const second = await askLettie(ctx.deps, before, "schrijf een opzegging", null);
    if (second.status !== "ok") throw new Error();
    expect(second.check.thread ?? []).toHaveLength(0);
    expect(second.check.reply).toContain("/app/abonnement");
    expect((await ctx.store.getUser(user.id))!.freeUsed).toBe(before.freeUsed);
    expect(second.check.kind).toBe("other");
  });

  it("doesn't use the free try when Lettie first asks for details", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    ctx.analyzer.next = { kind: "reply_writing", reply: "Aan wie wilt u schrijven?", draft: null };
    await askLettie(ctx.deps, user, "schrijf een brief", null);
    expect((await ctx.store.getUser(user.id))!.freeUsed).toBe(0);
    ctx.analyzer.next = { kind: "reply_writing", reply: "Hier is uw brief.", draft: "Beste gemeente," };
    const res = await askLettie(ctx.deps, (await ctx.store.getUser(user.id))!, "aan de gemeente, over de parkeerboete", null);
    expect(res.status === "ok" && res.check.thread?.[0]?.text).toBe("Beste gemeente,");
  });

  it("keeps a receipt (not the photo) with a web warranty reminder", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    ctx.analyzer.next = {
      kind: "receipt",
      reply: "Een kassabon van een wasmachine.",
      receipt: { shop: "Coolblue", item: "wasmachine", purchase_date: "2027-01-05", amount: "€499", warranty_until: "2029-01-05" },
    };
    const res = await askLettie(ctx.deps, user, "", { data: Buffer.from("x"), mimeType: "image/jpeg" });
    if (res.status !== "ok") throw new Error(JSON.stringify(res));
    const items = await ctx.store.listVaultItems(user.id);
    expect(items).toHaveLength(1);
    expect(items[0].item).toBe("wasmachine");
    const reminders = await ctx.store.listReminders(user.id);
    expect(reminders[0].channel).toBe("web");
    expect(reminders[0].deadline).toBe("2029-01-05");
    expect(res.check.reply).toContain("Bonnetjes");
  });

  it("follow-ups don't send the draft along as a turn", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    ctx.analyzer.next = { kind: "reply_writing", reply: "Hier is een bezwaar.", draft: "Geachte heer," };
    const a = await askLettie(ctx.deps, user, "schrijf een bezwaar", null);
    if (a.status !== "ok") throw new Error();
    const f = await followUp(ctx.deps, user, a.check.id, "kan het korter?");
    expect(f.status).toBe("ok");
    expect(JSON.stringify(ctx.analyzer.calls.at(-1))).not.toContain("Lettie: Geachte heer");
  });
});

describe("free questions are shared by the family (16 Dec)", () => {
  it("gives a family 3 free questions together, not 3 each", async () => {
    const ctx = webSetup();
    const child = await signedUp(ctx, "sanne@example.nl");
    const inv = await createInvite(ctx.deps, child, "Mam");
    if (!inv.ok) throw new Error();
    const res = await redeemInvite(ctx.deps, inv.secret, { consent: true, shareWithFamily: true });
    if (!res.ok) throw new Error();
    const mum = res.user;
    const me = (await ctx.store.getUser(child.id))!;
    expect((await askLettie(ctx.deps, me, "vraag 1", null)).status).toBe("ok");
    expect((await askLettie(ctx.deps, mum, "vraag 2", null)).status).toBe("ok");
    expect((await entitlement(ctx.store, mum)).freeLeft).toBe(1);
    expect((await askLettie(ctx.deps, mum, "vraag 3", null)).status).toBe("ok");
    expect((await askLettie(ctx.deps, me, "vraag 4", null)).status).toBe("paywall");
    expect((await askLettie(ctx.deps, mum, "vraag 4", null)).status).toBe("paywall");
    expect(ctx.analyzer.calls).toHaveLength(3);
    // Help after a scam stays free for everyone.
    expect((await askLettie(ctx.deps, mum, "Ik heb net betaald en nu is mijn geld kwijt", null)).status).toBe("ok");
  });

  it("keeps a person's own count too, so leaving or joining a family gives no new free questions", async () => {
    const ctx = webSetup();
    let user = await signedUp(ctx);
    for (const q of ["a", "b", "c"]) expect((await askLettie(ctx.deps, user, q, null)).status).toBe("ok");
    expect((await createInvite(ctx.deps, user, "Mam")).ok).toBe(true);
    user = (await ctx.store.getUser(user.id))!;
    expect(user.familyId).toBeTruthy();
    expect((await askLettie(ctx.deps, user, "d", null)).status).toBe("paywall");
  });

  it("hands the family's free question back when the person's own count is full", async () => {
    const ctx = webSetup();
    const child = await signedUp(ctx, "sanne@example.nl");
    for (const q of ["a", "b", "c"]) expect((await askLettie(ctx.deps, child, q, null)).status).toBe("ok");
    const inv = await createInvite(ctx.deps, child, "Mam");
    if (!inv.ok) throw new Error();
    // The family ledger started after Sanne's questions, so it only sees what happens from now.
    const me = (await ctx.store.getUser(child.id))!;
    expect((await askLettie(ctx.deps, me, "d", null)).status).toBe("paywall");
    const res = await redeemInvite(ctx.deps, inv.secret, { consent: true, shareWithFamily: true });
    if (!res.ok) throw new Error();
    // Sanne's refused try did not use up one of the family's.
    for (const q of ["e", "f", "g"]) expect((await askLettie(ctx.deps, res.user, q, null)).status).toBe("ok");
    expect((await askLettie(ctx.deps, res.user, "h", null)).status).toBe("paywall");
  });
});

describe("answers survive a dropped connection", () => {
  const rid = "0b6c1f2e-3a4d-4e5f-8a9b-0c1d2e3f4a5b";

  it("saves the answer under the request id, and a resend gives the same answer without asking again", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    expect(await answerFor(ctx.deps, user, rid)).toBeNull();
    const first = await askLettie(ctx.deps, user, "vraag", null, { requestId: rid });
    if (first.status !== "ok") throw new Error();
    expect(first.check.id).toBe(answerIdFor(user.id, rid));
    expect((await answerFor(ctx.deps, user, rid))?.id).toBe(first.check.id);
    const again = await askLettie(ctx.deps, user, "vraag", null, { requestId: rid });
    expect(again.status === "ok" && again.check.id).toBe(first.check.id);
    expect(ctx.analyzer.calls).toHaveLength(1);
    expect((await entitlement(ctx.store, user)).freeUsed).toBe(1);
  });

  it("finds help after a scam by request id, also when the same help was given earlier today", async () => {
    const ctx = webSetup();
    const user = await signedUp(ctx);
    const said = "Ik heb net betaald en nu is mijn geld kwijt";
    await askLettie(ctx.deps, user, said, null);
    const res = await askLettie(ctx.deps, user, said, null, { requestId: rid });
    expect(res.status === "ok" && res.check.id).toBe(answerIdFor(user.id, rid));
    expect((await answerFor(ctx.deps, user, rid))?.id).toBe(answerIdFor(user.id, rid));
    expect(ctx.analyzer.calls).toHaveLength(0);
  });

  it("only gives the answer to the person who asked", async () => {
    const ctx = webSetup();
    const a = await signedUp(ctx, "a@example.nl");
    const b = await signedUp(ctx, "b@example.nl");
    await askLettie(ctx.deps, a, "vraag", null, { requestId: rid });
    expect(await answerFor(ctx.deps, b, rid)).toBeNull();
    expect(answerIdFor(a.id, rid)).not.toBe(answerIdFor(b.id, rid));
    expect(await answerFor(ctx.deps, a, "not-a-uuid")).toBeNull();
  });
});

describe("separate questions (packs), 16 Dec", () => {
  it("counts free and bought questions together for the counter in the top bar", async () => {
    const { counterOf } = await import("@/lib/web/plan-view");
    expect(counterOf({ paying: false, freeLeft: 1, creditsLeft: 3 })).toEqual({ unlimited: false, left: 4 });
    expect(counterOf({ paying: true, freeLeft: 3, creditsLeft: 0 }).unlimited).toBe(true);
  });

  it("adds bought questions to the free ones that are left", async () => {
    const { questionsLeft } = await import("@/lib/web/plan-view");
    expect(questionsLeft({ freeLeft: 2, creditsLeft: 3 }, true)).toEqual({ total: 5, label: "vragen, samen met uw gezin", made: "2 gratis en 3 gekocht." });
    expect(questionsLeft({ freeLeft: 2, creditsLeft: 3 }, false, "en")).toEqual({ total: 5, label: "questions", made: "2 free and 3 bought." });
    expect(questionsLeft({ freeLeft: 1, creditsLeft: 0 }, false)).toEqual({ total: 1, label: "gratis vraag", made: "" });
    expect(questionsLeft({ freeLeft: 0, creditsLeft: 1 }, false, "en")).toEqual({ total: 1, label: "single question", made: "" });
  });

  it("uses bought questions after the free ones, shared by the family, and adds a payment only once", async () => {
    process.env.LETTIE_FREE_CHECKS = "1";
    process.env.LETTIE_PACK_QUESTIONS = "2";
    const ctx = webSetup();
    let user = await signedUp(ctx);
    expect((await askLettie(ctx.deps, user, "a", null)).status).toBe("ok");
    expect((await askLettie(ctx.deps, user, "b", null)).status).toBe("paywall");

    const { ensureFamily } = await import("@/lib/web/accounts");
    const { family } = await ensureFamily(ctx.deps, user);
    const { applyPaymentEvent } = await import("@/lib/engine");
    const paid = { type: "credits" as const, familyId: family.id, paymentId: "tr_pack1", questions: 2, amountCents: 499 };
    await applyPaymentEvent({ ...ctx.deps, wa: ctx.wa }, paid, "mock");
    await applyPaymentEvent({ ...ctx.deps, wa: ctx.wa }, paid, "mock"); // a retried webhook adds nothing
    user = (await ctx.store.getUser(user.id))!;
    expect((await entitlement(ctx.store, user)).creditsLeft).toBe(2);

    expect((await askLettie(ctx.deps, user, "b", null)).status).toBe("ok");
    expect((await entitlement(ctx.store, user)).creditsLeft).toBe(1);
    // A failed answer gives the bought question back.
    ctx.analyzer.fail = true;
    expect((await askLettie(ctx.deps, user, "c", null)).status).toBe("error");
    ctx.analyzer.fail = false;
    expect((await entitlement(ctx.store, user)).creditsLeft).toBe(1);
    expect((await askLettie(ctx.deps, user, "c", null)).status).toBe("ok");
    expect((await askLettie(ctx.deps, user, "d", null)).status).toBe("paywall");
    delete process.env.LETTIE_PACK_QUESTIONS;
  });
});

describe("bought questions don't come back by time", () => {
  it("keeps counting used questions after ten years", async () => {
    process.env.LETTIE_FREE_CHECKS = "0";
    const ctx = webSetup("2027-01-10T09:00:00Z");
    const user = await signedUp(ctx);
    const { ensureFamily } = await import("@/lib/web/accounts");
    const { family, user: me } = await ensureFamily(ctx.deps, user);
    const { applyPaymentEvent } = await import("@/lib/engine");
    await applyPaymentEvent({ ...ctx.deps, wa: ctx.wa }, { type: "credits", familyId: family.id, paymentId: "tr_1", questions: 1, amountCents: 499 }, "mock");
    expect((await askLettie(ctx.deps, me, "a", null)).status).toBe("ok");
    ctx.setNow("2038-01-10T09:00:00Z");
    expect((await entitlement(ctx.store, me)).creditsLeft).toBe(0);
  });
});
