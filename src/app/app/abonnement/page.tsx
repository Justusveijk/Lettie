import Link from "next/link";
import { config } from "@/lib/config";
import { signToken } from "@/lib/privacy";
import { site } from "@/lib/site";
import { getWebDeps } from "@/lib/web/deps";
import { helpedText, planView } from "@/lib/web/plan-view";
import { requireUser } from "@/lib/web/session";
import { PaidList } from "../_components/upgrade";

export const metadata = { title: "Abonnement" };

/** Signed, one-hour link to the existing cancel page (same flow as OPZEGGEN in WhatsApp). */
function cancelTokenFor(userId: string) {
  return signToken({ u: userId, exp: Math.floor(Date.now() / 1000) + 3600 }, "cancel");
}

export default async function Subscription({ searchParams }: { searchParams: Promise<{ betaald?: string; fout?: string }> }) {
  const user = await requireUser();
  const { betaald, fout } = await searchParams;
  const deps = getWebDeps();
  const family = user.familyId ? await deps.store.getFamily(user.familyId) : null;
  const status = family?.status ?? null;
  const members = family ? await deps.store.countFamilyMembers(family.id) : 1;
  const active = status === "active" || status === "past_due";
  const cancelToken = cancelTokenFor(user.id);
  const plan = await planView(user);
  const helped = helpedText(plan.month);
  const left = plan.freeLeftThisMonth;

  return (
    <>
      <h1>Abonnement</h1>
      {betaald && !active && <p className="notice">Bedankt! We wachten nog op de bevestiging van uw bank. Dat duurt meestal een paar seconden.</p>}
      {betaald && active && <p className="ok">Bedankt, het is geregeld. Iedereen in uw gezin kan nu onbeperkt vragen stellen.</p>}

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
              gratis {left === 1 ? "vraag" : "vragen"} over deze maand (van de {plan.freeLimit}). Op {plan.resetsOnText} krijgt u er
              weer {plan.freeLimit}.
            </p>
            {helped && <p>Deze maand heeft Lettie voor u {helped}.</p>}
            <p className="hint">
              Gratis blijft altijd: {plan.freeLimit} {plan.freeLimit === 1 ? "vraag" : "vragen"} per maand, één keer proberen van elke extra (herinneringen, winkelcheck, familie, brief schrijven, vaste lasten, bonnetjes), en
              hulp als u bent opgelicht.
            </p>
          </div>
          <form className="lcard" method="post" action="/api/app/checkout">
            <h2 style={{ marginTop: 0 }}>Gezinsabonnement</h2>
            <p>
              <strong>{site.priceNl} per maand</strong> voor uw hele gezin, tot {config.familySeats} mensen. Maandelijks opzegbaar.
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
        </>
      )}
    </>
  );
}

export const instant = false;
