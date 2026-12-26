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
import { appleProducts } from "@/lib/apple";
import { APPLE_REFUND_URL, APPLE_SUBSCRIPTIONS_URL } from "@/lib/mails";
import { inIphoneApp } from "@/lib/web/native";
import { requireUser } from "@/lib/web/session";
import { seatsAction } from "../actions";
import { PackForm, PaidList } from "../_components/upgrade";
import { ApplePlans, ManageAtApple } from "./apple-plans";
import { PaymentCheck } from "./payment-check";

export const metadata = { title: "Abonnement" };

const SEAT_TEXT: Record<string, string> = {
  ok: "Gelukt, het aantal plekken is aangepast.",
  not_payer: "Alleen wie betaalt kan plekken aanpassen.",
  in_use: "Alle plekken zijn in gebruik.",
  max: "Meer plekken kan niet.",
};

/** Signed, one-hour link to the existing cancel page (same flow as OPZEGGEN in WhatsApp). */
function cancelTokenFor(userId: string) {
  return signToken({ u: userId, exp: Math.floor(Date.now() / 1000) + 3600 }, "cancel");
}

export default async function Subscription({ searchParams }: { searchParams: Promise<{ betaald?: string; fout?: string; pakket?: string; plek?: string }> }) {
  const user = await requireUser();
  const { betaald, fout, pakket, plek } = await searchParams;
  const deps = getWebDeps();
  const family = user.familyId ? await deps.store.getFamily(user.familyId) : null;
  const status = family?.status ?? null;
  const now = deps.now?.() ?? new Date();
  // "active": nothing to do. After a failed payment or a cancellation the form to pay stays in view.
  const active = status === "active";
  const cancelled = status === "cancelled" && isPaying(family, now);
  const day = (iso: string | Date) => formatDate(todayIn(new Date(iso)), "nl", { year: true });
  const taken = family ? await seatsTaken(deps.store, family) : 1;
  const seats = family ? seatsFor(family) : config.familySeats;
  const extra = family?.extraSeats ?? 0;
  const interval = family?.interval ?? "month";
  const per = interval === "year" ? "per jaar" : "per maand";
  const iphone = await inIphoneApp();
  const viaApple = family?.provider === "apple" && isPaying(family, now);
  // Extra people are only sold on the website, for a plan paid there.
  const mayChange = active && !!family && isPayer(family, user) && !viaApple && !iphone;
  const cancelToken = cancelTokenFor(user.id);
  const plan = await planView(user);
  const helped = helpedText(plan.month);
  const left = plan.freeLeft;
  // Asks the payment service, so only for the payer. When it doesn't answer, the button stays: the page behind it checks again.
  const withdrawable =
    !!family && isPayer(family, user) && plan.paying && (await mayWithdraw(deps, getPaymentProvider(family.currency), family, user).catch(() => true));

  return addressed(
    user.addressForm,
    <>
      <h1>Abonnement</h1>
      {betaald && !active && <PaymentCheck kind="plan" />}
      {betaald && active && <p className="ok">Bedankt, het is geregeld. Iedereen in uw gezin kan nu onbeperkt vragen stellen.</p>}
      {pakket &&
        (plan.creditsLeft > 0 ? (
          <p className="ok">
            Bedankt! U heeft nu {plan.creditsLeft} losse {plan.creditsLeft === 1 ? "vraag" : "vragen"}.
          </p>
        ) : (
          <PaymentCheck kind="pack" />
        ))}

      {active ? (
        <div className="lcard">
          <p className="stat">Actief</p>
          <p>
            Gezinsabonnement, {viaApple ? "betaald via de App Store" : `${eur(planEurCents(interval, extra))} ${per}`}. {taken} van de {seats} plekken gebruikt.
          </p>
          {plek && <p className={plek === "ok" ? "ok" : "error"}>{SEAT_TEXT[plek] ?? "Dat lukte niet. Probeert u het nog eens."}</p>}
          <p>
            <Link href="/app/familie">Familie uitnodigen</Link>
          </p>
          {mayChange && extra < maxExtraSeats() && (
            <form action={seatsAction}>
              <input type="hidden" name="delta" value="1" />
              <button className="lbtn quiet wide" type="submit">
                Eén plek erbij
              </button>
              <p className="hint">
                Vanaf de volgende betaling is het dan {eur(planEurCents(interval, extra + 1))} {per}.
              </p>
            </form>
          )}
          {mayChange && extra > 0 && taken < seats && (
            <form action={seatsAction}>
              <input type="hidden" name="delta" value="-1" />
              <button className="linkbtn" type="submit">
                Eén plek minder ({eur(planEurCents(interval, extra - 1))} {per})
              </button>
            </form>
          )}
          {viaApple ? (
            iphone ? (
              <ManageAtApple />
            ) : (
              <p className="hint">
                Opzeggen kan altijd, bij <a href={APPLE_SUBSCRIPTIONS_URL}>uw abonnementen bij Apple</a>.
              </p>
            )
          ) : (
            <p className="hint">
              Opzeggen kan altijd. <Link href={`/opzeggen?t=${cancelToken}`}>Abonnement opzeggen</Link>
            </p>
          )}
        </div>
      ) : (
        <>
          {status === "past_due" && family?.pastDueSince && (
            <p className="error">
              De laatste betaling is niet gelukt.{" "}
              {plan.paying ? `Het abonnement werkt nog tot ${day(graceEnds(family.pastDueSince))}.` : "Het abonnement staat nu stil."}{" "}
              {viaApple
                ? "Kijk op uw iPhone in Instellingen: tik bovenaan op uw naam, dan op Betaling en verzending."
                : "Betaal hieronder opnieuw, dan loopt alles gewoon door."}
            </p>
          )}
          {cancelled && family?.paidUntil && (
            <p className="notice">Uw abonnement is opgezegd. Het werkt nog tot {day(family.paidUntil)}. Er wordt niets meer afgeschreven.</p>
          )}
          {!plan.paying && (
          <div className="lcard">
            <p className="stat">{left}</p>
            <p>
              gratis {left === 1 ? "vraag" : "vragen"} over (van de {plan.freeLimit}{user.familyId ? ", samen met uw gezin" : ""}).
            </p>
            {plan.creditsLeft > 0 && (
              <p>
                <strong>
                  En nog {plan.creditsLeft} losse {plan.creditsLeft === 1 ? "vraag" : "vragen"}
                </strong>{" "}
                die u heeft gekocht.
              </p>
            )}
            {helped && <p>Deze maand heeft Lettie voor u {helped}.</p>}
            <p className="hint">
              Gratis: de eerste {plan.freeLimit} {plan.freeLimit === 1 ? "vraag" : "vragen"}, één keer proberen van elke extra (herinneringen, winkelcheck, familie, brief schrijven, vaste lasten, bonnetjes), en
              hulp als u bent opgelicht.
            </p>
          </div>
          )}
          {iphone && (
            <ApplePlans
              ids={appleProducts()}
              packQuestions={config.packQuestions}
              offerPlan={!(viaApple && status === "past_due")}
              offerPack={!plan.paying}
            >
              <PaidList />
            </ApplePlans>
          )}
          {!iphone && !viaApple && (
          <form className="lcard best" method="post" action="/api/app/checkout">
            <p className="best-tag">Beste keuze</p>
            <h2 style={{ marginTop: 0 }}>Gezinsabonnement</h2>
            <PlanChooser prices={site.planPrices} />
            <PaidList />
            {fout && (
              <p className="error" role="alert">
                {fout === "betalen" ? "Betalen kan nog niet. Dat komt er binnenkort aan." : fout === "storing" ? "Betalen lukt nu even niet. Er is niets afgeschreven. Probeer het later nog eens." : "Zet eerst een vinkje bij de voorwaarden."}
              </p>
            )}
            <label className="toggle">
              <input type="checkbox" name="agree" value="1" required />
              <span>
                Ik ga akkoord met de <Link href="/voorwaarden">voorwaarden</Link>.
              </span>
            </label>
            <button className="lbtn wide" type="submit">
              Betalen met iDEAL
            </button>
            <p className="hint">
              Betalen gaat via Mollie. Lettie ziet uw bankgegevens niet.
            </p>
          </form>
          )}
          {!iphone && !plan.paying && <PackForm action="/api/app/checkout" />}
        </>
      )}
      {(iphone || viaApple) && (
        <p className="hint">
          Betaald via de App Store? Geld terug vraagt u <a href={APPLE_REFUND_URL}>bij Apple</a>.
        </p>
      )}
      {(withdrawable || (plan.creditsLeft > 0 && !iphone)) && (
        <p className="hint">
          Net betaald en toch niet? <Link href="/app/abonnement/herroepen">Overeenkomst herroepen</Link> kan binnen 14 dagen.
        </p>
      )}
    </>,
  );
}

export const instant = false;
