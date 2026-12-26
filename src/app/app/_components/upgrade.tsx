import { addressed } from "@/components/addressed";
import { currentUser } from "@/lib/web/session";
import Link from "next/link";
import { config } from "@/lib/config";
import { site } from "@/lib/site";
import { helpedText, type PlanView } from "@/lib/web/plan-view";

/** What the family plan adds. Same list everywhere, matching WhatsApp's paywall. */
export async function PaidList() {
  return addressed(
    (await currentUser())?.addressForm,
    <ul>
      <li>Onbeperkt brieven, berichten en vragen</li>
      <li>Herinneringen voor betaal- en uiterste data</li>
      <li>Webwinkels en aanbiedingen laten checken</li>
      <li>Brieven laten schrijven, vaste lasten nakijken en bonnetjes bewaren</li>
      <li>Uw hele gezin doet mee, tot {config.familySeats} mensen</li>
    </ul>,
  );
}

/**
 * A pack of separate questions: a quiet second choice under the family plan. It says plainly what
 * it doesn't include, and what one question costs next to the plan, so the plan is the clear deal.
 */
export async function PackForm({ action, token }: { action: string; token?: string }) {
  return addressed(
    (await currentUser())?.addressForm,
    <form className="lcard pack" method="post" action={action}>
      <input type="hidden" name="kind" value="pack" />
      {token && <input type="hidden" name="t" value={token} />}
      <h2 style={{ marginTop: 0 }}>Liever los?</h2>
      <p>
        <strong>
          {config.packQuestions} losse vragen voor {site.packNl}
        </strong>{" "}
        ({site.packPerQuestionNl} per vraag). Eén keer betalen, geen abonnement. Ze blijven staan tot u ze gebruikt, en uw gezin
        kan ze ook gebruiken.
      </p>
      <p className="hint">
        Alleen vragen: geen herinneringen, winkelcheck, brieven schrijven of bonnetjes. Vraagt u vaker dan{" "}
        {Math.floor(config.priceEurCents / (config.packEurCents / config.packQuestions))} keer per maand, dan is het abonnement
        goedkoper.
      </p>
      <label className="toggle">
        <input type="checkbox" name="agree" value="1" required />
        <span>
          Ik ga akkoord met de <Link href="/voorwaarden">voorwaarden</Link>.
        </span>
      </label>
      <button className="lbtn quiet wide" type="submit">
        {config.packQuestions} losse vragen kopen
      </button>
    </form>,
  );
}

/** The card when the free questions are used up. */
export async function OutOfFreeCard({ plan }: { plan: PlanView }) {
  const helped = helpedText(plan.month);
  return addressed(
    (await currentUser())?.addressForm,
    <div className="lcard">
      <h2 style={{ marginTop: 0 }}>
        {plan.freeLimit === 1 ? "De gratis vraag is gebruikt" : `De ${plan.freeLimit} gratis vragen zijn op`}
      </h2>
      {helped && <p>Deze maand heeft Lettie voor u {helped}.</p>}
      <p>Wilt u verder vragen? Met het gezinsabonnement ({site.priceNl} per maand):</p>
      <PaidList />
      <Link className="lbtn wide" href="/app/abonnement">
        Bekijk het abonnement
      </Link>
      <p className="hint">
        Liever los? {config.packQuestions} losse vragen kosten {site.packNl}, onder <Link href="/app/abonnement">Abonnement</Link>
        . Of vraag uw zoon, dochter of kleinkind om het voor u te regelen.
      </p>
    </div>,
  );
}

/** A small note where a paid feature would be, once its free try is used. */
export async function FeatureUpsell({ children }: { children: React.ReactNode }) {
  return addressed(
    (await currentUser())?.addressForm,
    <div className="upsell">
      <p>{children}</p>
      <Link href="/app/abonnement">Bekijk het gezinsabonnement</Link>
    </div>,
  );
}
