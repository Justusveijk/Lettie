import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ store: null as unknown }));
vi.mock("@/lib/deps", async (orig) => ({
  ...(await orig<typeof import("@/lib/deps")>()),
  getDeps: () => ({ store: h.store }),
  paymentsReady: () => true,
}));

import { POST as publicCheckout } from "@/app/api/checkout/route";
import { config } from "@/lib/config";
import { applyPaymentEvent, handleInbound } from "@/lib/engine";
import { createPendingFamily } from "@/lib/families";
import { ipKey, network } from "@/lib/limits";
import { MollieProvider } from "@/lib/payments";
import { signToken } from "@/lib/privacy";
import {
  createInvite,
  createMemberLink,
  endOtherSessions,
  leaveFamily,
  redeemInvite,
  redeemMemberLink,
  requestEmailCode,
  startSession,
  userForSession,
  verifyEmailCode,
} from "@/lib/web/accounts";
import type { WebDeps } from "@/lib/web/deps";
import { familyOverview } from "@/lib/web/family";
import type { User } from "@/lib/types";
import { button, setup, text } from "./helpers";

/* The second security check, 26 December 2026: who can see and sign in for whom, and who pays. */

function web() {
  const base = setup();
  const deps: WebDeps = { store: base.store, analyzer: base.analyzer, transcriber: null, email: base.email, now: base.deps.now };
  const fresh = async (u: User) => (await base.store.getUser(u.id))!;
  const signUp = async (address: string) => {
    await requestEmailCode(deps, address);
    const res = await verifyEmailCode(deps, address, base.email.outbox.at(-1)!.subject.match(/\d{6}/)![0]);
    if (!res.ok) throw new Error("sign up failed");
    return res.user;
  };
  const invite = async (from: User, name: string, opts: Partial<Parameters<typeof redeemInvite>[2]> = {}) => {
    const inv = await createInvite(deps, await fresh(from), name);
    if (!inv.ok) throw new Error(inv.reason);
    return redeemInvite(deps, inv.secret, { consent: true, shareWithFamily: false, allowFamilyLink: true, ...opts });
  };
  const joined = async (...a: Parameters<typeof invite>) => {
    const r = await invite(...a);
    if (!r.ok) throw new Error(r.reason);
    return r.user;
  };
  return { ...base, web: deps, fresh, signUp, invite, joined };
}

const savedNodeEnv = process.env.NODE_ENV;
afterEach(() => {
  for (const k of ["SUPABASE_URL", "LETTIE_SIMULATOR", "LETTIE_LINK_SECRET"]) delete process.env[k];
  (process.env as Record<string, string | undefined>).NODE_ENV = savedNodeEnv;
});

describe("who may sign in for a parent", () => {
  it("only the person who set the account up, not everyone in the family", async () => {
    const c = web();
    const sanne = await c.signUp("sanne@example.nl");
    const mam = await c.joined(sanne, "Mam");
    await c.store.updateFamily(mam.familyId!, { status: "active" });
    const neighbour = await c.joined(sanne, "Buurman", { existing: await c.signUp("buurman@example.nl") });
    expect(neighbour.familyId).toBe(mam.familyId);
    expect(await createMemberLink(c.web, neighbour, mam.id)).toBeNull();
    const seenBy = async (u: User) => (await familyOverview(c.web, await c.fresh(u))).members.find((m) => m.id === mam.id)!.canRelink;
    expect(await seenBy(neighbour)).toBe(false);
    expect(await seenBy(sanne)).toBe(true);
    expect(await createMemberLink(c.web, await c.fresh(sanne), mam.id)).toBeTruthy();
  });

  it("joining another family doesn't let that family in unless ticked", async () => {
    const c = web();
    const mam = await c.joined(await c.signUp("sanne@example.nl"), "Mam", { shareWithFamily: true });
    const stranger = await c.signUp("vreemde@example.nl");
    const moved = await c.joined(stranger, "Mam", { existing: mam, allowFamilyLink: false });
    expect(moved.shareWithFamily).toBe(false);
    expect(await createMemberLink(c.web, await c.fresh(stranger), mam.id)).toBeNull();
  });

  it("a link made before the helper left the family no longer works", async () => {
    const c = web();
    const sanne = await c.signUp("sanne@example.nl");
    const mam = await c.joined(sanne, "Mam");
    const link = await createMemberLink(c.web, await c.fresh(sanne), mam.id);
    expect(await leaveFamily(c.web, await c.fresh(sanne))).toBe("ok");
    expect(await redeemMemberLink(c.web, link!)).toBeNull();
  });

  it("signs out every other device, and keeps this one", async () => {
    const c = web();
    const user = await c.signUp("joke@example.nl");
    const here = await startSession(c.web, user.id);
    const there = await startSession(c.web, user.id);
    await endOtherSessions(c.web, user.id, here.token);
    expect((await userForSession(c.web, here.token))?.id).toBe(user.id);
    expect(await userForSession(c.web, there.token)).toBeNull();
  });
});

