"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm } from "@/components/address-context";
import { useState } from "react";
import s from "./plan-chooser.module.css";

const eur = (cents: number) => `€${(cents / 100).toFixed(2).replace(".", ",").replace(",00", "")}`;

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
  const [year, setYear] = useState(false);
  const [extra, setExtra] = useState(0);
  const total = year ? p.year + extra * p.extraYear : p.month + extra * p.extraMonth;
  return addressed(
    form,
    <div className={s.chooser}>
      <fieldset className={s.options}>
        <legend>Hoe wilt u betalen?</legend>
        <label className={s.option}>
          <input type="radio" name="interval" value="month" checked={!year} onChange={() => setYear(false)} />
          <span>
            <strong>{eur(p.month)}</strong> per maand
          </span>
        </label>
        <label className={s.option}>
          <input type="radio" name="interval" value="year" checked={year} onChange={() => setYear(true)} />
          <span>
            <strong>{eur(p.year)}</strong> per jaar
            <small>U bespaart {eur(p.month * 12 - p.year)}</small>
          </span>
        </label>
      </fieldset>
      {p.max > p.included && (
        <label className={s.people}>
          Voor hoeveel mensen?
          <select name="extra" value={extra} onChange={(e) => setExtra(Number(e.target.value))}>
            {Array.from({ length: p.max - p.included + 1 }, (_, n) => (
              <option key={n} value={n}>
                {n === 0
                  ? `Tot ${p.included} mensen`
                  : `${p.included + n} mensen (+ ${eur(n * (year ? p.extraYear : p.extraMonth))})`}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className={s.total} aria-live="polite">
        U betaalt nu <strong>{eur(total)}</strong>, en daarna elk{year ? " jaar" : "e maand"} hetzelfde bedrag. Dat gaat
        automatisch.
      </p>
    </div>,
  );
}
