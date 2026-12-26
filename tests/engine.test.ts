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
    expect(bodies(ctx.wa.drain())[0]).toContain("Lettie website");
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
  it("never sends emoji in Lettie's own texts", async () => {
    const { t } = await import("../src/lib/i18n");
    const done = { letters: 2, scams: 1, shops: 1, questions: 1, replies: 1, bills: 1, receipts: 1, tech: 1, deadlines: 1 };
    const args: Record<string, unknown[]> = { paywall: ["https://x", 3, done, "1 januari"], warrantyWhat: ["wasmachine", "Coolblue"] };
    const all = JSON.stringify([t("nl"), t("en")], (k, v) => (typeof v === "function" ? v(...(args[k] ?? [3, "x"])) : v));
    expect(all).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("sends the card first and the answer separately when the answer is too long for a caption", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.analyzer.next = { kind: "scam_check", verdict: "scam_signs", reply: "Lang verhaal. ".repeat(100) };
    await handleInbound(ctx.deps, text(NL, "Klik hier"));
    const out = ctx.wa.drain();
    expect(out.map((o) => o.type)).toEqual(["image", "text"]);
    expect(out[0]).not.toHaveProperty("caption");
  });

  it("puts the verdict label on top, without a repeated footer when the signs are clear", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.analyzer.next = { kind: "scam_check", verdict: "scam_signs", reply: "Er wordt haast gemaakt en er staat een link in." };
    await handleInbound(ctx.deps, text(NL, "Uw pas wordt geblokkeerd, klik hier"));
    const out = ctx.wa.drain();
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ type: "image", link: "http://localhost:3000/cards/nl-scam.png" });
    const [body] = bodies(out);
    expect(body.startsWith("*Tekenen van oplichting gevonden*")).toBe(true);
    expect(body).not.toContain("nummer van uw pas of afschrift");
  });

  it("adds the call-the-company line only when Lettie isn't sure", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.analyzer.next = { kind: "scam_check", verdict: "be_careful", reply: "Ik ken deze afzender niet." };
    await handleInbound(ctx.deps, text(NL, "Betaal deze factuur"));
    expect(bodies(ctx.wa.drain())[0]).toContain("nummer van uw pas of afschrift");
    ctx.analyzer.next = { kind: "scam_check", verdict: "no_warning_signs", reply: "Dit lijkt een gewone herinnering van uw tandarts." };
    await handleInbound(ctx.deps, text(NL, "Herinnering tandarts dinsdag"));
    const out = ctx.wa.drain();
    expect(out[0]).toMatchObject({ type: "image", link: "http://localhost:3000/cards/nl-ok.png" });
    const body = bodies(out)[0];
    expect(body.startsWith("*Geen waarschuwingstekens gevonden*")).toBe(true);
    expect(body).not.toContain("nummer van uw pas of afschrift");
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

  it("caps a family at the four people in the plan", async () => {
    const ctx = setup();
    const fam = await createPendingFamily(ctx.store, { email: null, currency: "EUR" });
    await applyPaymentEvent(ctx.deps, { type: "activated", familyId: fam.id }, "mollie");
    for (let i = 0; i < 7; i++) await handleInbound(ctx.deps, text(`3161234560${i}`, `START-${fam.startCode}`));
    expect(await ctx.store.countFamilyMembers(fam.id)).toBe(4);
  });

  it("caps a family without the plan at two numbers", async () => {
    const ctx = setup();
    const fam = await createPendingFamily(ctx.store, { email: null, currency: "EUR" });
    for (let i = 0; i < 3; i++) await handleInbound(ctx.deps, text(`3161234560${i}`, `START-${fam.startCode}`));
    expect(await ctx.store.countFamilyMembers(fam.id)).toBe(2);
    expect(bodies(ctx.wa.drain()).at(-1)).toContain("gezinsabonnement passen er 4");
  });

  it("mails the payer the parent's link on activation, and again when the parent joins", async () => {
    const ctx = setup();
    const fam = await createPendingFamily(ctx.store, { email: "kind@example.com", currency: "EUR" });
    await applyPaymentEvent(ctx.deps, { type: "activated", familyId: fam.id }, "mollie");
    expect(ctx.email.outbox).toHaveLength(1);
    expect(ctx.email.outbox[0].to).toBe("kind@example.com");
    expect(ctx.email.outbox[0].text).toContain(`START-${fam.startCode}`);
    expect(ctx.email.outbox[0].text).toContain("/bedankt?f=");
    await handleInbound(ctx.deps, text(NL, `START-${fam.startCode}`));
    expect(ctx.email.outbox).toHaveLength(2);
    expect(ctx.email.outbox[1].text).toContain(`eindigt op ${NL.slice(-2)}`);
    expect(ctx.email.outbox[1].text).not.toContain(NL);
    // Sending the code again joins nobody new, so no second "joined" mail.
    await handleInbound(ctx.deps, text(NL, `START-${fam.startCode}`));
    expect(ctx.email.outbox).toHaveLength(2);
  });

  it("does not mail the parent link when someone already joined before paying", async () => {
    const ctx = setup();
    const fam = await createPendingFamily(ctx.store, { email: "kind@example.com", currency: "EUR" });
    await handleInbound(ctx.deps, text(NL, `START-${fam.startCode}`));
    ctx.email.outbox.length = 0;
    await applyPaymentEvent(ctx.deps, { type: "activated", familyId: fam.id }, "mollie");
    expect(ctx.email.outbox.map((m) => m.text).join()).not.toContain("START-");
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

describe("opening the chat and small talk", () => {
  it("speaks first when WhatsApp says the chat was opened (request_welcome)", async () => {
    const ctx = setup();
    await handleInbound(ctx.deps, { id: "w1", from: NL, kind: "welcome", timestamp: 0 });
    const out = ctx.wa.drain();
    expect(out[0].type).toBe("buttons");
    expect(bodies(out)[0]).toContain("ik ben Lettie");
    expect(ctx.analyzer.calls).toHaveLength(0);
  });

  it("welcomes back someone who already agreed", async () => {
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, { id: "w2", from: NL, kind: "welcome", timestamp: 0 });
    expect(bodies(ctx.wa.drain())[0]).toContain("weer bent");
  });

  it("a bare hello before consent does not get analysed after yes", async () => {
    const ctx = setup();
    await handleInbound(ctx.deps, text(NL, "Hallo Lettie"));
    ctx.wa.drain();
    await handleInbound(ctx.deps, button(NL, "consent:yes"));
    const [ask] = ctx.wa.drain();
    expect(ask.type === "buttons" && ask.buttons.map((b) => b.id)).toEqual(["form:u", "form:je"]);
    expect(ctx.analyzer.calls).toHaveLength(0);
  });

  it("asks u or je after yes, and talks that way from then on", async () => {
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, button(NL, "form:je"));
    expect(bodies(ctx.wa.drain())[0]).toContain("Stuur maar een foto");
    await handleInbound(ctx.deps, text(NL, "Hoi"));
    expect(bodies(ctx.wa.drain())[0]).toContain("Waar kan ik je mee helpen");
    await handleInbound(ctx.deps, text(NL, "Zeg maar u"));
    await handleInbound(ctx.deps, text(NL, "Hoi"));
    expect(bodies(ctx.wa.drain())[1]).toContain("Waar kan ik u mee helpen");
  });

  it("says in the first message that Lettie is AI", async () => {
    const ctx = setup();
    await handleInbound(ctx.deps, text(NL, "Hallo"));
    expect(bodies(ctx.wa.drain())[0]).toMatch(/computerhulp met AI/);
  });

  it("answers hello with a greeting and thanks with you're welcome, for free", async () => {
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "Hoi"));
    await handleInbound(ctx.deps, text(NL, "Dank u wel!"));
    const [hi, thanks] = bodies(ctx.wa.drain());
    expect(hi).toContain("Waar kan ik u mee helpen");
    expect(thanks).toContain("Graag gedaan");
    expect(ctx.analyzer.calls).toHaveLength(0);
  });

  it("answers the ice breakers without the AI", async () => {
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "Wat kost Lettie?"));
    await handleInbound(ctx.deps, text(NL, "Ik heb een brief die ik niet begrijp"));
    const [price, letter] = bodies(ctx.wa.drain());
    expect(price).toContain("per maand");
    expect(letter).toContain("foto van de brief");
    expect(ctx.analyzer.calls).toHaveLength(0);
    expect((await ctx.store.getUserByPhone(NL))?.freeUsed).toBe(0);
  });

  it("understands WhatsApp slash commands", async () => {
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "/hulp"));
    expect(bodies(ctx.wa.drain())[0]).toContain("Zo werkt Lettie");
    await handleInbound(ctx.deps, text(NL, "/wisalles"));
    expect(bodies(ctx.wa.drain())[0]).toContain("gewist");
  });
});

