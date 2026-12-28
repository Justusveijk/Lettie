"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm, useSay } from "@/components/address-context";
import { useActionState, useState } from "react";
import { reportAnswerAction, type ReportState } from "../../actions";

/** A wrong or hurtful answer can be reported here. Google asks this of every app that writes with AI. */
export function ReportAnswer({ checkId, email }: { checkId: string; email: string | null }) {
  const form = useAddressForm();
  const say = useSay();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ReportState, FormData>(reportAnswerAction, {});
  if (state.sent) {
    return (
      <p className="ok" role="status">
        {say("Bedankt, wij kijken ernaar.", "Thank you, we’ll look into it.")}
      </p>
    );
  }
  if (!open) {
    return (
      <p>
        <button type="button" className="linkbtn" onClick={() => setOpen(true)}>
          {say("Klopt dit antwoord niet? Meld het", "Is this answer wrong? Report it")}
        </button>
      </p>
    );
  }
  return addressed(
    form,
    <form action={action} className="lcard">
      {state.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
      <input type="hidden" name="checkId" value={checkId} />
      <div className="field">
        <label htmlFor="report">{say("Wat klopt er niet?", "What is wrong?")}</label>
        <textarea id="report" name="what" rows={3} maxLength={1000} required />
        <p className="hint">{say("Wij lezen alleen wat u hier typt, niet uw brief of het antwoord.", "We only read what you type here, not your letter or the answer.")}</p>
        {email && <p className="hint">{say("Wij zien ook uw e-mailadres, zodat wij u kunnen antwoorden.", "We also see your email address, so we can reply to you.")}</p>}
      </div>
      <button className="lbtn quiet wide" type="submit" disabled={pending}>
        {pending ? say("Even geduld…", "One moment…") : say("Versturen", "Send")}
      </button>
    </form>,
  );
}
