import { describe, expect, it } from "vitest";
import { inspectAddress } from "@/lib/ai/links";
import { normalizeDomain } from "@/lib/ai/domain";
import { aftermathFor, countryList, countryOf, isTimeZone } from "@/lib/countries";
import { t } from "@/lib/i18n";
import { formOf, langFromBrowser, mustBegin } from "@/lib/lang";
import { isScamAftermath } from "@/lib/plan";
import { InMemoryStore } from "@/lib/store/memory";
import { redeemInvite, createInvite, requestEmailCode, verifyEmailCode } from "@/lib/web/accounts";
import { askLettie } from "@/lib/web/ask";
import type { WebDeps } from "@/lib/web/deps";
import { mailHtml } from "@/lib/web/mail-html";
import { addOwnReminder, reminderText, sendWebReminders } from "@/lib/web/reminders";
import { whenText } from "@/app/app/_components/format";
import { mailPlanStarted } from "@/lib/mails";
import { CheckedEmailSender, setup } from "./helpers";

function web(nowIso = "2027-01-10T09:00:00Z") {
  const base = setup(nowIso);
  const email = new CheckedEmailSender();
  let now = new Date(nowIso);
  const store = base.store as InMemoryStore;
  store.now = () => now;
  const deps: WebDeps = { store, analyzer: base.analyzer, transcriber: null, email, now: () => now };
  return { ...base, store, email, deps, setNow: (iso: string) => void (now = new Date(iso)) };
}

async function signedUp(ctx: ReturnType<typeof web>, email = "ann@example.com") {
  await requestEmailCode(ctx.deps, email, { lang: "en" });
  const res = await verifyEmailCode(ctx.deps, email, ctx.email.outbox.at(-1)!.code!, "en");
  if (!res.ok) throw new Error("sign up failed");
  return res.user;
}

/** Words that only mean something in the Netherlands. */
const DUTCH_HELP = /digid|politie\.nl|fraudehelpdesk|0900|fraudstop|itsme/i;

describe("which language someone gets", () => {
  it("follows the browser: the first of Dutch and English, and English for who reads neither", () => {
    expect(langFromBrowser("nl-NL,nl;q=0.9,en;q=0.8")).toBe("nl");
    expect(langFromBrowser("en-GB,en;q=0.9,nl;q=0.8")).toBe("en");
    expect(langFromBrowser("de-DE,de;q=0.9,nl;q=0.8")).toBe("nl");
    expect(langFromBrowser("fr-FR")).toBe("en");
    expect(langFromBrowser("en;q=0.5, nl")).toBe("nl");
    expect(langFromBrowser(null)).toBe("nl");
  });

  it("never runs the rules for 'je' over English", () => {
    expect(formOf({ lang: "en", addressForm: "je" })).toBe("u");
    expect(formOf({ lang: "nl", addressForm: "je" })).toBe("je");
  });

  it("asks the country in English and 'u' or 'je' in Dutch before the app opens", () => {
    expect(mustBegin({ lang: "en", addressForm: null, country: null })).toBe(true);
    expect(mustBegin({ lang: "en", addressForm: null, country: "GB" })).toBe(false);
    expect(mustBegin({ lang: "nl", addressForm: null, country: "NL" })).toBe(true);
    expect(mustBegin({ lang: "nl", addressForm: "u", country: null })).toBe(false);
  });
});

describe("help after a scam, per country", () => {
  it("only names Dutch help in the Netherlands", () => {
    for (const { code } of countryList("en").all) {
      for (const lang of ["nl", "en"] as const) {
        const text = aftermathFor(code, lang);
        if (!["NL", "BE"].includes(code)) expect(text, `${code} ${lang}`).not.toMatch(DUTCH_HELP);
      }
    }
    expect(aftermathFor("NL", "en")).toBe(t("en").aftermath);
    expect(aftermathFor("BE", "nl")).toBe(t("nl").aftermathBe);
  });

  it("always starts with the bank, and numbers the steps", () => {
    expect(aftermathFor("GB", "en")).toMatch(/1\. Call your bank straight away[^]*4\. Report it to Report Fraud/);
    expect(aftermathFor("US", "en")).toMatch(/4\. .*reportfraud\.ftc\.gov[^]*\n5\. .*identitytheft\.gov/);
    expect(aftermathFor("FR", "en")).toContain("4. Report it to the police where you live");
  });

  it("gives that help in the app right away, in the person's language and country", async () => {
    const ctx = web();
    const user = await ctx.store.updateUser((await signedUp(ctx)).id, { country: "GB" });
    const res = await askLettie(ctx.deps, user, "I clicked on the link and gave them my code", null);
    const [check] = await ctx.store.listChecks(user.id, 1);
    expect(res.status).toBe("ok");
    expect(check.reply).toContain("reportfraud.police.uk");
  });

  it("recognises a call for help in English", () => {
    for (const s of ["I got scammed", "I clicked the link", "I've given them my card number", "my mum was scammed yesterday", "I fell for a scam"]) {
      expect(isScamAftermath(s), s).toBe(true);
    }
    for (const s of ["Is this a scam?", "Should I click the link?", "I gave her the letter, what now?"]) expect(isScamAftermath(s), s).toBe(false);
  });

  it("takes Belgium from a Belgian number and otherwise the Netherlands until someone says so", () => {
    expect(countryOf({ phone: "32470000000" })).toBe("BE");
    expect(countryOf({ phone: "" })).toBe("NL");
    expect(countryOf({ phone: "32470000000", country: "US" })).toBe("US");
  });
});

