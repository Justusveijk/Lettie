import { addressed } from "@/components/addressed";
import Link from "next/link";
import { getDeps, getPaymentProvider } from "@/lib/deps";
import { creditsLeft } from "@/lib/limits";
import { mayWithdraw } from "@/lib/web/payments";
import { requireUser } from "@/lib/web/session";
import { withdrawAction } from "../../actions";

export const metadata = { title: "Overeenkomst herroepen" };

/** Undoing the plan or a pack within 14 days. The law asks for this button, with a confirmation step. */
export default async function Withdraw({ searchParams }: { searchParams: Promise<{ klaar?: string; fout?: string }> }) {
  const user = await requireUser();
  const { klaar, fout } = await searchParams;
  const deps = getDeps();
  const family = user.familyId ? await deps.store.getFamily(user.familyId) : null;
  const plan = !!family && (await mayWithdraw(deps, getPaymentProvider(family.currency), family, user));
  const packs = family && user.email ? await creditsLeft(deps.store, family.id) : 0;

  return addressed(
    user.addressForm,
    <>
      <p className="hint" style={{ marginTop: 0 }}>
        <Link href="/app/abonnement">‹ Abonnement</Link>
      </p>
      <h1>Overeenkomst herroepen</h1>
      {fout && (
        <p className="error" role="alert">
          Dat lukte niet. Probeer het nog eens.
        </p>
      )}
      {klaar ? (
        <p className="ok">Gelukt. U krijgt een mail als bewijs, en binnen 14 dagen uw geld terug.</p>
      ) : (
        <>
          <p className="lapp-lede">Bedenkt u zich binnen 14 dagen na het betalen? Dan krijgt u uw geld terug.</p>
          {plan && (
            <form action={withdrawAction} className="lcard">
              <h2 style={{ marginTop: 0 }}>Gezinsabonnement</h2>
              <p>Het stopt meteen, voor uw hele gezin. We sturen de bevestiging naar {user.email}.</p>
              <input type="hidden" name="what" value="plan" />
              <button className="lbtn wide" type="submit">
                Herroeping bevestigen
              </button>
            </form>
          )}
          {packs > 0 && (
            <form action={withdrawAction} className="lcard">
              <h2 style={{ marginTop: 0 }}>Losse vragen</h2>
              <p>
                Er zijn nog {packs} losse {packs === 1 ? "vraag" : "vragen"} over. Alleen wat niet gebruikt is, betalen we terug. We sturen de
                bevestiging naar {user.email}.
              </p>
              <input type="hidden" name="what" value="pack" />
              <button className="lbtn wide" type="submit">
                Herroeping bevestigen
              </button>
            </form>
          )}
          {!plan && packs === 0 && (
            <p className="empty">
              Er is nu niets om te herroepen. Alleen wie betaalde kan dit doen. Opzeggen kan altijd, onder{" "}
              <Link href="/app/abonnement">Abonnement</Link>.
            </p>
          )}
        </>
      )}
    </>,
  );
}

export const instant = false;
