import Link from "next/link";
import { config } from "@/lib/config";
import { site } from "@/lib/site";
import { helpedText, type PlanView } from "@/lib/web/plan-view";

/** What the family plan adds. Same list everywhere, matching WhatsApp's paywall. */
export function PaidList() {
  return (
    <ul>
      <li>Onbeperkt brieven, berichten en vragen</li>
      <li>Herinneringen voor betaal- en uiterste data</li>
      <li>Webwinkels en aanbiedingen laten checken</li>
      <li>Brieven laten schrijven, vaste lasten nakijken en bonnetjes bewaren</li>
      <li>Uw hele gezin doet mee, tot {config.familySeats} mensen</li>
    </ul>
  );
}

/** The card when this month's free questions are used up. */
export function OutOfFreeCard({ plan }: { plan: PlanView }) {
  const helped = helpedText(plan.month);
  return (
    <div className="lcard">
      <h2 style={{ marginTop: 0 }}>
        {plan.freeLimit === 1 ? "Uw gratis vraag van deze maand is gebruikt" : `Uw ${plan.freeLimit} gratis vragen van deze maand zijn op`}
      </h2>
      {helped && <p>Deze maand heeft Lettie voor u {helped}.</p>}
      <p>
        Op {plan.resetsOnText} krijgt u er weer {plan.freeLimit}. Wilt u niet wachten? Met het gezinsabonnement ({site.priceNl} per
        maand):
      </p>
      <PaidList />
      <Link className="lbtn wide" href="/app/abonnement">
        Bekijk het abonnement
      </Link>
      <p className="hint">Of vraag uw zoon, dochter of kleinkind om het voor u te regelen.</p>
    </div>
  );
}

/** A small note where a paid feature would be, once its free try is used. */
export function FeatureUpsell({ children }: { children: React.ReactNode }) {
  return (
    <div className="upsell">
      <p>{children}</p>
      <Link href="/app/abonnement">Bekijk het gezinsabonnement</Link>
    </div>
  );
}
