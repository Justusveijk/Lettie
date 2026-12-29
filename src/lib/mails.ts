import { APP_STORES, appStoreOf, storeTexts, type AppStore } from "./app-stores";
import { forPerson } from "./address";
import { config, type Lang } from "./config";
import { eur, formatDate } from "./i18n";
import { planEurCents } from "./payments";
import { seatsFor } from "./seats";
import type { Store } from "./store/types";
import { todayIn } from "./time";
import type { Family } from "./types";
import type { EmailMessage, EmailSender } from "./web/email";

/** Mails about the plan, to whoever pays, in the language they use Lettie in. */

interface MailDeps {
  store: Store;
  email?: EmailSender;
  log?: (event: string, data?: Record<string, unknown>) => void;
}

const day = (iso: string, lang: Lang = "nl") => formatDate(todayIn(new Date(iso)), lang, { year: true });

type Mail = Pick<EmailMessage, "subject" | "text" | "mark" | "button">;

/** Sends one mail to the payer, in "u" or "je" or in English. A mail that fails never undoes the payment itself. */
async function toPayer(deps: MailDeps, family: Family, what: string, nl: Mail, en: Mail) {
  if (!deps.email || !family.payerEmail || family.currency !== "EUR") return;
  try {
    const user = await deps.store.getUserByEmail(family.payerEmail);
    const form = user?.addressForm;
    await deps.email.send(
      user?.lang === "en"
        ? { to: family.payerEmail, ...en, lang: "en" }
        : { to: family.payerEmail, ...nl, subject: forPerson(form, nl.subject), text: forPerson(form, nl.text), mark: nl.mark && forPerson(form, nl.mark) },
    );
  } catch (err) {
    deps.log?.("email_failed", { what, error: String(err).slice(0, 120) });
  }
}

/** What someone agreed to: the law asks that they get this in writing. */
export function planTerms(family: Family): string {
  // Bought in the phone app: the store sends the receipt, and stopping or money back goes through the store.
  const appStore = appStoreOf(family);
  if (appStore) {
    const { name, company, refundUrl, howToStop } = APP_STORES[appStore];
    return `Gezinsabonnement op Lettie, voor ${seatsFor(family)} mensen, per ${family.interval === "year" ? "jaar" : "maand"}.
Betaald via ${name}. De bon krijgt u van ${company}.${family.paidUntil ? `\nVolgende afschrijving: ${day(family.paidUntil)}. Dat gaat automatisch.` : ""}

Stoppen kan altijd: ${howToStop}.
Geld terug vraagt u bij ${company}: ${refundUrl}
De voorwaarden: ${config.baseUrl}/voorwaarden
Vragen? Mail ${config.supportEmail}.`;
  }
  const year = family.interval === "year";
  const price = eur(planEurCents(family.interval ?? "month", family.extraSeats ?? 0));
  const next = family.paidUntil ? `\nVolgende afschrijving: ${day(family.paidUntil)}, daarna elk${year ? " jaar" : "e maand"}. Dat gaat automatisch.` : "";
  return `Gezinsabonnement op Lettie, voor ${seatsFor(family)} mensen.
Betaald: ${price} (inclusief btw), per ${year ? "jaar" : "maand"}.${next}

Stoppen kan altijd. U kunt opzeggen in de app, onder Abonnement: ${config.baseUrl}/app/abonnement
Bedenkt u zich binnen 14 dagen? Kies daar dan 'Overeenkomst herroepen'. U krijgt uw geld terug.
De voorwaarden: ${config.baseUrl}/voorwaarden
Vragen? Mail ${config.supportEmail}.`;
}

/** The same in English. */
export function planTermsEn(family: Family): string {
  const year = family.interval === "year";
  const every = year ? "year" : "month";
  const links = `The terms: ${config.baseUrl}/en/terms\nQuestions? Email ${config.supportEmail}.`;
  const appStore = appStoreOf(family);
  if (appStore) {
    const { name, company, refundUrl, howToStop } = storeTexts(appStore, "en");
    return `Lettie family plan, for ${seatsFor(family)} people, paid every ${every}.
Paid through ${name}. ${company} sends you the receipt.${family.paidUntil ? `\nNext payment: ${day(family.paidUntil, "en")}. This happens automatically.` : ""}

You can cancel any time: ${howToStop}.
Ask ${company} for your money back: ${refundUrl}
${links}`;
  }
  const price = eur(planEurCents(family.interval ?? "month", family.extraSeats ?? 0), "en");
  const next = family.paidUntil ? `\nNext payment: ${day(family.paidUntil, "en")}, and every ${every} after that. This happens automatically.` : "";
  return `Lettie family plan, for ${seatsFor(family)} people.
Paid: ${price} (including VAT), every ${every}.${next}

You can cancel any time, in the app under Plan: ${config.baseUrl}/app/abonnement
Changed your mind within 14 days? Choose 'Withdraw from the contract' there. You get your money back.
${links}`;
}

