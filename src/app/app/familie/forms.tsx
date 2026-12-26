"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm } from "@/components/address-context";
import { useActionState, type ReactNode } from "react";
import { inviteAction, memberLinkAction, type InviteState, type MemberLinkState } from "../actions";
import { ShareLink } from "./share-link";

/** `upsell` replaces the form once the free invitation is used, but never the link that was just made. */
export function InviteForm({ baseUrl, full, upsell }: { baseUrl: string; full: boolean; upsell?: ReactNode }) {
  const form = useAddressForm();
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteAction, {});

  if (state.secret) {
    return addressed(
      form,
      <div className="lcard">
        <h2 style={{ marginTop: 0 }}>De link voor {state.name}</h2>
        <p>
          Stuur deze link naar {state.name}. Op de telefoon tikt {state.name} erop en kan meteen beginnen. Een e-mailadres of
          wachtwoord is niet nodig.
        </p>
        <ShareLink url={`${baseUrl}/app/welkom?t=${state.secret}`} message={`Hoi ${state.name}, ik heb Lettie voor je geregeld. Tik hierop:`} />
      </div>
    );
  }

  if (upsell) return upsell;
  if (full) return addressed(form, <p className="empty">Uw gezin is vol. Er kunnen niet meer mensen bij.</p>);

  return addressed(
    form,
    <form action={action} className="lcard">
      <h2 style={{ marginTop: 0 }}>Iemand uitnodigen</h2>
      <p>Bijvoorbeeld uw vader of moeder. U krijgt een link die u kunt doorsturen of laten scannen.</p>
      {state.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
      <div className="field">
        <label htmlFor="name">Naam</label>
        <input id="name" name="name" type="text" required maxLength={40} placeholder="Bijvoorbeeld: Mam of Joke" />
      </div>
      <button className="lbtn wide" type="submit" disabled={pending}>
        {pending ? "Even geduld…" : "Maak een uitnodiging"}
      </button>
    </form>,
  );
}

export function MemberLinkButton({ memberId, name, baseUrl }: { memberId: string; name: string; baseUrl: string }) {
  const form = useAddressForm();
  const [state, action, pending] = useActionState<MemberLinkState, FormData>(memberLinkAction, {});
  if (state.secret) {
    return (
      <div style={{ marginTop: "0.75rem" }}>
        <p>Nieuwe inloglink voor {name}:</p>
        <ShareLink url={`${baseUrl}/app/link?t=${state.secret}`} message={`Hoi ${name}, hiermee kom je weer in Lettie:`} days={3} />
      </div>
    );
  }
  return addressed(
    form,
    <form action={action}>
      <input type="hidden" name="memberId" value={memberId} />
      {state.error && <p className="error">{state.error}</p>}
      <button className="linkbtn" type="submit" disabled={pending}>
        Nieuwe inloglink maken (nieuwe telefoon?)
      </button>
    </form>,
  );
}
