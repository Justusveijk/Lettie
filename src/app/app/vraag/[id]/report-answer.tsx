"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm } from "@/components/address-context";
import { useActionState, useState } from "react";
import { reportAnswerAction, type ReportState } from "../../actions";

/** A wrong or hurtful answer can be reported here. Google asks this of every app that writes with AI. */
export function ReportAnswer({ checkId, email }: { checkId: string; email: string | null }) {
  const form = useAddressForm();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ReportState, FormData>(reportAnswerAction, {});
  if (state.sent) {
    return (
      <p className="ok" role="status">
        Bedankt, wij kijken ernaar.
      </p>
    );
  }
  if (!open) {
    return (
      <p>
        <button type="button" className="linkbtn" onClick={() => setOpen(true)}>
          Klopt dit antwoord niet? Meld het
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
        <label htmlFor="report">Wat klopt er niet?</label>
        <textarea id="report" name="what" rows={3} maxLength={1000} required />
        <p className="hint">Wij lezen alleen wat u hier typt, niet uw brief of het antwoord.</p>
        {email && <p className="hint">Wij zien ook uw e-mailadres, zodat wij u kunnen antwoorden.</p>}
      </div>
      <button className="lbtn quiet wide" type="submit" disabled={pending}>
        {pending ? "Even geduld…" : "Versturen"}
      </button>
    </form>,
  );
}
