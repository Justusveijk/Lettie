import { afterEach, describe, expect, it } from "vitest";
import { handleInbound } from "@/lib/engine";
import { urgentHelpFor, whatsappHelpFor } from "@/lib/countries";
import { entitlement, isScamAftermath, urgentHelp } from "@/lib/plan";
import { bodies, button, setup, text } from "./helpers";

const NL = "31612345678";

async function consented(ctx: ReturnType<typeof setup>, phone = NL) {
  await handleInbound(ctx.deps, text(phone, "hoi"));
  await handleInbound(ctx.deps, button(phone, "consent:yes"));
  ctx.wa.drain();
}
const userOf = async (ctx: ReturnType<typeof setup>) => (await ctx.store.getUserByPhone(NL))!;

afterEach(() => {
  delete process.env.LETTIE_FREE_CHECKS;
});

describe("free tier: N questions in total", () => {
  it("gives no new free questions next month, and the paywall says what Lettie did", async () => {
    process.env.LETTIE_FREE_CHECKS = "2";
    const ctx = setup("2027-01-10T09:00:00Z");
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "brief 1"));
    ctx.analyzer.next = { kind: "scam_check", verdict: "scam_signs", reply: "Oplichting." };
    await handleInbound(ctx.deps, text(NL, "klik hier"));
    ctx.analyzer.next = {};
    ctx.wa.drain();
    await handleInbound(ctx.deps, text(NL, "brief 3"));
    const [paywall] = bodies(ctx.wa.drain());
    expect(paywall).toContain("Deze maand heeft Lettie voor u 1 brief uitgelegd en 1 verdacht bericht gecheckt.");
    expect(paywall).toContain("De 2 gratis vragen zijn gebruikt");
    expect(paywall).not.toContain("februari");
    expect(ctx.analyzer.calls).toHaveLength(2);
    expect(await entitlement(ctx.store, await userOf(ctx))).toMatchObject({ paying: false, freeUsed: 2, freeLeft: 0 });

    ctx.setNow("2027-02-01T08:00:00Z");
    await handleInbound(ctx.deps, text(NL, "brief 4"));
    expect(ctx.analyzer.calls).toHaveLength(2);
    expect((await entitlement(ctx.store, await userOf(ctx))).freeLeft).toBe(0);
  });

  it("says when the last free question was used", async () => {
    process.env.LETTIE_FREE_CHECKS = "1";
    const ctx = setup("2027-01-10T09:00:00Z");
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "brief"));
    expect(bodies(ctx.wa.drain())[0]).toContain("Dit was de laatste gratis vraag.");
  });
});

describe("help after a scam is always free", () => {
  it("answers without the AI, also past the limit", async () => {
    process.env.LETTIE_FREE_CHECKS = "1";
    const ctx = setup();
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "brief"));
    ctx.wa.drain();
    await handleInbound(ctx.deps, text(NL, "Ik heb net 450 euro overgemaakt naar mijn 'zoon' maar het was een oplichter"));
    const [reply] = bodies(ctx.wa.drain());
    expect(reply).toContain("Bel direct uw bank");
    expect(ctx.analyzer.calls).toHaveLength(1);
  });

  it("recognises the usual ways people say it", () => {
    for (const s of ["ik heb al betaald", "Mijn moeder is opgelicht", "ik heb mijn code gegeven", "I already paid them", "I've been scammed"])
      expect(isScamAftermath(s), s).toBe(true);
    for (const s of ["Is dit oplichting?", "Ik moet deze rekening nog betalen", "Wat is dit voor brief?"]) expect(isScamAftermath(s), s).toBe(false);
  });
});

