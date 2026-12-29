import { formOf, legalPages, sayIn } from "@/lib/lang";
import { titled } from "@/lib/web/page-lang";
import { addressed } from "@/components/addressed";
import Link from "next/link";
import { PlanChooser } from "@/components/plan-chooser";
import { config } from "@/lib/config";
import { eur, formatDate } from "@/lib/i18n";
import { planEurCents } from "@/lib/payments";
import { graceEnds, isPaying } from "@/lib/plan";
import { signToken } from "@/lib/privacy";
import { isPayer, maxExtraSeats, seatsFor, seatsTaken } from "@/lib/seats";
import { site } from "@/lib/site";
import { todayIn } from "@/lib/time";
import { getPaymentProvider } from "@/lib/deps";
import { getWebDeps } from "@/lib/web/deps";
import { mayWithdraw } from "@/lib/web/payments";
import { helpedText, planView } from "@/lib/web/plan-view";
import { APP_STORES, appStoreOf, storeTexts } from "@/lib/app-stores";
import { productIds } from "@/lib/store-products";
import { inPhoneApp } from "@/lib/web/native";
import { requireUser } from "@/lib/web/session";
import { seatsAction } from "../actions";
import { PackForm, PaidExtras, PaidList } from "../_components/upgrade";
import { AppPlans, ManageAtStore } from "./app-plans";
import { PaymentCheck } from "./payment-check";

export const generateMetadata = titled("Abonnement", "Plan");

const SEAT_TEXT: Record<string, [nl: string, en: string]> = {
  ok: ["Gelukt, het aantal plekken is aangepast.", "Done, the number of places is changed."],
  not_payer: ["Alleen wie betaalt kan plekken aanpassen.", "Only the person who pays can change places."],
  in_use: ["Alle plekken zijn in gebruik.", "All places are in use."],
  max: ["Meer plekken kan niet.", "No more places are possible."],
};

/** Signed, one-hour link to the existing cancel page (same flow as OPZEGGEN in WhatsApp). */
function cancelTokenFor(userId: string) {
  return signToken({ u: userId, exp: Math.floor(Date.now() / 1000) + 3600 }, "cancel");
}

