import Link from "next/link";
import { config } from "@/lib/config";
import { signToken } from "@/lib/privacy";
import { site } from "@/lib/site";
import { getWebDeps } from "@/lib/web/deps";
import { helpedText, planView } from "@/lib/web/plan-view";
import { requireUser } from "@/lib/web/session";
import { PackForm, PaidList } from "../_components/upgrade";

export const metadata = { title: "Abonnement" };

/** Signed, one-hour link to the existing cancel page (same flow as OPZEGGEN in WhatsApp). */
function cancelTokenFor(userId: string) {
  return signToken({ u: userId, exp: Math.floor(Date.now() / 1000) + 3600 }, "cancel");
}

export default async function Subscription({ searchParams }: { searchParams: Promise<{ betaald?: string; fout?: string; pakket?: string }> }) {
  const user = await requireUser();
  const { betaald, fout, pakket } = await searchParams;
  const deps = getWebDeps();
  const family = user.familyId ? await deps.store.getFamily(user.familyId) : null;
  const status = family?.status ?? null;
  const members = family ? await deps.store.countFamilyMembers(family.id) : 1;
  const active = status === "active" || status === "past_due";
  const cancelToken = cancelTokenFor(user.id);
  const plan = await planView(user);
  const helped = helpedText(plan.month);
  const left = plan.freeLeft;

  return (
    <>
      <h1>Abonnement</h1>
      {betaald && !active && <p className="notice">Bedankt! We wachten nog op de bevestiging van uw bank. Dat duurt meestal een paar seconden.</p>}
      {betaald && active && <p className="ok">Bedankt, het is geregeld. Iedereen in uw gezin kan nu onbeperkt vragen stellen.</p>}
      {pakket && (
        <p className={plan.creditsLeft > 0 ? "ok" : "notice"}>
          {plan.creditsLeft > 0
            ? `Bedankt! U heeft nu ${plan.creditsLeft} losse ${plan.creditsLeft === 1 ? "vraag" : "vragen"}.`
            : "Bedankt! We wachten nog op de bevestiging van uw bank. Dat duurt meestal een paar seconden; ververs dan deze pagina."}
        </p>
      )}

      {active ? (
        <div className="lcard">
          <p className="stat">Actief</p>
          <p>
            Gezinsabonnement, {site.priceNl} per maand. {members} van de {config.familySeats} plekken gebruikt.
          </p>
          {status === "past_due" && (
            <p className="notice">De laatste afschrijving is niet gelukt. We proberen het nog eens. Lettie blijft gewoon werken.</p>
          )}
          <p>
            <Link href="/app/familie">Familie uitnodigen</Link>
          </p>
          <p className="hint">
            Opzeggen kan altijd, per maand. <Link href={`/opzeggen?t=${cancelToken}`}>Abonnement opzeggen</Link>
          </p>
        </div>
      ) : (
        <>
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
          <form className="lcard best" method="post" action="/api/app/checkout">
            <p className="best-tag">Beste keuze</p>
            <h2 style={{ marginTop: 0 }}>Gezinsabonnement</h2>
            <p className="plan-price">
              <strong>{site.priceNl}</strong> per maand
            </p>
            <p>
              Voor uw hele gezin, tot {config.familySeats} mensen, zo vaak als u wilt. Maandelijks opzegbaar.
            </p>
            <PaidList />
            <p className="hint">Werkt in de app én via WhatsApp.</p>
            {fout && <p className="error">Zet eerst een vinkje bij de voorwaarden.</p>}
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
              De eerste betaling gaat met iDEAL, daarna schrijven we het maandelijks af. Betalen gaat via Mollie; Lettie ziet uw
              bankgegevens niet.
            </p>
          </form>
          <PackForm action="/api/app/checkout" />
        </>
      )}
    </>
  );
}

export const instant = false;
