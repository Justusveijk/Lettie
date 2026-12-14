import { afterEach, describe, expect, it } from "vitest";
import { applyPaymentEvent, handleInbound, maintenance, processQueued, reminderTime, sendDueReminders } from "@/lib/engine";
import { verifyToken } from "@/lib/privacy";
import { createPendingFamily } from "@/lib/families";
import { bodies, button, image, setup, text } from "./helpers";

const NL = "31612345678";

async function consented(ctx: ReturnType<typeof setup>, phone = NL) {
  await handleInbound(ctx.deps, text(phone, "hoi"));
  await handleInbound(ctx.deps, button(phone, "consent:yes"));
  ctx.wa.drain();
}

afterEach(() => {
  delete process.env.LETTIE_FREE_CHECKS;
});

describe("consent", () => {
  it("welcomes a new user with consent buttons and reads nothing", async () => {
    const ctx = setup();
    await handleInbound(ctx.deps, text(NL, "Wat is dit voor brief?"));
    const [out] = ctx.wa.drain();
    expect(out.type).toBe("buttons");
    expect(out.type === "buttons" && out.buttons.map((b) => b.id)).toEqual(["consent:yes", "consent:no"]);
    expect(ctx.analyzer.calls).toHaveLength(0);
  });

  it("answers the pending message right after yes, in one message", async () => {
    const ctx = setup();
    await handleInbound(ctx.deps, text(NL, "Wat is dit voor brief?"));
    ctx.wa.drain();
    await handleInbound(ctx.deps, button(NL, "consent:yes"));
    const out = ctx.wa.drain();
    expect(out).toHaveLength(1);
    expect(bodies(out)[0]).toContain("aanslag");
    expect(ctx.analyzer.calls).toHaveLength(1);
  });

  it("deletes everything when the user says no", async () => {
    const ctx = setup();
    await handleInbound(ctx.deps, text(NL, "Wat is dit?"));
    await handleInbound(ctx.deps, button(NL, "consent:no"));
    expect(ctx.store.users.size).toBe(0);
    expect(ctx.analyzer.calls).toHaveLength(0);
  });

  it("accepts a typed JA", async () => {
    const ctx = setup();
    await handleInbound(ctx.deps, text(NL, "hallo"));
    await handleInbound(ctx.deps, text(NL, "ja"));
    expect((await ctx.store.getUserByPhone(NL))?.consentAt).toBeTruthy();
  });
});

describe("country rule", () => {
  it("refuses US numbers on WhatsApp and keeps nothing", async () => {
    const ctx = setup();
    await handleInbound(ctx.deps, text("15551234567", "hello"));
    expect(bodies(ctx.wa.drain())[0]).toContain("asklettie.com");
    expect(ctx.store.users.size).toBe(0);
  });

  it("serves Belgian numbers in Dutch", async () => {
    const ctx = setup();
    await handleInbound(ctx.deps, text("32470123456", "hallo"));
    expect(bodies(ctx.wa.drain())[0]).toContain("Hallo, ik ben Lettie");
  });
});

describe("free checks and paywall", () => {
  it("uses the configured free-check count", async () => {
    process.env.LETTIE_FREE_CHECKS = "5";
    const ctx = setup();
    await consented(ctx);
    for (let i = 0; i < 5; i++) await handleInbound(ctx.deps, text(NL, `brief ${i}`));
    const out = bodies(ctx.wa.drain());
    expect(out[4]).toContain("laatste gratis vraag");
    await handleInbound(ctx.deps, text(NL, "nog een brief"));
    const [paywall] = bodies(ctx.wa.drain());
    expect(paywall).toContain("5 gratis vragen");
    expect(paywall).toContain("/betalen?t=");
    expect(ctx.analyzer.calls).toHaveLength(5);
  });

  it("does not count small talk or unreadable photos", async () => {
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "dank je wel!"));
    ctx.analyzer.next = { kind: "other", reply: "Ik kan de foto niet lezen." };
    ctx.wa.media.set("x", { data: Buffer.from("img"), mimeType: "image/jpeg" });
    await handleInbound(ctx.deps, image(NL, "x"));
    expect((await ctx.store.getUserByPhone(NL))?.freeUsed).toBe(0);
  });

  it("paywall link carries a valid signed token for this user", async () => {
    process.env.LETTIE_FREE_CHECKS = "1";
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "brief"));
    await handleInbound(ctx.deps, text(NL, "brief 2"));
    const paywall = bodies(ctx.wa.drain()).at(-1)!;
    const token = paywall.match(/t=([\w.-]+)/)![1];
    const user = await ctx.store.getUserByPhone(NL);
    expect(verifyToken<{ u: string }>(token)?.u).toBe(user!.id);
  });

  it("paying families are unlimited and not counted", async () => {
    process.env.LETTIE_FREE_CHECKS = "1";
    const ctx = setup();
    await consented(ctx);
    const fam = await createPendingFamily(ctx.store, { email: null, currency: "EUR" });
    const user = await ctx.store.getUserByPhone(NL);
    await ctx.store.updateUser(user!.id, { familyId: fam.id });
    await applyPaymentEvent(ctx.deps, { type: "activated", familyId: fam.id, customerId: "cst_1", subscriptionId: "sub_1" }, "mollie");
    expect(bodies(ctx.wa.drain())[0]).toContain("abonnement is actief");
    for (let i = 0; i < 4; i++) await handleInbound(ctx.deps, text(NL, `brief ${i}`));
    expect(ctx.analyzer.calls).toHaveLength(4);
    expect((await ctx.store.getUserByPhone(NL))?.freeUsed).toBe(0);
  });
});

