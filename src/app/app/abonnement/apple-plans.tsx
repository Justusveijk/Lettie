"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm } from "@/components/address-context";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { appleAccountAction } from "../actions";
import { registerReceipt } from "../_components/apple-receipt";
import { native, type NativeProduct } from "../_components/native-bridge";
import s from "@/components/plan-chooser.module.css";

interface Ids {
  month: string;
  year: string;
  pack: string;
}

interface Props {
  ids: Ids;
  packQuestions: number;
  offerPlan: boolean;
  offerPack: boolean;
  /** What the plan gives. */
  children: React.ReactNode;
}

const PROBLEM: Record<string, string> = {
  ended: "Dit abonnement is niet meer geldig.",
  other_account: "Dit abonnement hoort bij een ander Lettie-account. Log in met het e-mailadres waarmee u het kocht.",
  signed_out: "U bent uitgelogd. Log opnieuw in en kies dan 'Aankopen herstellen'.",
};

/** Buying in the iPhone app, through Apple. The prices come from the App Store itself. */
export function ApplePlans({ ids, packQuestions, offerPlan, offerPack, children }: Props) {
  const form = useAddressForm();
  const router = useRouter();
  const [products, setProducts] = useState<NativeProduct[] | null>(null);
  const [year, setYear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    native("products", { ids: [ids.month, ids.year, ids.pack] })
      .then(setProducts)
      .catch(() => setProducts([]));
  }, [ids.month, ids.year, ids.pack]);

  const price = (id: string) => products?.find((p) => p.id === id)?.price;

  async function run(what: () => Promise<void>, failed: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await what();
    } catch {
      setError(failed);
    }
    setBusy(false);
  }

  const buy = (id: string, kind: "subs" | "in-app") =>
    run(async () => {
      const account = await appleAccountAction(kind === "subs");
      if (!account) return router.refresh(); // somebody in the family was first
      const receipt = await native("buy", { id, kind, account });
      if (!receipt) return;
      const res = await registerReceipt(receipt);
      if (!res.ok) return setError(PROBLEM[res.reason ?? ""] ?? "De betaling is nog niet verwerkt. Kies straks 'Aankopen herstellen'. U betaalt niet nog eens.");
      setDone(kind === "subs" ? "Bedankt, het is geregeld. Uw hele gezin kan nu onbeperkt vragen stellen." : `Bedankt! U heeft ${packQuestions} losse vragen erbij.`);
      router.refresh();
    }, "Dat lukte niet. Heeft u wel betaald? Kies dan 'Aankopen herstellen'. U betaalt niet nog eens.");

  const restore = () =>
    run(async () => {
      await appleAccountAction(false);
      const results = [];
      for (const receipt of await native("restore")) results.push(await registerReceipt(receipt));
      if (results.some((r) => r.ok)) {
        setDone("Gelukt, uw aankoop is hersteld.");
        router.refresh();
      } else setError(PROBLEM[results[0]?.reason ?? ""] ?? "Er is geen aankoop gevonden bij uw Apple-account.");
    }, "Herstellen lukte niet. Probeer het later nog eens.");

  if (products && !price(ids.month) && !price(ids.pack)) {
    return (
      <div className="lcard">
        <p>De App Store geeft nu geen antwoord. Probeer het later nog eens.</p>
      </div>
    );
  }

  return addressed(
    form,
    <>
      {done && (
        <p className="ok" role="status">
          {done}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {offerPlan && (
        <div className="lcard best">
          <h2 style={{ marginTop: 0 }}>Gezinsabonnement</h2>
          <fieldset className={s.options}>
            <legend>Hoe wilt u betalen?</legend>
            <label className={s.option}>
              <input type="radio" name="interval" checked={!year} onChange={() => setYear(false)} />
              <span>
                <strong>{price(ids.month) ?? "…"}</strong> per maand
              </span>
            </label>
            <label className={s.option}>
              <input type="radio" name="interval" checked={year} onChange={() => setYear(true)} />
              <span>
                <strong>{price(ids.year) ?? "…"}</strong> per jaar
              </span>
            </label>
          </fieldset>
          {children}
          <button className="lbtn wide" type="button" disabled={busy || !products} onClick={() => buy(year ? ids.year : ids.month, "subs")}>
            {busy ? "Even geduld…" : "Abonnement nemen"}
          </button>
          <p className="hint">
            U betaalt via uw Apple-account. Het abonnement gaat elk{year ? " jaar" : "e maand"} automatisch door, tot u het stopt. Dat
            kan tot 24 uur voor de volgende betaling, in de instellingen van uw iPhone.
          </p>
        </div>
      )}
      {offerPack && price(ids.pack) && (
        <div className="lcard pack">
          <h2 style={{ marginTop: 0 }}>Liever los?</h2>
          <p>
            <strong>
              {packQuestions} losse vragen voor {price(ids.pack)}
            </strong>
            . Eén keer betalen, geen abonnement. Ze blijven staan tot u ze gebruikt.
          </p>
          <button className="lbtn quiet wide" type="button" disabled={busy} onClick={() => buy(ids.pack, "in-app")}>
            {packQuestions} losse vragen kopen
          </button>
        </div>
      )}
      <p>
        <button className="linkbtn" type="button" disabled={busy} onClick={restore}>
          Aankopen herstellen
        </button>
      </p>
      <p className="hint">
        <Link href="/voorwaarden">Voorwaarden</Link> · <Link href="/privacy">Privacyverklaring</Link>
      </p>
    </>,
  );
}

export function ManageAtApple() {
  return (
    <button className="lbtn quiet wide" type="button" onClick={() => native("manageSubscription").catch(() => {})}>
      Abonnement wijzigen of stoppen
    </button>
  );
}
