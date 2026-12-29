import { eur } from "@/lib/i18n";
import { config, type Lang } from "@/lib/config";
import { formOf, legalPages, sayIn } from "@/lib/lang";
import { addressed } from "@/components/addressed";
import { currentUser } from "@/lib/web/session";
import Link from "next/link";
import { site } from "@/lib/site";
import { type PlanView } from "@/lib/web/plan-view";

/** The three things that decide it, without "u" so the public pages can use it too. The full list sits behind a tap: see PaidExtras. */
export function PaidList({ lang }: { lang?: Lang }) {
  const say = sayIn(lang);
  return (
    <ul>
      <li>{say("Onbeperkt vragen stellen", "Ask as much as you like")}</li>
      <li>{say(`Tot ${config.familySeats} mensen`, `Up to ${config.familySeats} people`)}</li>
      <li>{say("Per maand betalen? Dan elke maand opzegbaar", "Paying monthly? Cancel any month")}</li>
    </ul>
  );
}

/** Everything else in the plan, for who wants to check before paying. */
export function PaidExtras({ lang }: { lang?: Lang }) {
  const say = sayIn(lang);
  return (
    <details className="extras">
      <summary>{say("Wat zit er nog meer bij?", "What else is included?")}</summary>
      <ul>
        <li>{say("Herinneringen", "Reminders")}</li>
        <li>{say("Webwinkels checken", "Web shop checks")}</li>
        <li>{say("Brieven laten schrijven", "Letter writing")}</li>
        <li>{say("Vaste lasten nakijken", "A look at your regular bills")}</li>
        <li>{say("Bonnen en garanties bewaren", "Receipts and warranties kept")}</li>
        <li>{say("Elke maand een kort overzicht", "A short overview every month")}</li>
      </ul>
    </details>
  );
}

/**
 * A pack of separate questions: a quiet second choice under the family plan. It says plainly what
 * it doesn't include, and what one question costs next to the plan, so the plan is the clear deal.
 */
export async function PackForm({ action, token }: { action: string; token?: string }) {
  const user = await currentUser();
  const say = sayIn(user?.lang);
  return addressed(
    formOf(user),
    <form className="lcard pack" method="post" action={action}>
      <input type="hidden" name="kind" value="pack" />
      {token && <input type="hidden" name="t" value={token} />}
      <h2 style={{ marginTop: 0 }}>{say("Liever los?", "Rather not subscribe?")}</h2>
      <p>
        <strong>
          {say(`${config.packQuestions} losse vragen voor ${eur(config.packEurCents)}`, `${config.packQuestions} single questions for ${eur(config.packEurCents, "en")}`)}
        </strong>{" "}
        {say(`(${site.packPerQuestionNl} per vraag). Geen abonnement.`, "No subscription.")}
      </p>
      <p className="hint">
        {say("Alleen vragen, zonder herinneringen of andere extra’s.", "Questions only, without reminders or other extras.")}
      </p>
      <label className="toggle">
        <input type="checkbox" name="agree" value="1" required />
        <span>
          {say("Ik ga akkoord met de", "I agree to the")} <Link href={legalPages(user?.lang).terms}>{say("voorwaarden", "terms")}</Link>.
        </span>
      </label>
      <button className="lbtn quiet wide" type="submit">
        {say(`${config.packQuestions} losse vragen kopen`, `Buy ${config.packQuestions} single questions`)}
      </button>
    </form>,
  );
}

/** The card when the free questions are used up. */
export async function OutOfFreeCard({ plan }: { plan: PlanView }) {
  const user = await currentUser();
  const say = sayIn(user?.lang);
  return addressed(
    formOf(user),
    <div className="out-of-free">
      <h1 className="home-title">{plan.freeLimit === 1 ? say("De gratis vraag is gebruikt", "The free question is used") : say("De gratis vragen zijn op", "The free questions are used up")}</h1>
      <p className="home-lede">{say(`Verder vragen kan voor ${site.priceNl} per maand, met uw hele gezin.`, `Keep asking for ${eur(config.priceEurCents, "en")} a month, with your whole family.`)}</p>
      <Link className="lbtn wide" href="/app/abonnement">
        {say("Bekijk het abonnement", "See the plan")}
      </Link>
    </div>,
  );
}

/** A small note where a paid feature would be, once its free try is used. */
export async function FeatureUpsell({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const say = sayIn(user?.lang);
  return addressed(
    formOf(user),
    <div className="upsell">
      <p>{children}</p>
      <Link href="/app/abonnement">{say("Bekijk het gezinsabonnement", "See the family plan")}</Link>
    </div>,
  );
}
