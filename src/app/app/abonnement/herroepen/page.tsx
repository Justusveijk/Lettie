import { formOf, sayIn } from "@/lib/lang";
import { titled } from "@/lib/web/page-lang";
import { addressed } from "@/components/addressed";
import Link from "next/link";
import { getDeps, getPaymentProvider } from "@/lib/deps";
import { creditsLeft } from "@/lib/limits";
import { mayWithdraw } from "@/lib/web/payments";
import { requireUser } from "@/lib/web/session";
import { withdrawAction } from "../../actions";

export const generateMetadata = titled("Overeenkomst herroepen", "Withdraw from the contract");

/** Undoing the plan or a pack within 14 days. The law asks for this button, with a confirmation step. */
export default async function Withdraw({ searchParams }: { searchParams: Promise<{ klaar?: string; fout?: string }> }) {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const { klaar, fout } = await searchParams;
  const deps = getDeps();
  const family = user.familyId ? await deps.store.getFamily(user.familyId) : null;
  const plan = !!family && (await mayWithdraw(deps, getPaymentProvider(family.currency), family, user));
  const packs = family && user.email ? await creditsLeft(deps.store, family.id) : 0;

  return addressed(
    formOf(user),
    <>
      <p className="hint" style={{ marginTop: 0 }}>
        <Link href="/app/abonnement">{say("‹ Abonnement", "‹ Plan")}</Link>
      </p>
      <h1>{say("Overeenkomst herroepen", "Withdraw from the contract")}</h1>
      {fout && (
        <p className="error" role="alert">
          {say("Dat lukte niet. Probeer het nog eens.", "That didn’t work. Please try again.")}
        </p>
      )}
      {klaar ? (
        <p className="ok">{say("Gelukt. U krijgt een mail als bewijs, en binnen 14 dagen uw geld terug.", "Done. You’ll get an email as proof, and your money back within 14 days.")}</p>
      ) : (
        <>
          <p className="lapp-lede">{say("Bedenkt u zich binnen 14 dagen na het betalen? Dan krijgt u uw geld terug.", "Changed your mind within 14 days of paying? Then you get your money back.")}</p>
          {plan && (
            <form action={withdrawAction} className="lcard">
              <h2 style={{ marginTop: 0 }}>{say("Gezinsabonnement", "Family plan")}</h2>
              <p>{say("Het stopt meteen, voor uw hele gezin. We sturen de bevestiging naar", "It stops right away, for your whole family. We’ll send the confirmation to")} {user.email}.</p>
              <input type="hidden" name="what" value="plan" />
              <button className="lbtn wide" type="submit">
                {say("Herroeping bevestigen", "Confirm withdrawal")}
              </button>
            </form>
          )}
          {packs > 0 && (
            <form action={withdrawAction} className="lcard">
              <h2 style={{ marginTop: 0 }}>{say("Losse vragen", "Single questions")}</h2>
              <p>
                {say(
                  `Er zijn nog ${packs} losse ${packs === 1 ? "vraag" : "vragen"} over. Alleen wat niet gebruikt is, betalen we terug. We sturen de bevestiging naar`,
                  `${packs} single ${packs === 1 ? "question is" : "questions are"} left. We only pay back what isn’t used. We’ll send the confirmation to`,
                )}{" "}
                {user.email}.
              </p>
              <input type="hidden" name="what" value="pack" />
              <button className="lbtn wide" type="submit">
                {say("Herroeping bevestigen", "Confirm withdrawal")}
              </button>
            </form>
          )}
          {!plan && packs === 0 && (
            <p className="empty">
              {say(
                "Er is nu niets om te herroepen. Alleen wie betaalde kan dit doen. Opzeggen kan altijd, onder",
                "There is nothing to withdraw from now. Only the person who paid can do this. You can cancel any time, under",
              )}{" "}
              <Link href="/app/abonnement">{say("Abonnement", "Plan")}</Link>.
            </p>
          )}
        </>
      )}
    </>,
  );
}

export const instant = false;
