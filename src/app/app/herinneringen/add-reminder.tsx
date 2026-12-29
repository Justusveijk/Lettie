"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm, useSay } from "@/components/address-context";
import { useActionState, useEffect, useRef, useState } from "react";
import { addReminderAction, type ReminderFormState } from "../actions";

/** `trial`: not paying yet, so this is the one free reminder. */
export function AddReminder({ trial = false }: { trial?: boolean }) {
  const address = useAddressForm();
  const say = useSay();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ReminderFormState, FormData>(addReminderAction, {});
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  if (!open) {
    return (
      <>
        <button type="button" className="lbtn quiet wide" onClick={() => setOpen(true)}>
          {say("Zelf een herinnering maken", "Make your own reminder")}
        </button>
        {trial && <p className="hint center">{say("Eén keer gratis", "One free try")}</p>}
      </>
    );
  }

  return addressed(
    address,
    <form ref={form} action={action} className="lcard">
      <h2 style={{ marginTop: 0 }}>{say("Nieuwe herinnering", "New reminder")}</h2>
      {state.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p className="ok">
          {say("Komt goed, de herinnering staat erin.", "All set, the reminder is in.")}
          {state.taste ? say(" Dit was uw gratis proef van herinneringen.", " This was your free try of reminders.") : ""}
        </p>
      )}
      <div className="field">
        <label htmlFor="what">{say("Waaraan wilt u herinnerd worden?", "What should Lettie remind you of?")}</label>
        <input id="what" name="what" type="text" required maxLength={120} placeholder={say("Bijvoorbeeld: huisarts bellen", "For example: call the doctor")} />
      </div>
      <div className="field">
        <label htmlFor="date">{say("Op welke dag?", "On which day?")}</label>
        <input id="date" name="date" type="date" required />
      </div>
      <div className="field">
        <label htmlFor="before">{say("Wanneer wilt u het seintje?", "When do you want the reminder?")}</label>
        <select id="before" name="before" defaultValue="3">
          <option value="0">{say("Op de dag zelf", "On the day itself")}</option>
          <option value="1">{say("Een dag van tevoren", "One day before")}</option>
          <option value="3">{say("Drie dagen van tevoren", "Three days before")}</option>
          <option value="7">{say("Een week van tevoren", "A week before")}</option>
        </select>
      </div>
      <button className="lbtn wide" type="submit" disabled={pending}>
        {pending ? say("Even geduld…", "One moment…") : say("Opslaan", "Save")}
      </button>
    </form>,
  );
}