describe("scam checks", () => {
  it("puts the verdict label on top and the call-the-company footer below", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.analyzer.next = { kind: "scam_check", verdict: "scam_signs", reply: "Er wordt haast gemaakt en er staat een link in." };
    await handleInbound(ctx.deps, text(NL, "Uw pas wordt geblokkeerd, klik hier"));
    const [body] = bodies(ctx.wa.drain());
    expect(body.startsWith("🚩 Tekenen van oplichting gevonden")).toBe(true);
    expect(body).toContain("nummer van uw pas of afschrift");
  });

  it("never stores a scam check without a verdict", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.analyzer.next = { kind: "scam_check", verdict: null, reply: "Hmm." };
    await handleInbound(ctx.deps, text(NL, "vreemd bericht"));
    expect([...ctx.store.checks.values()][0].verdict).toBe("be_careful");
  });

  it("masks a BSN if the model repeats one", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.analyzer.next = { reply: "Uw BSN is 111222333 en het bedrag is 125 euro." };
    await handleInbound(ctx.deps, text(NL, "brief"));
    const [body] = bodies(ctx.wa.drain());
    expect(body).not.toContain("111222333");
    expect(body).toContain("125 euro");
  });
});

describe("reminders", () => {
  it("offers a reminder button when a letter has a future deadline", async () => {
    const ctx = setup("2027-01-10T09:00:00Z");
    await consented(ctx);
    ctx.analyzer.next = { deadline: { date: "2027-01-31", what: "aanslag betalen" } };
    await handleInbound(ctx.deps, text(NL, "brief"));
    const [out] = ctx.wa.drain();
    expect(out.type).toBe("buttons");
    const remindId = out.type === "buttons" ? out.buttons[0].id : "";
    await handleInbound(ctx.deps, button(NL, remindId));
    expect(bodies(ctx.wa.drain())[0]).toContain("donderdag 28 januari");

    // nothing due yet
    expect(await sendDueReminders(ctx.deps)).toBe(0);
    // 28 Jan 10:00 Amsterdam = 09:00 UTC
    ctx.setNow("2027-01-28T09:00:00Z");
    expect(await sendDueReminders(ctx.deps)).toBe(1);
    const [tpl] = ctx.wa.drain();
    expect(tpl).toMatchObject({ type: "template", name: "lettie_herinnering_nl", params: ["aanslag betalen", "zondag 31 januari"] });
    expect(await sendDueReminders(ctx.deps)).toBe(0);
  });

  it("does not offer a reminder for past deadlines", async () => {
    const ctx = setup("2027-01-10T09:00:00Z");
    await consented(ctx);
    ctx.analyzer.next = { deadline: { date: "2027-01-05", what: "betalen" } };
    await handleInbound(ctx.deps, text(NL, "brief"));
    expect(ctx.wa.drain()[0].type).toBe("text");
  });

  it("respects STOP", async () => {
    const ctx = setup("2027-01-10T09:00:00Z");
    await consented(ctx);
    ctx.analyzer.next = { deadline: { date: "2027-01-31", what: "betalen" } };
    await handleInbound(ctx.deps, text(NL, "brief"));
    const out = ctx.wa.drain()[0];
    await handleInbound(ctx.deps, button(NL, out.type === "buttons" ? out.buttons[0].id : ""));
    await handleInbound(ctx.deps, text(NL, "stop"));
    ctx.setNow("2027-01-29T09:00:00Z");
    ctx.wa.drain();
    expect(await sendDueReminders(ctx.deps)).toBe(0);
  });

  it("computes reminder time in Amsterdam and refuses when too late", () => {
    expect(reminderTime("2027-07-20", new Date("2027-07-01T00:00:00Z"))?.toISOString()).toBe("2027-07-17T08:00:00.000Z");
    // 1 day before the deadline: tomorrow morning is the deadline itself -> too late
    expect(reminderTime("2027-07-02", new Date("2027-07-01T12:00:00Z"))).toBeNull();
  });
});

