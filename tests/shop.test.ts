import { describe, expect, it } from "vitest";
import { describeDomain, domainsIn, lookupDomain, normalizeDomain } from "@/lib/ai/domain";
import { handleInbound } from "@/lib/engine";
import { bodies, button, setup, text } from "./helpers";

const NL = "31612345678";

describe("domains", () => {
  it("normalises links to the registrable domain", () => {
    expect(normalizeDomain("https://www.Shop-Sale.store/nl/p?x=1")).toBe("shop-sale.store");
    expect(normalizeDomain("bol.com")).toBe("bol.com");
    expect(normalizeDomain("not a domain")).toBeNull();
    expect(domainsIn("Bestel op www.vandijk-opheffing.shop nu!")).toEqual(["vandijk-opheffing.shop"]);
  });

  it("reads the registration date from RDAP", async () => {
    const fakeFetch = (async () =>
      new Response(JSON.stringify({ events: [{ eventAction: "registration", eventDate: "2026-12-01T10:00:00Z" }] }))) as unknown as typeof fetch;
    const f = await lookupDomain("x.shop", new Date("2027-01-10T12:00:00Z"), fakeFetch);
    expect(f).toMatchObject({ registered: "2026-12-01", ageDays: 40 });
    expect(describeDomain(f)).toContain("40 dagen");
  });

  it("says unknown when the registry hides the date or fails", async () => {
    const failing = (async () => new Response("nope", { status: 404 })) as unknown as typeof fetch;
    const f = await lookupDomain("x.nl", new Date(), failing);
    expect(f.ageDays).toBeNull();
    expect(describeDomain(f)).toContain("niet bekend");
  });
});

describe("shop checks", () => {
  it("uses the shop label and shop advice", async () => {
    const ctx = setup();
    await handleInbound(ctx.deps, text(NL, "hoi"));
    await handleInbound(ctx.deps, button(NL, "consent:yes"));
    ctx.wa.drain();
    ctx.analyzer.next = { kind: "shop_check", verdict: "be_careful", reply: "De website is pas 3 weken oud.", shop: { name: "X", domain: "x.shop" } };
    await handleInbound(ctx.deps, text(NL, "Kan ik bestellen bij x.shop?"));
    const out = ctx.wa.drain();
    expect(out[0]).toMatchObject({ type: "image", link: "http://localhost:3000/cards/nl-careful.png" });
    const body = bodies(out)[0];
    expect(body.startsWith("*Wees voorzichtig met deze winkel*")).toBe(true);
    expect(body).toContain("betaal achteraf");
    const checks = [...ctx.store.checks.values()];
    expect(checks[0]).toMatchObject({ kind: "shop_check", verdict: "be_careful" });
  });
});
