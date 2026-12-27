import { addressed } from "@/components/addressed";
import { currentUser } from "@/lib/web/session";
import Link from "next/link";
import { config } from "@/lib/config";
import { site } from "@/lib/site";
import { type PlanView } from "@/lib/web/plan-view";

/** The three things that decide it, without "u" so the public pages can use it too. The full list sits behind a tap: see PaidExtras. */
export function PaidList() {
  return (
    <ul>
      <li>Onbeperkt vragen stellen</li>
      <li>Tot {config.familySeats} mensen</li>
      <li>Per maand betalen? Dan elke maand opzegbaar</li>
    </ul>
  );
}

/** Everything else in the plan, for who wants to check before paying. */
export function PaidExtras() {
  return (
    <details className="extras">
      <summary>Wat zit er nog meer bij?</summary>
      <ul>
        <li>Herinneringen</li>
        <li>Webwinkels checken</li>
        <li>Brieven laten schrijven</li>
        <li>Vaste lasten nakijken</li>
        <li>Bonnen en garanties bewaren</li>
        <li>Elke maand een kort overzicht</li>
      </ul>
    </details>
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
        ({site.packPerQuestionNl} per vraag). Geen abonnement.
      </p>
      <p className="hint">
        Alleen vragen, zonder herinneringen of andere extra’s.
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
  return addressed(
    (await currentUser())?.addressForm,
    <div className="out-of-free">
      <h1 className="home-title">{plan.freeLimit === 1 ? "De gratis vraag is gebruikt" : "De gratis vragen zijn op"}</h1>
      <p className="home-lede">Verder vragen kan voor {site.priceNl} per maand, met uw hele gezin.</p>
      <Link className="lbtn wide" href="/app/abonnement">
        Bekijk het abonnement
      </Link>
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