describe("pay for a parent", () => {
  it("links the parent with the START code and shows the welcome", async () => {
    const ctx = setup();
    const fam = await createPendingFamily(ctx.store, { email: "kind@example.com", currency: "EUR" });
    await applyPaymentEvent(ctx.deps, { type: "activated", familyId: fam.id }, "mollie");
    await handleInbound(ctx.deps, text(NL, `START-${fam.startCode}`));
    const [out] = ctx.wa.drain();
    expect(out.type).toBe("buttons");
    expect(bodies([out])[0]).toContain("Iemand uit uw familie");
    expect((await ctx.store.getUserByPhone(NL))?.familyId).toBe(fam.id);
  });

  it("caps a family at six numbers", async () => {
    const ctx = setup();
    const fam = await createPendingFamily(ctx.store, { email: null, currency: "EUR" });
    for (let i = 0; i < 7; i++) await handleInbound(ctx.deps, text(`3161234560${i}`, `START-${fam.startCode}`));
    expect(await ctx.store.countFamilyMembers(fam.id)).toBe(6);
  });

  it("rejects unknown codes", async () => {
    const ctx = setup();
    await handleInbound(ctx.deps, text(NL, "START-ZZZZZZ"));
    expect(bodies(ctx.wa.drain())[0]).toContain("Die code ken ik niet");
  });

  it("marks past_due and cancelled from provider references", async () => {
    const ctx = setup();
    const fam = await createPendingFamily(ctx.store, { email: null, currency: "EUR" });
    await applyPaymentEvent(ctx.deps, { type: "activated", familyId: fam.id, customerId: "cst_9", subscriptionId: "sub_9" }, "mollie");
    await applyPaymentEvent(ctx.deps, { type: "past_due", subscriptionId: "sub_9" }, "mollie");
    expect((await ctx.store.getFamily(fam.id))?.status).toBe("past_due");
    await applyPaymentEvent(ctx.deps, { type: "cancelled", customerId: "cst_9" }, "mollie");
    expect((await ctx.store.getFamily(fam.id))?.status).toBe("cancelled");
  });
});

describe("commands and robustness", () => {
  it("WIS ALLES erases user, checks and reminders", async () => {
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "brief"));
    await handleInbound(ctx.deps, text(NL, "wis alles"));
    expect(ctx.store.users.size).toBe(0);
    expect(ctx.store.checks.size).toBe(0);
    expect(bodies(ctx.wa.drain()).at(-1)).toContain("gewist");
  });

  it("kill switch answers without reading", async () => {
    const ctx = setup();
    await consented(ctx);
    process.env.LETTIE_PAUSED = "true";
    try {
      await handleInbound(ctx.deps, text(NL, "brief"));
    } finally {
      delete process.env.LETTIE_PAUSED;
    }
    expect(bodies(ctx.wa.drain())[0]).toContain("onderhoud");
    expect(ctx.analyzer.calls).toHaveLength(0);
  });

  it("switches language", async () => {
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "English"));
    await handleInbound(ctx.deps, text(NL, "help"));
    expect(bodies(ctx.wa.drain()).at(-1)).toContain("How Lettie works");
  });

  it("asks people to type when voice is unavailable", async () => {
    const ctx = setup();
    ctx.deps.transcriber = null;
    await consented(ctx);
    ctx.wa.media.set("v", { data: Buffer.from("ogg"), mimeType: "audio/ogg" });
    await handleInbound(ctx.deps, { id: "v1", from: NL, kind: "audio", mediaId: "v", timestamp: 0 });
    expect(bodies(ctx.wa.drain())[0]).toContain("Spraakberichten");
  });

  it("transcribes voice notes and analyzes the text", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.wa.media.set("v", { data: Buffer.from("ogg"), mimeType: "audio/ogg" });
    await handleInbound(ctx.deps, { id: "v2", from: NL, kind: "audio", mediaId: "v", timestamp: 0 });
    expect(ctx.analyzer.calls[0]).toMatchObject({ type: "text" });
  });

  it("sends a friendly error and does not count a failed analysis", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.analyzer.fail = true;
    await processQueued(ctx.deps, text(NL, "brief"));
    expect(bodies(ctx.wa.drain())[0]).toContain("Sorry");
    expect((await ctx.store.getUserByPhone(NL))?.freeUsed).toBe(0);
  });

  it("ignores duplicate webhook deliveries and retries stuck ones", async () => {
    const ctx = setup("2027-01-10T09:00:00Z");
    const msg = text(NL, "hoi");
    expect(await ctx.store.recordInbound(msg)).toBe(true);
    expect(await ctx.store.recordInbound(msg)).toBe(false);
    ctx.setNow("2027-01-10T09:05:00Z");
    const res = await maintenance(ctx.deps);
    expect(res.retried).toBe(1);
    expect(ctx.store.inbound.get(msg.id)?.status).toBe("done");
  });
});
