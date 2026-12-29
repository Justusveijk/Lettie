"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm, useSay } from "@/components/address-context";
import { useActionState, type ReactNode } from "react";
import { inviteAction, memberLinkAction, type InviteState, type MemberLinkState } from "../actions";
import { ShareLink } from "./share-link";

/** `upsell` replaces the form once the free invitation is used, but never the link that was just made. */
export function InviteForm({ baseUrl, full, upsell }: { baseUrl: string; full: boolean; upsell?: ReactNode }) {
  const form = useAddressForm();
  const say = useSay();
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteAction, {});

  if (state.secret) {
    return addressed(
      form,
      <div className="lcard">
        <h2 style={{ marginTop: 0 }}>{say("De link voor", "The link for")} {state.name}</h2>
        <p>
          {say(`Stuur deze link. ${state.name} tikt erop en kan beginnen.`, `Send this link. ${state.name} taps it and can start.`)}
        </p>
        <ShareLink url={`${baseUrl}/app/welkom?t=${state.secret}`} message={say(`Hoi ${state.name}, ik heb Lettie voor je geregeld. Tik hierop:`, `Hi ${state.name}, I’ve set up Lettie for you. Tap here:`)} />
      </div>
    );
  }

  if (upsell) return upsell;
  if (full) return addressed(form, <p className="empty">{say("Uw gezin is vol. Er kunnen niet meer mensen bij.", "Your family is full. No more people can join.")}</p>);

  return addressed(
    form,
    <form action={action} className="lcard">
      {state.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
      <div className="field">
        <label htmlFor="name">{say("Wie wilt u uitnodigen?", "Who do you want to invite?")}</label>
        <input id="name" name="name" type="text" required maxLength={40} placeholder={say("Mam", "Mum")} />
      </div>
      <button className="lbtn wide" type="submit" disabled={pending}>
        {pending ? say("Even geduld…", "One moment…") : say("Maak een uitnodiging", "Make an invitation")}
      </button>
    </form>,
  );
}

export function MemberLinkButton({ memberId, name, baseUrl }: { memberId: string; name: string; baseUrl: string }) {
  const form = useAddressForm();
  const say = useSay();
  const [state, action, pending] = useActionState<MemberLinkState, FormData>(memberLinkAction, {});
  if (state.secret) {
    return (
      <div style={{ marginTop: "0.75rem" }}>
        <p>{say("Nieuwe inloglink voor", "New sign-in link for")} {name}:</p>
        <ShareLink url={`${baseUrl}/app/link?t=${state.secret}`} message={say(`Hoi ${name}, hiermee kom je weer in Lettie:`, `Hi ${name}, this gets you back into Lettie:`)} days={3} />
      </div>
    );
  }
  return addressed(
    form,
    <form action={action}>
      <input type="hidden" name="memberId" value={memberId} />
      {state.error && <p className="error">{state.error}</p>}
      <button className="linkbtn" type="submit" disabled={pending}>
        {say("Nieuwe inloglink maken (nieuwe telefoon?)", "Make a new sign-in link (new phone?)")}
      </button>
    </form>,
  );
}
