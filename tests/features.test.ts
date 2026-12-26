import { afterEach, describe, expect, it } from "vitest";
import { applyPaymentEvent, handleInbound, sendDueReminders, sendMonthlyOverviews } from "@/lib/engine";
import { createPendingFamily } from "@/lib/families";
import { bodies, button, setup, text } from "./helpers";

const NL = "31612345678";
const KID = "31687654321";
const BE = "32470123456";

async function consented(ctx: ReturnType<typeof setup>, phone = NL) {
  await handleInbound(ctx.deps, text(phone, "hoi"));
  await handleInbound(ctx.deps, button(phone, "consent:yes"));
  ctx.wa.drain();
}

async function payingFamily(ctx: ReturnType<typeof setup>, phones: string[]) {
  const fam = await createPendingFamily(ctx.store, { email: "kind@example.com", currency: "EUR" });
  await applyPaymentEvent(ctx.deps, { type: "activated", familyId: fam.id }, "mollie");
  for (const p of phones) {
    await handleInbound(ctx.deps, text(p, `START-${fam.startCode}`));
    await handleInbound(ctx.deps, button(p, "consent:yes"));
  }
  ctx.wa.drain();
  return fam;
}

afterEach(() => {
  delete process.env.LETTIE_FREE_CHECKS;
});

describe("reply writing", () => {
  it("sends the draft as its own message to copy, once for free, then explains the plan", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.analyzer.next = {
      kind: "reply_writing",
      reply: "Ik heb een bezwaarschrift geschreven. Stuur het vóór 1 maart naar de gemeente.",
      draft: "Geachte heer, mevrouw,\n\nIk maak bezwaar tegen de aanslag met kenmerk [kenmerk]. Mijn IBAN is NL91ABNA0417164300.\n\n[uw naam]",
    };
    await handleInbound(ctx.deps, text(NL, "Schrijf een bezwaar tegen deze aanslag"));
    const out = bodies(ctx.wa.drain());
    expect(out).toHaveLength(2);
    expect(out[0]).toContain("gratis proef van brieven laten schrijven");
    expect(out[1]).toContain("Houd uw vinger erop om te kopiëren");
    expect(out[1]).toContain("[kenmerk]");
    expect(out[1]).not.toContain("NL91ABNA0417164300");

    await handleInbound(ctx.deps, text(NL, "Schrijf ook een opzegbrief voor de krant"));
    const second = bodies(ctx.wa.drain());
    expect(second).toHaveLength(1);
    expect(second[0]).toContain("Deze vraag telt niet mee");
    const kinds = [...ctx.store.checks.values()].map((c) => c.kind);
    expect(kinds).toEqual(["reply_writing", "other"]);
    // the teaser gave the free question back: one used so far
    expect((await ctx.store.getUserByPhone(NL))!.freeUsed).toBe(1);
  });

  it("keeps the free try when Lettie only asks for missing details, and still offers the deadline reminder", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.analyzer.next = { kind: "reply_writing", reply: "Wat is het kenmerk van de brief?", draft: null };
    await handleInbound(ctx.deps, text(NL, "Schrijf een bezwaar"));
    expect(bodies(ctx.wa.drain())[0]).not.toContain("Deze vraag telt niet mee");
    ctx.analyzer.next = {
      kind: "reply_writing",
      reply: "Hier is uw bezwaar. Stuur het op tijd.",
      draft: "Geachte heer, mevrouw, ...",
      deadline: { date: "2099-03-01", what: "bezwaar insturen" },
    };
    await handleInbound(ctx.deps, text(NL, "Kenmerk 123, schrijf het bezwaar"));
    const out = ctx.wa.drain();
    expect(bodies(out)[0]).toContain("gratis proef van brieven laten schrijven");
    expect(out.some((o) => o.type === "buttons")).toBe(true);
  });

  it("paying families get every draft, without taste notes", async () => {
    const ctx = setup();
    await payingFamily(ctx, [NL]);
    for (let i = 0; i < 2; i++) {
      ctx.analyzer.next = { kind: "reply_writing", reply: "Hier is uw opzegbrief.", draft: "Geachte heer, mevrouw, ..." };
      await handleInbound(ctx.deps, text(NL, `schrijf opzegbrief ${i}`));
      const out = bodies(ctx.wa.drain());
      expect(out).toHaveLength(2);
      expect(out[0]).not.toContain("proef");
    }
  });
});

describe("bills check", () => {
  it("one free try, then a teaser that doesn't use a free question", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.analyzer.next = { kind: "bill_check", reply: "U betaalt elke maand voor 3 streamingdiensten." };
    await handleInbound(ctx.deps, text(NL, "afschrift"));
    expect(bodies(ctx.wa.drain())[0]).toContain("gratis proef van de vaste-lastencheck");
    await handleInbound(ctx.deps, text(NL, "afschrift 2"));
    const [teaser] = bodies(ctx.wa.drain());
    expect(teaser).toContain("Deze vraag telt niet mee");
    expect(teaser).not.toContain("streamingdiensten");
  });
});

