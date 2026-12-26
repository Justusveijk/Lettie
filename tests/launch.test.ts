import { goToPayment } from "@/lib/pay-redirect";
import { setup } from "./helpers";
import { afterEach, describe, expect, it } from "vitest";
import { config } from "@/lib/config";
import { paymentsReady } from "@/lib/deps";
import { closeAccount } from "@/lib/web/accounts";
import { createPendingFamily } from "@/lib/families";
import { MockPaymentProvider } from "@/lib/payments";
import { site } from "@/lib/site";

const env = process.env as Record<string, string | undefined>;
const KEY = "NEXT_PUBLIC_WHATSAPP_NUMBER";
const saved = env[KEY];
afterEach(() => {
  if (saved === undefined) delete env[KEY];
  else env[KEY] = saved;
});

describe("web app first, WhatsApp later", () => {
  it("sends people to the app while there is no real WhatsApp number", () => {
    delete env[KEY];
    expect(config.whatsappReady).toBe(false);
    expect(site.startHref).toBe("/app/inloggen");
    env[KEY] = "31600000000"; // the placeholder from .env.example
    expect(config.whatsappReady).toBe(false);
  });
  it("sends people to WhatsApp once the number is set", () => {
    env[KEY] = "31687654321";
    expect(config.whatsappReady).toBe(true);
    expect(site.startHref).toContain("https://wa.me/31687654321");
  });
});

describe("payments that aren't set up yet", () => {
  it("are never offered through the fake checkout on the live site", () => {
    const before = { ...process.env };
    try {
      delete env.MOLLIE_API_KEY;
      expect(paymentsReady("EUR")).toBe(true); // local: the fake checkout is fine
      env.NODE_ENV = "production";
      env.SUPABASE_URL = "https://x.supabase.co";
      env.LETTIE_SIMULATOR = "true";
      expect(paymentsReady("EUR")).toBe(false);
      env.MOLLIE_API_KEY = "test_x";
      expect(paymentsReady("EUR")).toBe(true);
      expect(paymentsReady("USD")).toBe(false);
    } finally {
      for (const k of ["MOLLIE_API_KEY", "NODE_ENV", "SUPABASE_URL", "LETTIE_SIMULATOR"]) {
        if (before[k] === undefined) delete env[k];
        else env[k] = before[k];
      }
    }
  });
});

describe("deleting an account", () => {
  const person = {
    phone: "", name: null, lang: "nl" as const, consentAt: "2027-01-01T00:00:00Z", freeUsed: 0, remindersOff: false,
    lastInboundAt: null, pendingMessage: null, createdAt: "2027-01-01T00:00:00Z",
  };
  async function family(emails: string[]) {
    const ctx = setup();
    const cancelled: string[] = [];
    const provider = Object.assign(new MockPaymentProvider(), { cancel: async (f: { id: string }) => void cancelled.push(f.id) });
    const fam = await createPendingFamily(ctx.store, { email: "a@example.nl", currency: "EUR" });
    await ctx.store.updateFamily(fam.id, { status: "active" });
    for (const email of emails) await ctx.store.createUser({ ...person, id: email, email, familyId: fam.id });
    return { ...ctx, provider, cancelled, fam };
  }
  it("also stops the payments of whoever pays", async () => {
    const f = await family(["a@example.nl", "b@example.nl"]);
    await closeAccount(f, () => f.provider, (await f.store.getUser("a@example.nl"))!);
    expect(f.cancelled).toEqual([f.fam.id]);
    expect((await f.store.getFamily(f.fam.id))?.status).toBe("cancelled");
    expect(await f.store.getUser("a@example.nl")).toBeNull();
  });
  it("leaves the family's plan alone when someone else deletes theirs", async () => {
    const f = await family(["a@example.nl", "b@example.nl"]);
    await closeAccount(f, () => f.provider, (await f.store.getUser("b@example.nl"))!);
    expect(f.cancelled).toEqual([]);
    expect((await f.store.getFamily(f.fam.id))?.status).toBe("active");
  });
});

describe("on to the bank", () => {
  it("opens the payment page from a page of our own, and only a secure address", async () => {
    const html = await goToPayment("https://www.mollie.com/checkout?a=1&b=\"2\"").text();
    expect(html).toContain('url=https://www.mollie.com/checkout?a=1&amp;b=%222%22"');
    expect(() => goToPayment("javascript:alert(1)")).toThrow();
  });
});