export default async function Subscription({ searchParams }: { searchParams: Promise<{ betaald?: string; fout?: string; pakket?: string; plek?: string }> }) {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const { betaald, fout, pakket, plek } = await searchParams;
  const deps = getWebDeps();
  const family = user.familyId ? await deps.store.getFamily(user.familyId) : null;
  const status = family?.status ?? null;
  const now = deps.now?.() ?? new Date();
  // "active": nothing to do. After a failed payment or a cancellation the form to pay stays in view.
  const active = status === "active";
  const cancelled = status === "cancelled" && isPaying(family, now);
  const day = (iso: string | Date) => formatDate(todayIn(new Date(iso)), user.lang, { year: true });
  const taken = family ? await seatsTaken(deps.store, family) : 1;
  const seats = family ? seatsFor(family) : config.familySeats;
  const extra = family?.extraSeats ?? 0;
  const interval = family?.interval ?? "month";
  const per = interval === "year" ? say("per jaar", "a year") : say("per maand", "a month");
  const app = await inPhoneApp();
  const paidIn = appStoreOf(family);
  const store = paidIn && isPaying(family, now) ? paidIn : null;
  const refundAt = store ? storeTexts(store, user.lang) : app ? storeTexts(app, user.lang) : null;
  // Extra people are only sold on the website, for a plan paid there.
  const mayChange = active && !!family && isPayer(family, user) && !store && !app;
  const cancelToken = cancelTokenFor(user.id);
  const plan = await planView(user);
  const helped = helpedText(plan.month, user.lang);
  const left = plan.freeLeft;
  // Asks the payment service, so only for the payer. When it doesn't answer, the button stays: the page behind it checks again.
  const withdrawable =
    !!family && isPayer(family, user) && plan.paying && (await mayWithdraw(deps, getPaymentProvider(family.currency), family, user).catch(() => true));

  return addressed(
    formOf(user),
    <>
      <h1>{say("Abonnement", "Plan")}</h1>
      {betaald && !active && <PaymentCheck kind="plan" />}
      {betaald && active && <p className="ok">{say("Bedankt, het is geregeld. Iedereen in uw gezin kan nu onbeperkt vragen stellen.", "Thank you, it’s all set. Everyone in your family can now ask as much as they like.")}</p>}
      {pakket &&
        (plan.creditsLeft > 0 ? (
          <p className="ok">
            {say(
              `Bedankt! U heeft nu ${plan.creditsLeft} losse ${plan.creditsLeft === 1 ? "vraag" : "vragen"}.`,
              `Thank you! You now have ${plan.creditsLeft} single ${plan.creditsLeft === 1 ? "question" : "questions"}.`,
            )}
          </p>
        ) : (
          <PaymentCheck kind="pack" />
        ))}

      {active ? (
        <div className="lcard">
          <p className="stat">{say("Actief", "Active")}</p>
          <p>
            {say("Gezinsabonnement", "Family plan")},{" "}
            {store ? `${say("betaald via", "paid through")} ${storeTexts(store, user.lang).name}` : `${eur(planEurCents(interval, extra), user.lang)} ${per}`}.{" "}
            {say(`${taken} van de ${seats} plekken gebruikt.`, `${taken} of ${seats} places used.`)}
          </p>
          {plek && <p className={plek === "ok" ? "ok" : "error"}>{say(...(SEAT_TEXT[plek] ?? ["Dat lukte niet. Probeert u het nog eens.", "That didn’t work. Please try again."]))}</p>}
          <p>
            <Link href="/app/familie">{say("Familie uitnodigen", "Invite family")}</Link>
          </p>
          {mayChange && extra < maxExtraSeats() && (
            <form action={seatsAction}>
              <input type="hidden" name="delta" value="1" />
              <button className="lbtn quiet wide" type="submit">
                {say("Eén plek erbij", "Add one place")}
              </button>
              <p className="hint">
                {say("Vanaf de volgende betaling is het dan", "From the next payment it will be")} {eur(planEurCents(interval, extra + 1), user.lang)} {per}.
              </p>
            </form>
          )}
          {mayChange && extra > 0 && taken < seats && (
            <form action={seatsAction}>
              <input type="hidden" name="delta" value="-1" />
              <button className="linkbtn" type="submit">
                {say("Eén plek minder", "One place less")} ({eur(planEurCents(interval, extra - 1), user.lang)} {per})
              </button>
            </form>
          )}
          {store ? (
            app === store ? (
              <ManageAtStore />
            ) : (
              <p className="hint">
                {say("Opzeggen kan altijd, bij", "You can cancel any time, under")}{" "}
                <a href={APP_STORES[store].subscriptionsUrl}>{say("uw abonnementen bij", "your subscriptions at")} {APP_STORES[store].company}</a>.
              </p>
            )
          ) : (
            <p className="hint">
              {say("Opzeggen kan altijd.", "You can cancel any time.")} <Link href={`/opzeggen?t=${cancelToken}`}>{say("Abonnement opzeggen", "Cancel the plan")}</Link>
            </p>
          )}
        </div>
      ) : (
        <>
          {status === "past_due" && family?.pastDueSince && (
            <p className="error">
              {say("De laatste betaling is niet gelukt.", "The last payment didn’t go through.")}{" "}
              {plan.paying ? `${say("Het abonnement werkt nog tot", "The plan still works until")} ${day(graceEnds(family.pastDueSince))}.` : say("Het abonnement staat nu stil.", "The plan is on hold now.")}{" "}
              {store
                ? storeTexts(store, user.lang).howToFixPayment
                : say("Betaal hieronder opnieuw, dan loopt alles gewoon door.", "Pay again below and everything carries on.")}
            </p>
          )}
          {cancelled && family?.paidUntil && (
            <p className="notice">{say(
                `Uw abonnement is opgezegd. Het werkt nog tot ${day(family.paidUntil)}. Er wordt niets meer afgeschreven.`,
                `Your plan is cancelled. It still works until ${day(family.paidUntil)}. Nothing more will be charged.`,
              )}</p>
          )}
          {!plan.paying && (
          <div className="lcard">
            <p className="stat">{left}</p>
            <p>
              {say(
                `gratis ${left === 1 ? "vraag" : "vragen"} over${user.familyId ? ", samen met uw gezin" : ""}`,
                `free ${left === 1 ? "question" : "questions"} left${user.familyId ? ", shared with your family" : ""}`,
              )}
            </p>
            {plan.creditsLeft > 0 && (
              <p>
                <strong>
                  {say(
                    `En nog ${plan.creditsLeft} losse ${plan.creditsLeft === 1 ? "vraag" : "vragen"}`,
                    `And ${plan.creditsLeft} single ${plan.creditsLeft === 1 ? "question" : "questions"}`,
                  )}
                </strong>{" "}
                {say("die u heeft gekocht.", "that you bought.")}
              </p>
            )}
            {helped && <p>{user.lang === "en" ? `This month Lettie ${helped} for you.` : `Deze maand heeft Lettie voor u ${helped}.`}</p>}
            <p className="hint">{say("Elke extra mag u één keer gratis proberen. Hulp na oplichting is altijd gratis.", "You can try every extra once for free. Help after a scam is always free.")}</p>
          </div>
          )}
          {app && (
            <AppPlans
              store={app}
              ids={productIds(app)}
              packQuestions={config.packQuestions}
              offerPlan={!(store && status === "past_due")}
              offerPack={!plan.paying}
            >
              <PaidList lang={user.lang} />
              <PaidExtras lang={user.lang} />
            </AppPlans>
          )}
          {!app && !store && (
          <form className="lcard best" method="post" action="/api/app/checkout">
            <p className="best-tag">{say("Beste keuze", "Best choice")}</p>
            <h2 style={{ marginTop: 0 }}>{say("Gezinsabonnement", "Family plan")}</h2>
            <PlanChooser prices={site.planPrices} />
            <PaidList lang={user.lang} />
            <PaidExtras lang={user.lang} />
            {fout && (
              <p className="error" role="alert">
                {fout === "betalen" ? say("Betalen kan nog niet. Dat komt er binnenkort aan.", "Paying isn’t possible yet. It’s coming soon.") : fout === "storing" ? say("Betalen lukt nu even niet. Er is niets afgeschreven. Probeer het later nog eens.", "Paying doesn’t work right now. Nothing was charged. Please try again later.") : say("Zet eerst een vinkje bij de voorwaarden.", "Tick the box for the terms first.")}
              </p>
            )}
            <label className="toggle">
              <input type="checkbox" name="agree" value="1" required />
              <span>
                {say("Ik ga akkoord met de", "I agree to the")} <Link href={legalPages(user.lang).terms}>{say("voorwaarden", "terms")}</Link>.
              </span>
            </label>
            <button className="lbtn wide" type="submit">
              {say("Betalen met iDEAL", "Pay with iDEAL")}
            </button>
            <p className="hint">
              {say("Lettie ziet uw bankgegevens niet.", "iDEAL only works with a Dutch bank account. Lettie doesn’t see your bank details.")}
            </p>
          </form>
          )}
          {!app && !plan.paying && <PackForm action="/api/app/checkout" />}
        </>
      )}
      {refundAt && (
        <p className="hint">
          {say(`Betaald via ${refundAt.name}? Geld terug vraagt u`, `Paid through ${refundAt.name}? Ask for your money back`)}{" "}
          <a href={refundAt.refundUrl}>
            {say("bij", "at")} {refundAt.company}
          </a>
          .
        </p>
      )}
      {(withdrawable || (plan.creditsLeft > 0 && !app)) && (
        <p className="hint">
          {say("Net betaald en toch niet?", "Just paid and changed your mind?")}{" "}
          <Link href="/app/abonnement/herroepen">{say("Overeenkomst herroepen", "Withdraw from the contract")}</Link> {say("kan binnen 14 dagen.", "within 14 days.")}
        </p>
      )}
    </>,
  );
}

export const instant = false;
