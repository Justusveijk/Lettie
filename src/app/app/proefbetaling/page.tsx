import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { addressed } from "@/components/addressed";
import { getDeps, mollieMode } from "@/lib/deps";
import { formOf, sayIn } from "@/lib/lang";
import { titled } from "@/lib/web/page-lang";
import { requireUser } from "@/lib/web/session";

export const generateMetadata = titled("Verlenging uitproberen", "Try a renewal");

const WHY: Record<string, [nl: string, en: string]> = {
  betaler: ["Alleen wie betaalt kan dit proberen.", "Only the person who pays can try this."],
  abonnement: ["Er loopt nu geen abonnement.", "No plan is running now."],
  mollie: ["Mollie weigerde de betaling.", "Mollie refused the payment."],
};

/** For testing before launch: next month's debit, today. Gone (404) as soon as Mollie's live key is in. */
export default async function TestRenewal({ searchParams }: { searchParams: Promise<{ fout?: string }> }) {
  await connection();
  if (mollieMode() !== "test") notFound();
  const user = await requireUser();
  const say = sayIn(user.lang);
  const { fout } = await searchParams;
  const family = user.familyId ? await getDeps().store.getFamily(user.familyId) : null;

  return addressed(
    formOf(user),
    <>
      <p className="hint" style={{ marginTop: 0 }}>
        <Link href="/app/abonnement">{say("‹ Abonnement", "‹ Plan")}</Link>
      </p>
      <h1>{say("Verlenging uitproberen", "Try a renewal")}</h1>
      <p className="lapp-lede">{say("Dit doet de volgende betaling nu al. Er gaat geen echt geld om.", "This makes the next payment now. No real money moves.")}</p>
      {fout && WHY[fout] && (
        <p className="error" role="alert">
          {say(...WHY[fout])}
        </p>
      )}
      <form className="lcard" method="post" action="/api/app/test-renewal">
        <p>
          {say("Stand nu:", "Status now:")} <strong>{family?.status ?? say("geen gezin", "no family")}</strong>
          {family?.paidUntil && <>, {say("betaald tot", "paid until")} {family.paidUntil.slice(0, 16).replace("T", " ")} UTC</>}
        </p>
        <button className="lbtn wide" type="submit">
          {say("Proefverlenging starten", "Start a test renewal")}
        </button>
      </form>
    </>,
  );
}

// Reads the query string or the database on every request.
export const instant = false;
