import { afterEach, describe, expect, it } from "vitest";
import { handleInbound } from "@/lib/engine";
import { entitlement, isScamAftermath, nextMonthStart } from "@/lib/plan";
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

describe("free tier: N questions a month", () => {
  it("gives new free questions next month, and the paywall says what Lettie did", async () => {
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
    expect(paywall).toContain("Op maandag 1 februari krijgt u er weer 2.");
    expect(ctx.analyzer.calls).toHaveLength(2);
    expect(await entitlement(ctx.store, await userOf(ctx), new Date("2027-01-10T09:00:00Z"))).toMatchObject({
      paying: false,
      freeUsedThisMonth: 2,
      freeLeftThisMonth: 0,
      resetsOn: "2027-02-01",
    });

    ctx.setNow("2027-02-01T08:00:00Z");
    await handleInbound(ctx.deps, text(NL, "brief 4"));
    expect(ctx.analyzer.calls).toHaveLength(3);
    expect((await entitlement(ctx.store, await userOf(ctx), new Date("2027-02-01T08:00:00Z"))).freeLeftThisMonth).toBe(1);
  });

  it("says when the last free question of the month was used", async () => {
    process.env.LETTIE_FREE_CHECKS = "1";
    const ctx = setup("2027-01-10T09:00:00Z");
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "brief"));
    expect(bodies(ctx.wa.drain())[0]).toContain("laatste gratis vraag van deze maand. Op maandag 1 februari");
  });

  it("months follow Amsterdam time", () => {
    expect(nextMonthStart(new Date("2027-01-31T23:30:00Z"))).toBe("2027-03-01"); // already 1 Feb in Amsterdam
    expect(nextMonthStart(new Date("2027-12-05T12:00:00Z"))).toBe("2028-01-01");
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

describe("web app follows the monthly ledger", () => {
  it("free questions come back next month on the web too", async () => {
    process.env.LETTIE_FREE_CHECKS = "1";
    const { freeLeft } = await import("@/lib/web/ask");
    const ctx = setup("2027-01-10T09:00:00Z");
    await consented(ctx);
    await handleInbound(ctx.deps, text(NL, "brief"));
    const user = await userOf(ctx);
    const deps = ctx.deps as unknown as Parameters<typeof freeLeft>[0];
    expect(await freeLeft(deps, user, new Date("2027-01-20T09:00:00Z"))).toBe(0);
    expect(await freeLeft(deps, user, new Date("2027-02-02T09:00:00Z"))).toBe(1);
  });
});
