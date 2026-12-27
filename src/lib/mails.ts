import { APP_STORES, appStoreOf, type AppStore } from "./app-stores";
import { forPerson } from "./address";
import { config } from "./config";
import { eur, formatDate } from "./i18n";
import { planEurCents } from "./payments";
import { seatsFor } from "./seats";
import type { Store } from "./store/types";
import { todayIn } from "./time";
import type { Family } from "./types";
import type { EmailMessage, EmailSender } from "./web/email";

/** Mails about the plan, to whoever pays. Dutch only: the plan is sold in dollars nowhere yet. */

interface MailDeps {
  store: Store;
  email?: EmailSender;
  log?: (event: string, data?: Record<string, unknown>) => void;
}

const day = (iso: string) => formatDate(todayIn(new Date(iso)), "nl", { year: true });

/** Sends one mail to the payer, in "u" or "je". A mail that fails never undoes the payment itself. */
async function toPayer(deps: MailDeps, family: Family, what: string, subject: string, text: string, extras: Pick<EmailMessage, "mark" | "button"> = {}) {
  if (!deps.email || !family.payerEmail || family.currency !== "EUR") return;
  try {
    const form = (await deps.store.getUserByEmail(family.payerEmail))?.addressForm;
    await deps.email.send({ to: family.payerEmail, subject: forPerson(form, subject), text: forPerson(form, text), ...extras, mark: extras.mark && forPerson(form, extras.mark) });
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

export const mailPlanStarted = (deps: MailDeps, family: Family) =>
  toPayer(deps, family, "plan_started", "Uw abonnement op Lettie is actief", `Hallo,\n\nBedankt, uw betaling is binnen. Uw hele gezin kan nu onbeperkt vragen stellen.\n\n${planTerms(family)}\n\nGroet,\nLettie`, { mark: "Uw hele gezin kan nu onbeperkt vragen stellen." });

export const mailPackBought = (deps: MailDeps, family: Family, questions: number, amountCents: number, appStore: AppStore | null = null) =>
  toPayer(
    deps,
    family,
    "pack_bought",
    "Uw losse vragen voor Lettie",
    `Hallo,\n\nBedankt, uw betaling is binnen: ${questions} losse vragen voor ${eur(amountCents)} (inclusief btw). Dit is één betaling, geen abonnement. De vragen vervallen niet.\n\n${appStore ? `Geld terug vraagt u bij ${APP_STORES[appStore].company}: ${APP_STORES[appStore].refundUrl}` : `Bedenkt u zich binnen 14 dagen? Vragen die nog niet gebruikt zijn, betalen wij terug. Dat regelt u in de app, onder Abonnement: ${config.baseUrl}/app/abonnement`}\nDe voorwaarden: ${config.baseUrl}/voorwaarden\nVragen? Mail ${config.supportEmail}.\n\nGroet,\nLettie`,
    { mark: "De vragen vervallen niet." },
  );

export const mailPlanCancelled = (deps: MailDeps, family: Family) =>
  toPayer(
    deps,
    family,
    "plan_cancelled",
    "Uw abonnement op Lettie is opgezegd",
    `Hallo,\n\nHet gezinsabonnement op Lettie is opgezegd. Er wordt niets meer afgeschreven.${family.paidUntil ? ` Het werkt nog tot ${day(family.paidUntil)}.` : ""}\n\nToch weer beginnen? Dat kan altijd: ${config.baseUrl}/app/abonnement\n\nGroet,\nLettie`,
    { mark: "Er wordt niets meer afgeschreven.", button: { label: "Naar Abonnement", url: `${config.baseUrl}/app/abonnement` } },
  );
