import { appStoreOf } from "../app-stores";
import { forPerson } from "../address";
import { config } from "../config";
import { applyPaymentEvent, type Deps } from "../engine";
import { formatDate } from "../i18n";
import { creditsLeft } from "../limits";
import type { PaymentProvider } from "../payments";
import { isPaying } from "../plan";
import { isPayer } from "../seats";
import { todayIn } from "../time";
import type { Family, User } from "../types";

/** Paying in the web app: the check when someone comes back from the bank, and changing your mind. */

/**
 * Asks the payment provider itself what this family paid. Normally its message (the webhook) gets
 * here first; this makes sure nobody who paid is left waiting when that message is late or lost.
 */
export async function checkPayments(deps: Deps, provider: PaymentProvider, family: Family): Promise<void> {
  for (const event of await provider.findPayments(family)) await applyPaymentEvent(deps, event, provider.name);
}

const DAY = 24 * 3600 * 1000;
/** 14 days after the day of paying, to the end of the last day. */
const WITHDRAW_MS = 15 * DAY;

/**
 * May this person still undo the plan? Within 14 days of the contract, so counted from the payment
 * it started with, not from a later monthly debit.
 */
export async function mayWithdraw(deps: Pick<Deps, "now">, provider: PaymentProvider, family: Family, user: Pick<User, "email">): Promise<boolean> {
  const now = deps.now?.() ?? new Date();
  // Bought in the phone app: the money is at Apple or Google, so they pay it back.
  if (appStoreOf(family) || !isPayer(family, user) || !isPaying(family, now)) return false;
  const start = await provider.contractStart(family);
  return !!start && now.getTime() - start.getTime() < WITHDRAW_MS;
}

/**
 * Undoes the plan: nothing is debited any more and it stops now. The money goes back by hand in the
 * payment provider's dashboard, so Lettie's own mailbox is told first: if that mail fails, nothing
 * has happened yet and the person can try again.
 */
export async function withdraw(deps: Deps, provider: PaymentProvider, family: Family, user: User): Promise<boolean> {
  if (!deps.email || !(await mayWithdraw(deps, provider, family, user))) return false;
  await askRefund(deps, `Gezinsabonnement herroepen. Betaal de eerste betaling terug.`, family);
  await provider.cancel(family);
  await deps.store.updateFamily(family.id, { status: "cancelled", paidUntil: null });
  await confirm(deps, user, "uw gezinsabonnement op Lettie", "Het abonnement is gestopt en er wordt niets meer afgeschreven.");
  deps.log?.("plan_withdrawn");
  return true;
}

/** The same for separate questions that were not used yet. They leave when the money is paid back. */
export async function withdrawPack(deps: Deps, family: Family, user: User): Promise<boolean> {
  const left = await creditsLeft(deps.store, family.id);
  if (!deps.email || !user.email || left === 0) return false;
  await askRefund(deps, `Losse vragen herroepen: nog ${left} over. Controleer of de aankoop hoogstens 14 dagen oud is en betaal terug wat niet gebruikt is.`, family, user.email);
  await confirm(deps, user, "uw losse vragen voor Lettie", "Vragen die al gebruikt zijn, betalen wij niet terug.");
  deps.log?.("pack_withdrawn");
  return true;
}

async function askRefund(deps: Deps, what: string, family: Family, from = family.payerEmail) {
  await deps.email!.send({
    to: config.supportEmail,
    subject: "Terugbetalen binnen 14 dagen",
    text: `${what}\n\nKlant bij ${family.provider ?? "de betaaldienst"}: ${family.providerCustomerId ?? "zoek op gezin"}\nGezin: ${family.id}\nE-mail: ${from ?? "onbekend"}`,
    plain: true,
  });
}

/** The receipt the law asks for: what was undone, and when. */
async function confirm(deps: Deps, user: User, what: string, then: string) {
  const now = deps.now?.() ?? new Date();
  const time = now.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit", timeZone: config.timezone });
  try {
    await deps.email!.send({
      to: user.email!,
      subject: "Wij hebben de herroeping ontvangen",
      text: forPerson(user.addressForm, `Hallo${user.name ? ` ${user.name}` : ""},\n\nU heeft ${what} herroepen op ${formatDate(todayIn(now), "nl", { year: true })} om ${time}. ${then}\n\nU krijgt uw geld binnen 14 dagen terug op de rekening waarmee u betaalde.\n\nGroet,\nLettie`),
      mark: forPerson(user.addressForm, "U krijgt uw geld binnen 14 dagen terug"),
    });
  } catch (err) {
    deps.log?.("email_failed", { what: "withdrawn", error: String(err).slice(0, 120) });
  }
}