describe("receipts and warranties", () => {
  it("keeps the details, sets a warranty reminder, lists them, and WIS ALLES removes them", async () => {
    const ctx = setup("2027-01-10T09:00:00Z");
    await payingFamily(ctx, [NL]);
    ctx.analyzer.next = {
      kind: "receipt",
      reply: "Dit is de bon van uw wasmachine.",
      receipt: { shop: "Coolblue", item: "wasmachine", purchase_date: "2027-01-08", amount: "€ 549,00", warranty_until: "2029-01-08" },
    };
    await handleInbound(ctx.deps, text(NL, "kassabon"));
    const [answer] = bodies(ctx.wa.drain());
    expect(answer).toContain("alleen de gegevens, niet de foto");
    expect(answer).toContain("8 januari 2029");
    await handleInbound(ctx.deps, text(NL, "BONNETJES"));
    const [list] = bodies(ctx.wa.drain());
    expect(list).toContain("• wasmachine, Coolblue");
    expect(list).toContain("€ 549,00");

    ctx.setNow("2028-12-09T09:00:00Z");
    expect(await sendDueReminders(ctx.deps)).toBe(1);
    expect(ctx.wa.drain()[0]).toMatchObject({ type: "template", name: "lettie_herinnering_nl" });

    await handleInbound(ctx.deps, text(NL, "WIS ALLES"));
    expect(ctx.store.vault.size).toBe(0);
  });

  it("masks an account number that ends up in the amount", async () => {
    const ctx = setup("2027-01-10T09:00:00Z");
    await payingFamily(ctx, [NL]);
    ctx.analyzer.next = {
      kind: "receipt",
      reply: "Bon bewaard.",
      receipt: { shop: "Winkel", item: "lamp", purchase_date: null, amount: "NL91ABNA0417164300", warranty_until: null },
    };
    await handleInbound(ctx.deps, text(NL, "kassabon"));
    ctx.wa.drain();
    const [item] = [...ctx.store.vault.values()];
    expect(item.amount).not.toContain("0417164300");
  });
});

describe("family alerts", () => {
  it("tells the family when someone who opted in gets a scam, never the content, once a day", async () => {
    const ctx = setup();
    await payingFamily(ctx, [NL, KID]);
    await handleInbound(ctx.deps, text(NL, "FAMILIE AAN"));
    expect(bodies(ctx.wa.drain())[0]).toContain("deel ik niet");
    ctx.analyzer.next = { kind: "scam_check", verdict: "scam_signs", reply: "Oplichting: klik niet." };
    await handleInbound(ctx.deps, text(NL, "Uw pas wordt geblokkeerd"));
    const out = ctx.wa.drain();
    const alert = out.find((o) => o.to === KID);
    expect(alert).toMatchObject({ type: "template", name: "lettie_familie_alarm_nl", params: ["Uw familielid"] });
    expect(JSON.stringify(alert)).not.toContain("pas");

    await handleInbound(ctx.deps, text(NL, "Nog een rare sms"));
    expect(ctx.wa.drain().some((o) => o.to === KID)).toBe(false);
  });

  it("stops when the cancelled plan has run out", async () => {
    const ctx = setup();
    const fam = await payingFamily(ctx, [NL, KID]);
    await handleInbound(ctx.deps, text(NL, "FAMILIE AAN"));
    await applyPaymentEvent(ctx.deps, { type: "cancelled", familyId: fam.id }, "mollie");
    ctx.setNow("2027-02-11T09:00:00Z"); // a day after the paid month
    ctx.wa.drain();
    ctx.analyzer.next = { kind: "scam_check", verdict: "scam_signs", reply: "Oplichting." };
    await handleInbound(ctx.deps, text(NL, "klik hier"));
    expect(ctx.wa.drain().some((o) => o.to === KID)).toBe(false);
  });

  it("stays quiet without FAMILIE AAN", async () => {
    const ctx = setup();
    await payingFamily(ctx, [NL, KID]);
    ctx.analyzer.next = { kind: "scam_check", verdict: "scam_signs", reply: "Oplichting." };
    await handleInbound(ctx.deps, text(NL, "klik hier"));
    expect(ctx.wa.drain().some((o) => o.to === KID)).toBe(false);
  });
});

describe("monthly overview", () => {
  it("goes to paying members who used Lettie, on the 1st from 10:00, once", async () => {
    const ctx = setup("2027-01-12T09:00:00Z");
    await payingFamily(ctx, [NL, KID]);
    await handleInbound(ctx.deps, text(NL, "brief"));
    ctx.wa.drain();
    ctx.setNow("2027-02-01T08:00:00Z"); // 09:00 in Amsterdam: too early
    expect(await sendMonthlyOverviews(ctx.deps)).toBe(0);
    ctx.setNow("2027-02-01T09:30:00Z");
    expect(await sendMonthlyOverviews(ctx.deps)).toBe(1);
    const [msg] = ctx.wa.drain();
    expect(msg).toMatchObject({ type: "template", to: NL, name: "lettie_maandoverzicht_nl" });
    expect(msg.type === "template" && msg.params[0]).toBe("1 brief uitgelegd");
    expect(await sendMonthlyOverviews(ctx.deps)).toBe(0);
  });
});

describe("Belgium", () => {
  it("gives Belgian numbers the Belgian help after a scam", async () => {
    const ctx = setup();
    await consented(ctx, BE);
    await handleInbound(ctx.deps, text(BE, "Ik heb net mijn itsme code gegeven aan iemand"));
    const [reply] = bodies(ctx.wa.drain());
    expect(reply).toContain("Fraudstop");
    expect(reply).toContain("verdacht@safeonweb.be");
  });
});

describe("tech help", () => {
  it("counts as a normal free question", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.analyzer.next = { kind: "tech_help", reply: "1. Open \"Instellingen\". 2. Tik op \"Wifi\"." };
    await handleInbound(ctx.deps, text(NL, "mijn wifi doet het niet"));
    expect(bodies(ctx.wa.drain())[0]).toContain("Instellingen");
    expect((await ctx.store.getUserByPhone(NL))!.freeUsed).toBe(1);
  });
});
