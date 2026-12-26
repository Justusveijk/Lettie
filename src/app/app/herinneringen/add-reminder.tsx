"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm } from "@/components/address-context";
import { useActionState, useEffect, useRef, useState } from "react";
import { addReminderAction, type ReminderFormState } from "../actions";

/** `trial`: not paying yet, so this is the one free reminder. */
export function AddReminder({ trial = false }: { trial?: boolean }) {
  const address = useAddressForm();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ReminderFormState, FormData>(addReminderAction, {});
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  if (!open) {
    return (
      <button type="button" className="lbtn quiet wide" onClick={() => setOpen(true)}>
        Zelf een herinnering maken{trial ? " (1 keer gratis)" : ""}
      </button>
    );
  }

  return addressed(
    address,
    <form ref={form} action={action} className="lcard">
      <h2 style={{ marginTop: 0 }}>Nieuwe herinnering</h2>
      {state.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p className="ok">
          Komt goed, de herinnering staat erin.{state.taste ? " Dit was uw gratis proef van herinneringen." : ""}
        </p>
      )}
      <div className="field">
        <label htmlFor="what">Waaraan wilt u herinnerd worden?</label>
        <input id="what" name="what" type="text" required maxLength={120} placeholder="Bijvoorbeeld: huisarts bellen" />
      </div>
      <div className="field">
        <label htmlFor="date">Op welke dag?</label>
        <input id="date" name="date" type="date" required />
      </div>
      <div className="field">
        <label htmlFor="before">Wanneer wilt u het seintje?</label>
        <select id="before" name="before" defaultValue="3">
          <option value="0">Op de dag zelf</option>
          <option value="1">Een dag van tevoren</option>
          <option value="3">Drie dagen van tevoren</option>
          <option value="7">Een week van tevoren</option>
        </select>
      </div>
      <button className="lbtn wide" type="submit" disabled={pending}>
        {pending ? "Even geduld…" : "Opslaan"}
      </button>
    </form>,
  );
}
