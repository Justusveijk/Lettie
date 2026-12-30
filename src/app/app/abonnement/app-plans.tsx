"use client";

import { legalPages } from "@/lib/lang";
import { addressed } from "@/components/addressed";
import { useAddressForm, useLang, useSay } from "@/components/address-context";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { storeAccountAction } from "../actions";
import { registerReceipt, settlePending } from "../_components/receipt";
import { APP_STORES, type AppStore } from "@/lib/app-stores";
import type { ProductIds } from "@/lib/store-products";
import { native, type NativeProduct } from "../_components/native-bridge";
import s from "@/components/plan-chooser.module.css";

interface Props {
  store: AppStore;
  ids: ProductIds;
  packQuestions: number;
  offerPlan: boolean;
  offerPack: boolean;
  /** What the plan gives. */
  children: React.ReactNode;
}

const PROBLEM: Record<string, [nl: string, en: string]> = {
  waiting: ["Uw betaling wordt nog verwerkt. Zodra die binnen is, staat het abonnement hier.", "Your payment is still being processed. Once it’s in, your plan will be here."],
  ended: ["Dit abonnement is niet meer geldig.", "This subscription is no longer valid."],
  other_account: ["Dit abonnement hoort bij een ander Lettie-account. Log in met het e-mailadres waarmee u het kocht.", "This subscription belongs to another Lettie account. Sign in with the email address you bought it with."],
  signed_out: ["U bent uitgelogd. Log opnieuw in en kies dan 'Aankopen herstellen'.", "You are signed out. Sign in again, then choose 'Restore purchases'."],
};