describe("mails in English", () => {
  it("sends the code in English and makes an English account", async () => {
    const ctx = web();
    const user = await signedUp(ctx);
    const mail = ctx.email.outbox[0];
    expect(user.lang).toBe("en");
    expect(mail.subject).toMatch(/^Your code for Lettie: \d{6}$/);
    expect(mail.text).not.toMatch(/\b(uw|Hallo|Groet)\b/);
    expect(mailHtml(mail)).toContain('<html lang="en">');
  });

  it("gives someone who is invited the language of their own phone", async () => {
    const ctx = web();
    const invite = await createInvite(ctx.deps, await signedUp(ctx), "Mum");
    if (!invite.ok) throw new Error("no invite");
    const res = await redeemInvite(ctx.deps, invite.secret, { consent: true, shareWithFamily: false, lang: "nl" });
    expect(res.ok && res.user.lang).toBe("nl");
  });

  it("reminds at ten in the morning where someone lives, in English", async () => {
    const ctx = web();
    const user = await ctx.store.updateUser((await signedUp(ctx)).id, { timezone: "America/New_York" });
    const res = await addOwnReminder(ctx.deps, user, { what: "call the doctor", date: "2027-01-20", daysBefore: 1 });
    expect(res.ok && res.reminder.dueAt).toBe("2027-01-19T15:00:00.000Z");
    ctx.setNow("2027-01-19T15:00:00Z");
    await sendWebReminders(ctx.deps);
    const mail = ctx.email.outbox.at(-1)!;
    expect(mail.subject).toBe("Reminder: call the doctor");
    expect(mail.card).toBe("Call the doctor\nTomorrow, Wednesday 20 January");
  });

  it("confirms the plan in English to a payer who uses Lettie in English", async () => {
    const ctx = web();
    const user = await signedUp(ctx);
    const family = await ctx.store.createFamily({ ...(await family0(ctx)), payerEmail: user.email! });
    await mailPlanStarted({ store: ctx.store, email: ctx.email }, family);
    const mail = ctx.email.outbox.at(-1)!;
    expect(mail.subject).toBe("Your Lettie plan is active");
    expect(mail.text).toContain("/en/terms");
    expect(mail.text).toContain("€12.99 (including VAT), every month");
  });
});

async function family0(ctx: ReturnType<typeof web>) {
  const { createPendingFamily } = await import("@/lib/families");
  const { id: _id, ...family } = await createPendingFamily(ctx.store, { email: null, currency: "EUR" });
  return { ...family, id: "en-family", startCode: "ENGLISH1" };
}

describe("dates", () => {
  it("counts the days where the reader is", () => {
    const at = new Date("2027-01-11T03:00:00Z"); // still the 10th in New York
    expect(whenText("2027-01-11", { lang: "en", timezone: "America/New_York" }, at).label).toBe("tomorrow, Monday 11 January");
    expect(whenText("2027-01-11", { lang: "nl" }, at).label).toBe("vandaag, maandag 11 januari");
    expect(reminderText({ what: "pay", deadline: "2027-01-11" }, at, { lang: "en", timezone: "America/New_York" }).body).toBe("Tomorrow, Monday 11 January");
  });

  it("only takes real time zones", () => {
    expect(isTimeZone("Pacific/Auckland")).toBe(true);
    expect(isTimeZone("Mars/Base")).toBe(false);
    expect(isTimeZone("")).toBe(false);
  });
});

describe("company addresses in other countries", () => {
  it("doesn't call a company's own country site a fake", () => {
    for (const d of ["vodafone.co.uk", "vodafone.ie", "dhl.co.uk", "amazon.ca", "paypal.co.uk", "google.co.nz"]) {
      expect(inspectAddress(`https://www.${d}/x`, "link", null)?.signals ?? [], d).not.toContain("lookalike");
    }
  });

  it("still catches lookalikes, also of British names", () => {
    for (const d of ["paypal-secure.co.uk", "dhl-parcel.ie", "royalmail-redelivery.com", "hmrc-refund.co.uk", "vodafone.top"]) {
      expect(inspectAddress(`https://${d}/x`, "link", null)?.signals ?? [], d).toContain("lookalike");
    }
    expect(inspectAddress("https://www.tax.service.gov.uk/x", "link", "HMRC")?.signals ?? []).not.toContain("lookalike");
  });

  it("keeps names under a double ending apart", () => {
    expect(normalizeDomain("track.dhl.co.za")).toBe("dhl.co.za");
  });
});
