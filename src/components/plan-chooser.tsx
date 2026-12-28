"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm, useLang, useSay } from "@/components/address-context";
import { useState } from "react";
import s from "./plan-chooser.module.css";

export interface PlanPrices {
  month: number;
  year: number;
  extraMonth: number;
  extraYear: number;
  /** People in the plan, and the most a family can have. */
  included: number;
  max: number;
}

/** Month or year, and for how many people. Sends "interval" and "extra" with the form around it. */
export function PlanChooser({ prices: p }: { prices: PlanPrices }) {
  const form = useAddressForm();
  const lang = useLang();
  const say = useSay();
  const eur = (cents: number) => {
    const amount = (cents / 100).toFixed(2).replace(".00", "");
    return `€${lang === "en" ? amount : amount.replace(".", ",")}`;
  };
  const [year, setYear] = useState(false);
  const [extra, setExtra] = useState(0);
  const total = year ? p.year + extra * p.extraYear : p.month + extra * p.extraMonth;
  return addressed(
    form,
    <div className={s.chooser}>
      <fieldset className={s.options}>
        <legend>{say("Hoe wilt u betalen?", "How do you want to pay?")}</legend>
        <label className={s.option}>
          <input type="radio" name="interval" value="month" checked={!year} onChange={() => setYear(false)} />
          <span>
            <strong>{eur(p.month)}</strong> {say("per maand", "a month")}
          </span>
        </label>
        <label className={s.option}>
          <input type="radio" name="interval" value="year" checked={year} onChange={() => setYear(true)} />
          <span>
            <strong>{eur(p.year)}</strong> {say("per jaar", "a year")}
            <small>{say("U bespaart", "You save")} {eur(p.month * 12 - p.year)}</small>
          </span>
        </label>
      </fieldset>
      {p.max > p.included && (
        <label className={s.people}>
          {say("Voor hoeveel mensen?", "For how many people?")}
          <select name="extra" value={extra} onChange={(e) => setExtra(Number(e.target.value))}>
            {Array.from({ length: p.max - p.included + 1 }, (_, n) => (
              <option key={n} value={n}>
                {n === 0
                  ? say(`Tot ${p.included} mensen`, `Up to ${p.included} people`)
                  : `${p.included + n} ${say("mensen", "people")} (+ ${eur(n * (year ? p.extraYear : p.extraMonth))})`}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className={s.total} aria-live="polite">
        {say("U betaalt nu", "You pay")} <strong>{eur(total)}</strong>
        {say(
          `, en daarna elk${year ? " jaar" : "e maand"} hetzelfde bedrag. Dat gaat automatisch.`,
          ` now, and the same amount every ${year ? "year" : "month"} after that. This happens automatically.`,
        )}
      </p>
    </div>,
  );
}