describe("long waits on WhatsApp", () => {
  afterEach(() => {
    delete process.env.LETTIE_HOLD_MESSAGE_MS;
  });

  it("says once that Lettie is still on it when the answer takes long, before the answer", async () => {
    process.env.LETTIE_HOLD_MESSAGE_MS = "20";
    const ctx = setup();
    await consented(ctx);
    const analyze = ctx.analyzer.analyze.bind(ctx.analyzer);
    ctx.analyzer.analyze = async (input) => {
      await new Promise((r) => setTimeout(r, 80));
      return analyze(input);
    };
    await handleInbound(ctx.deps, text(NL, "Is deze winkel te vertrouwen?"));
    const out = bodies(ctx.wa.drain());
    expect(out).toHaveLength(2);
    expect(out[0]).toContain("nog mee bezig");
    expect(out[1]).toContain("aanslag");
  });

  it("sends nothing extra when the answer is quick", async () => {
    process.env.LETTIE_HOLD_MESSAGE_MS = "1000";
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "Wat is dit?"));
    expect(bodies(ctx.wa.drain())).toHaveLength(1);
  });
});

describe("separate questions on WhatsApp", () => {
  it("says how many bought questions are left, and thanks once for the payment", async () => {
    process.env.LETTIE_FREE_CHECKS = "1";
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "brief 1"));
    ctx.wa.drain();
    await handleInbound(ctx.deps, text(NL, "brief 2"));
    expect(bodies(ctx.wa.drain())[0]).toContain("losse vragen");
    const family = await createPendingFamily(ctx.store, { email: null, currency: "EUR" });
    const user = (await ctx.store.getUserByPhone(NL))!;
    await ctx.store.updateUser(user.id, { familyId: family.id });
    const paid = { type: "credits" as const, familyId: family.id, paymentId: "tr_x", questions: 3, amountCents: 499 };
    await applyPaymentEvent(ctx.deps, paid, "mollie");
    await applyPaymentEvent(ctx.deps, paid, "mollie");
    const thanks = bodies(ctx.wa.drain());
    expect(thanks).toHaveLength(1);
    expect(thanks[0]).toContain("3 losse vragen erbij");
    await handleInbound(ctx.deps, text(NL, "brief 2"));
    expect(bodies(ctx.wa.drain()).at(-1)).toContain("U heeft nog 2 losse vragen.");
  });
});