/** Buying in the phone app, through Apple or Google. The prices come from the store itself. */
export function AppPlans({ store, ids, packQuestions, offerPlan, offerPack, children }: Props) {
  const { company } = APP_STORES[store];
  const form = useAddressForm();
  const lang = useLang();
  const say = useSay();
  const router = useRouter();
  const [products, setProducts] = useState<NativeProduct[] | null>(null);
  const [year, setYear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const outcome = useRef<HTMLParagraphElement>(null);

  // The buttons are far below this message, so without scrolling it looks as if nothing happened.
  useEffect(() => {
    if (done || error) outcome.current?.scrollIntoView({ block: "center" });
  }, [done, error]);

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
      const account = await storeAccountAction(kind === "subs");
      if (!account) return router.refresh(); // somebody in the family was first
      const receipt = await native("buy", { id, kind, account });
      // No receipt: they closed the sheet, or the store has it but the phone didn't hand it over. Look once more.
      const res = receipt ? await registerReceipt(receipt) : (await settlePending()).find((r) => r.ok);
      if (!res) return setError(say("De aankoop is niet afgerond. Heeft u wel betaald? Kies dan 'Aankopen herstellen'. U betaalt niet nog eens.", "The purchase wasn’t completed. Did you pay after all? Then choose 'Restore purchases'. You won’t pay again."));
      if (!res.ok) return setError(say(...(PROBLEM[res.reason ?? ""] ?? ["De betaling is nog niet verwerkt. Kies straks 'Aankopen herstellen'. U betaalt niet nog eens.", "The payment isn’t processed yet. Choose 'Restore purchases' in a moment. You won’t pay again."])));
      setDone(kind === "subs" ? say("Bedankt, het is geregeld. Uw hele gezin kan nu onbeperkt vragen stellen.", "Thank you, it’s all set. Your whole family can now ask as much as they like.") : say(`Bedankt! U heeft ${packQuestions} losse vragen erbij.`, `Thank you! You have ${packQuestions} more single questions.`));
      router.refresh();
    }, say("Dat lukte niet. Heeft u wel betaald? Kies dan 'Aankopen herstellen'. U betaalt niet nog eens.", "That didn’t work. Did you pay after all? Then choose 'Restore purchases'. You won’t pay again."));

  const restore = () =>
    run(async () => {
      await storeAccountAction(false);
      // A pack that is paid but not registered yet is only in the first list, a running plan only in the second.
      const results = await settlePending();
      for (const receipt of await native("restore")) results.push(await registerReceipt(receipt));
      if (results.some((r) => r.ok)) {
        setDone(say("Gelukt, uw aankoop is hersteld.", "Done, your purchase is restored."));
        router.refresh();
      } else setError(say(...(PROBLEM[results[0]?.reason ?? ""] ?? [`Er is geen aankoop gevonden bij uw ${company}-account.`, `No purchase was found on your ${company} account.`])));
    }, say("Herstellen lukte niet. Probeer het later nog eens.", "Restoring didn’t work. Please try again later."));

  if (products && !price(ids.month) && !price(ids.pack)) {
    return (
      <div className="lcard">
        <p>{store === "apple" ? say("De App Store", "The App Store") : "Google Play"} {say("geeft nu geen antwoord. Probeer het later nog eens.", "isn’t answering right now. Please try again later.")}</p>
      </div>
    );
  }

  return addressed(
    form,
    <>
      {done && (
        <p className="ok" role="status" ref={outcome}>
          {done}
        </p>
      )}
      {error && (
        <p className="error" role="alert" ref={outcome}>
          {error}
        </p>
      )}
      {offerPlan && (
        <div className="lcard best">
          <h2 style={{ marginTop: 0 }}>{say("Gezinsabonnement", "Family plan")}</h2>
          <fieldset className={s.options}>
            <legend>{say("Hoe wilt u betalen?", "How do you want to pay?")}</legend>
            <label className={s.option}>
              <input type="radio" name="interval" checked={!year} onChange={() => setYear(false)} />
              <span>
                <strong>{price(ids.month) ?? "…"}</strong> {say("per maand", "a month")}
              </span>
            </label>
            <label className={s.option}>
              <input type="radio" name="interval" checked={year} onChange={() => setYear(true)} />
              <span>
                <strong>{price(ids.year) ?? "…"}</strong> {say("per jaar", "a year")}
              </span>
            </label>
          </fieldset>
          {children}
          <button className="lbtn wide" type="button" disabled={busy || !products} onClick={() => buy(year ? ids.year : ids.month, "subs")}>
            {busy ? say("Even geduld…", "One moment…") : say("Abonnement nemen", "Get the plan")}
          </button>
          <p className="hint">
            {say(
              `U betaalt via uw ${company}-account. Het abonnement gaat elk${year ? " jaar" : "e maand"} automatisch door, tot u het stopt.`,
              `You pay through your ${company} account. The plan renews automatically every ${year ? "year" : "month"}, until you cancel it.`,
            )}{" "}
            {store === "apple" ? say("Dat kan tot 24 uur voor de volgende betaling, in de instellingen van uw iPhone.", "You can do that up to 24 hours before the next payment, in your iPhone’s settings.") : say("Dat kan altijd, in de app Play Store.", "You can do that any time, in the Play Store app.")}
          </p>
        </div>
      )}
      {offerPack && price(ids.pack) && (
        <div className="lcard pack">
          <h2 style={{ marginTop: 0 }}>{say("Liever los?", "Rather not subscribe?")}</h2>
          <p>
            <strong>
              {packQuestions} {say("losse vragen voor", "single questions for")} {price(ids.pack)}
            </strong>
            {say(". Eén keer betalen, geen abonnement. Ze blijven staan tot u ze gebruikt.", ". Pay once, no subscription. They stay until you use them.")}
          </p>
          <button className="lbtn quiet wide" type="button" disabled={busy} onClick={() => buy(ids.pack, "in-app")}>
            {say(`${packQuestions} losse vragen kopen`, `Buy ${packQuestions} single questions`)}
          </button>
        </div>
      )}
      <p>
        <button className="linkbtn" type="button" disabled={busy} onClick={restore}>
          {say("Aankopen herstellen", "Restore purchases")}
        </button>
      </p>
      <p className="hint">
        <Link href={legalPages(lang).terms}>{say("Voorwaarden", "Terms")}</Link> ·{" "}
        <Link href={legalPages(lang).privacy}>{say("Privacyverklaring", "Privacy statement")}</Link>
      </p>
    </>,
  );
}

export function ManageAtStore() {
  const say = useSay();
  return (
    <button className="lbtn quiet wide" type="button" onClick={() => native("manageSubscription").catch(() => {})}>
      {say("Abonnement wijzigen of stoppen", "Change or cancel the plan")}
    </button>
  );
}