describe("sharing stays with the family it was meant for", () => {
  it("leaving the family switches it off", async () => {
    const c = web();
    const mam = await c.joined(await c.signUp("sanne@example.nl"), "Mam", { shareWithFamily: true });
    await leaveFamily(c.web, mam);
    expect(await c.fresh(mam)).toMatchObject({ familyId: null, shareWithFamily: false, familyLinkBy: null });
  });

  it("a START code for another family on WhatsApp switches it off too", async () => {
    const c = web();
    const phone = "31612345678";
    await handleInbound(c.deps, text(phone, "hoi"));
    await handleInbound(c.deps, button(phone, "consent:yes"));
    const [a, b] = [await createPendingFamily(c.store, { email: null, currency: "EUR" }), await createPendingFamily(c.store, { email: null, currency: "EUR" })];
    await handleInbound(c.deps, text(phone, `START-${a.startCode}`));
    await handleInbound(c.deps, text(phone, "FAMILIE AAN"));
    expect((await c.store.getUserByPhone(phone))?.shareWithFamily).toBe(true);
    await handleInbound(c.deps, text(phone, `START-${b.startCode}`));
    expect(await c.store.getUserByPhone(phone)).toMatchObject({ familyId: b.id, shareWithFamily: false });
  });
});

describe("sign-in code on screen", () => {
  it("never in production next to the real database, even in test mode", async () => {
    const c = web();
    process.env.LETTIE_SIMULATOR = "true";
    process.env.LETTIE_LINK_SECRET = "a-long-enough-test-secret";
    (process.env as Record<string, string>).NODE_ENV = "production";
    expect(config.codeOnScreen).toBe(true); // a demo without a database
    process.env.SUPABASE_URL = "https://x.supabase.co";
    expect(await requestEmailCode(c.web, "slachtoffer@example.nl")).toEqual({ ok: false, reason: "mail" });
  });
});

describe("who pays", () => {
  it("the payer can't leave or join another family while the plan runs", async () => {
    const c = web();
    const sanne = await c.signUp("sanne@example.nl");
    await c.joined(sanne, "Mam");
    const payer = await c.fresh(sanne);
    await c.store.updateFamily(payer.familyId!, { status: "active", payerEmail: "sanne@example.nl" });
    expect(await leaveFamily(c.web, payer)).toBe("payer");
    expect(await c.invite(await c.signUp("x@example.nl"), "Sanne", { existing: payer })).toEqual({ ok: false, reason: "payer" });
    expect((await c.fresh(sanne)).familyId).toBe(payer.familyId);
  });

  it("someone becomes the payer when their payment is in, and their own account is debited", async () => {
    const c = web();
    const fam = await createPendingFamily(c.store, { email: "oud@example.nl", currency: "EUR" });
    let subscription: Record<string, unknown> = {};
    let asked: Record<string, unknown> = {};
    const provider = new MollieProvider("test_dummy");
    (provider as unknown as { mollie: unknown }).mollie = {
      payments: {
        create: async (p: Record<string, unknown>) => ((asked = p), { getCheckoutUrl: () => "https://mollie.test/pay" }),
        get: async () => ({ id: "tr_1", status: "paid", sequenceType: "first", customerId: "cst_1", mandateId: "mdt_new", amount: { value: "12.99" }, paidAt: "2027-01-10T09:00:00Z", metadata: asked.metadata }),
      },
      customerSubscriptions: { page: async () => [], create: async (p: Record<string, unknown>) => ((subscription = p), { id: "sub_1" }) },
    };
    await provider.createCheckout({ family: { ...fam, providerCustomerId: "cst_1" }, email: "nieuw@example.nl", redirectUrl: "https://x", cancelUrl: "https://x" });
    expect((await c.store.getFamily(fam.id))?.payerEmail).toBe("oud@example.nl");
    await applyPaymentEvent(c.deps, await provider.handleWebhook("id=tr_1"), "mollie");
    expect((await c.store.getFamily(fam.id))?.payerEmail).toBe("nieuw@example.nl");
    expect(subscription.mandateId).toBe("mdt_new");
  });

  it("an old payment link can't buy a running plan again or move anyone out of the family", async () => {
    const c = web();
    h.store = c.store;
    const user = await c.signUp("joke@example.nl");
    const fam = await createPendingFamily(c.store, { email: null, currency: "EUR" });
    await c.store.updateFamily(fam.id, { status: "active" });
    await c.store.updateUser(user.id, { familyId: fam.id });
    const body = new FormData();
    body.set("agree", "1");
    body.set("t", signToken({ u: user.id }, "pay"));
    const res = await publicCheckout(new Request("https://x/api/checkout", { method: "POST", body }));
    expect(res.headers.get("location")).toContain("fout=actief");
    expect((await c.fresh(user)).familyId).toBe(fam.id);
    expect(c.store.families.size).toBe(1);
  });
});

describe("network address limits", () => {
  it("count a whole IPv6 connection as one, and leave IPv4 alone", () => {
    expect(network("2001:db8:1:2::1")).toBe(network("2001:0db8:1:2:aaaa:bbbb:cccc:dddd"));
    expect(network("2001:db8:1:2::1")).not.toBe(network("2001:db8:1:3::1"));
    expect(network("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(network("203.0.113.9")).toBe("203.0.113.9");
    expect(ipKey(new Headers({ "x-real-ip": "203.0.113.9" }))).not.toBe(ipKey(new Headers({ "x-real-ip": "203.0.113.10" })));
  });
});