describe("FAMILIE TOEVOEGEN (a parent invites a son or daughter)", () => {
  it("makes a family and gives a forwardable message with a link that joins it", async () => {
    const ctx = setup();
    await consented(ctx);
    const KID = "31611112222";
    await handleInbound(ctx.deps, text(NL, "Familie toevoegen"));
    const out = bodies(ctx.wa.drain());
    expect(out).toHaveLength(2);
    expect(out[0]).toContain("Doorsturen");
    const parent = await ctx.store.getUserByPhone(NL);
    const fam = await ctx.store.getFamily(parent!.familyId!);
    expect(fam).not.toBeNull();
    expect(out[1]).toContain(`START-${fam!.startCode}`);
    // The child taps the link and sends: same family, sharing the free questions.
    await handleInbound(ctx.deps, text(KID, `START-${fam!.startCode}`));
    expect((await ctx.store.getUserByPhone(KID))?.familyId).toBe(fam!.id);
    expect(bodies(ctx.wa.drain()).join(" ")).toContain("hetzelfde gezin");
  });

  it("reuses the existing family and its code", async () => {
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "FAMILIE TOEVOEGEN"));
    const first = bodies(ctx.wa.drain())[1];
    await handleInbound(ctx.deps, text(NL, "/familie uitnodigen"));
    expect(bodies(ctx.wa.drain())[1]).toBe(first);
  });

  it("asks for the plan once an unpaid family has two people", async () => {
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "FAMILIE TOEVOEGEN"));
    const fam = (await ctx.store.getUserByPhone(NL))!.familyId!;
    const code = (await ctx.store.getFamily(fam))!.startCode;
    await handleInbound(ctx.deps, text("31611112222", `START-${code}`));
    ctx.wa.drain();
    await handleInbound(ctx.deps, text(NL, "FAMILIE TOEVOEGEN"));
    const out = bodies(ctx.wa.drain());
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("/betalen?t=");
  });

  it("is listed in the help", async () => {
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "HELP"));
    expect(bodies(ctx.wa.drain()).join(" ")).toContain("FAMILIE TOEVOEGEN");
  });
});