describe("someone's own WhatsApp is hacked", () => {
  it("gets the WhatsApp steps, not only the bank", () => {
    for (const s of [
      "Mijn WhatsApp is gehackt",
      "Is mijn whatsapp gehackt?",
      "Help, mijn app-account op WhatsApp is overgenomen",
      "Er worden appjes verstuurd vanuit mijn nummer",
      "Mensen krijgen berichten van mij die ik niet heb gestuurd",
      "Ik heb gestemd op die danseres en mijn code ingevuld",
      "Ik heb op de link geklikt en gestemd voor die dansles",
      "Mijn moeders WhatsApp is gehackt",
      "My WhatsApp was hacked",
      "I think someone has taken over my WhatsApp, can anyone do something",
      "People are getting messages from my number that I never sent",
    ])
      expect(urgentHelp(s), s).toBe("whatsapp");
  });

  it("puts the bank first when money is gone too", () => {
    expect(urgentHelp("Mijn WhatsApp is gehackt en ik heb al geld overgemaakt")).toBe("both");
    expect(urgentHelp("My WhatsApp was hacked and I already paid them")).toBe("both");
    expect(urgentHelpFor("both", "NL", "nl")).toMatch(/1\. Bel direct uw bank[^]*Gekoppelde apparaten/);
  });

  it("leaves a friend's strange message, a pasted scam and ordinary questions to the AI", () => {
    for (const s of [
      "Mijn vriendin vraagt via WhatsApp om 1327 euro, is zij gehackt?",
      "Hoi mam, mijn WhatsApp is gehackt, dit is mijn nieuwe nummer. Kun je 500 euro overmaken?",
      "Ik ben bang dat mijn vriendin op WhatsApp gehackt is",
      "Hoe voorkom ik dat mijn WhatsApp gehackt wordt?",
      "How do I prevent my WhatsApp from being hacked?",
      "Zou je op Eliska willen stemmen? https://stem.example.top/",
      "Ik kan de berichten op mijn telefoon niet lezen",
      "Ik kan geen berichten versturen vanaf mijn telefoon",
    ])
      expect(urgentHelp(s), s).toBeNull();
  });

  it("keeps the bank steps for every other scam", () => {
    for (const s of ["Mijn account is gehackt", "ik heb al betaald", "Ik heb via WhatsApp al 450 euro overgemaakt aan een oplichter"]) expect(urgentHelp(s), s).toBe("scam");
  });

  it("names Dutch help only in the Netherlands, and warns about losing chats", () => {
    for (const lang of ["nl", "en"] as const) {
      expect(whatsappHelpFor("NL", lang)).toContain("fraudehelpdesk.nl");
      expect(whatsappHelpFor("BE", lang)).toContain("safeonweb.be");
      for (const c of ["GB", "US", "FR"]) expect(whatsappHelpFor(c, lang)).not.toMatch(/fraudehelpdesk|politie\.nl|0900|safeonweb/i);
      expect(whatsappHelpFor("GB", lang)).toContain("reportfraud.police.uk");
      expect(whatsappHelpFor("NL", lang)).toMatch(/back-?up/);
    }
    expect(whatsappHelpFor("NL", "nl", "je")).not.toMatch(/\b(u|uw)\b/i);
  });

  it("is free and needs no AI, also when the free questions are used", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.wa.drain();
    await handleInbound(ctx.deps, text(NL, "Mijn WhatsApp is gehackt!"));
    expect(bodies(ctx.wa.drain())[0]).toContain("Gekoppelde apparaten");
    expect(ctx.analyzer.calls).toHaveLength(0);
  });
});

describe("a taste of the paid features", () => {
  it("shop check: one full free try, then only the verdict, but a fake shop is always called out", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.analyzer.next = { kind: "shop_check", verdict: "no_warning_signs", reply: "Bekende winkel met goede reviews.", shop: { name: "A", domain: "a.nl" } };
    await handleInbound(ctx.deps, text(NL, "a.nl?"));
    expect(bodies(ctx.wa.drain())[0]).toContain("gratis proef van de winkelcheck");

    await handleInbound(ctx.deps, text(NL, "b.nl?"));
    const teaser = bodies(ctx.wa.drain())[0];
    expect(teaser).toContain("*Geen waarschuwingstekens gevonden*");
    expect(teaser).toContain("zit in het gezinsabonnement");
    expect(teaser).not.toContain("goede reviews");

    ctx.analyzer.next = { kind: "shop_check", verdict: "scam_signs", reply: "Nepwinkel: site is 2 weken oud.", shop: { name: "C", domain: "c.shop" } };
    await handleInbound(ctx.deps, text(NL, "c.shop?"));
    expect(bodies(ctx.wa.drain())[0]).toContain("Nepwinkel: site is 2 weken oud.");
  });

  it("reminder: one free try, after that Lettie says what the plan would do", async () => {
    const ctx = setup("2027-01-10T09:00:00Z");
    await consented(ctx);
    ctx.analyzer.next = { deadline: { date: "2027-01-31", what: "aanslag betalen" } };
    await handleInbound(ctx.deps, text(NL, "brief"));
    const [out] = ctx.wa.drain();
    expect(out.type).toBe("buttons");
    await handleInbound(ctx.deps, button(NL, out.type === "buttons" ? out.buttons[0].id : ""));
    expect(bodies(ctx.wa.drain())[0]).toContain("gratis proef van herinneringen");

    await handleInbound(ctx.deps, text(NL, "brief 2"));
    const [second] = ctx.wa.drain();
    expect(second.type).toBe("text");
    expect(bodies([second])[0]).toContain("Met het gezinsabonnement herinnert Lettie u er op tijd aan.");
  });

  it("the taste survives WIS ALLES", async () => {
    const ctx = setup();
    await consented(ctx);
    ctx.analyzer.next = { kind: "shop_check", verdict: "be_careful", reply: "Twijfel.", shop: { name: "A", domain: "a.nl" } };
    await handleInbound(ctx.deps, text(NL, "a.nl?"));
    await handleInbound(ctx.deps, text(NL, "WIS ALLES"));
    await consented(ctx);
    expect((await entitlement(ctx.store, await userOf(ctx))).tasteLeft).toMatchObject({ reminder: true, shop: false, family: true, reply: true });
  });
});

describe("web app follows the same ledger", () => {
  it("free questions don't come back next month on the web either", async () => {
    process.env.LETTIE_FREE_CHECKS = "1";
    const { freeLeft } = await import("@/lib/web/ask");
    const ctx = setup("2027-01-10T09:00:00Z");
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "brief"));
    const user = await userOf(ctx);
    const deps = ctx.deps as unknown as Parameters<typeof freeLeft>[0];
    expect(await freeLeft(deps, user)).toBe(0);
    ctx.setNow("2027-02-02T09:00:00Z");
    expect(await freeLeft(deps, user)).toBe(0);
  });
});