export const mailPlanStarted = (deps: MailDeps, family: Family) =>
  toPayer(
    deps,
    family,
    "plan_started",
    {
      subject: "Uw abonnement op Lettie is actief",
      text: `Hallo,\n\nBedankt, uw betaling is binnen. Uw hele gezin kan nu onbeperkt vragen stellen.\n\n${planTerms(family)}\n\nGroet,\nLettie`,
      mark: "Uw hele gezin kan nu onbeperkt vragen stellen.",
    },
    {
      subject: "Your Lettie plan is active",
      text: `Hello,\n\nThank you, your payment is in. Your whole family can now ask as much as they like.\n\n${planTermsEn(family)}\n\nKind regards,\nLettie`,
      mark: "Your whole family can now ask as much as they like.",
    },
  );

export const mailPackBought = (deps: MailDeps, family: Family, questions: number, amountCents: number, appStore: AppStore | null = null) => {
  const plan = `${config.baseUrl}/app/abonnement`;
  const store = appStore && APP_STORES[appStore];
  return toPayer(
    deps,
    family,
    "pack_bought",
    {
      subject: "Uw losse vragen voor Lettie",
      text: `Hallo,\n\nBedankt, uw betaling is binnen: ${questions} losse vragen voor ${eur(amountCents)} (inclusief btw). Dit is één betaling, geen abonnement. De vragen vervallen niet.\n\n${store ? `Geld terug vraagt u bij ${store.company}: ${store.refundUrl}` : `Bedenkt u zich binnen 14 dagen? Vragen die nog niet gebruikt zijn, betalen wij terug. Dat regelt u in de app, onder Abonnement: ${plan}`}\nDe voorwaarden: ${config.baseUrl}/voorwaarden\nVragen? Mail ${config.supportEmail}.\n\nGroet,\nLettie`,
      mark: "De vragen vervallen niet.",
    },
    {
      subject: "Your single questions for Lettie",
      text: `Hello,\n\nThank you, your payment is in: ${questions} single questions for ${eur(amountCents, "en")} (including VAT). This is one payment, not a subscription. The questions don't expire.\n\n${store ? `Ask ${store.company} for your money back: ${store.refundUrl}` : `Changed your mind within 14 days? We pay back questions you haven't used. You can do this in the app, under Plan: ${plan}`}\nThe terms: ${config.baseUrl}/en/terms\nQuestions? Email ${config.supportEmail}.\n\nKind regards,\nLettie`,
      mark: "The questions don't expire.",
    },
  );
};

export const mailPlanCancelled = (deps: MailDeps, family: Family) => {
  const plan = `${config.baseUrl}/app/abonnement`;
  return toPayer(
    deps,
    family,
    "plan_cancelled",
    {
      subject: "Uw abonnement op Lettie is opgezegd",
      text: `Hallo,\n\nHet gezinsabonnement op Lettie is opgezegd. Er wordt niets meer afgeschreven.${family.paidUntil ? ` Het werkt nog tot ${day(family.paidUntil)}.` : ""}\n\nToch weer beginnen? Dat kan altijd: ${plan}\n\nGroet,\nLettie`,
      mark: "Er wordt niets meer afgeschreven.",
      button: { label: "Naar Abonnement", url: plan },
    },
    {
      subject: "Your Lettie plan is cancelled",
      text: `Hello,\n\nYour Lettie family plan is cancelled. Nothing more will be charged.${family.paidUntil ? ` It still works until ${day(family.paidUntil, "en")}.` : ""}\n\nWant to start again? You can, any time: ${plan}\n\nKind regards,\nLettie`,
      mark: "Nothing more will be charged.",
      button: { label: "Go to Plan", url: plan },
    },
  );
};
