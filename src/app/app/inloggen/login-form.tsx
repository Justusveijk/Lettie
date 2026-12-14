"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction, type LoginState } from "../actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, { step: "email" });

  if (state.step === "email") {
    return (
      <form action={action} className="lcard">
        {state.error && (
          <p className="error" role="alert">
            {state.error}
          </p>
        )}
        <div className="field">
          <label htmlFor="email">Uw e-mailadres</label>
          <input id="email" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={state.email} />
          <p className="hint">U krijgt een code van 6 cijfers per mail. Een wachtwoord is niet nodig.</p>
        </div>
        <label className="toggle">
          <input type="checkbox" name="agree" value="1" required />
          <span>
            Ik ben 18 jaar of ouder, ga akkoord met de <Link href="/voorwaarden">voorwaarden</Link> en heb de{" "}
            <Link href="/privacy">privacyverklaring</Link> gelezen.
          </span>
        </label>
        <button className="lbtn wide" type="submit" disabled={pending}>
          {pending ? "Even geduld…" : "Stuur mij een code"}
        </button>
      </form>
    );
  }

  return (
    <form action={action} className="lcard">
      {state.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
      {state.devCode && (
        <p className="notice">
          Testmodus (er wordt nog geen echte mail verstuurd). Uw code is: <strong>{state.devCode}</strong>
        </p>
      )}
      <p>
        We hebben een code gestuurd naar <strong>{state.email}</strong>. Kijk ook even bij de ongewenste mail.
      </p>
      <div className="field">
        <label htmlFor="code">De code uit de mail</label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]*"
          maxLength={7}
          className="code-input"
          required
          autoFocus
        />
      </div>
      <button className="lbtn wide" type="submit" name="intent" value="verify" disabled={pending}>
        {pending ? "Even geduld…" : "Inloggen"}
      </button>
      <div className="row-actions">
        <button className="linkbtn" type="submit" name="intent" value="resend" formNoValidate disabled={pending}>
          Stuur een nieuwe code
        </button>
        <button className="linkbtn" type="submit" name="intent" value="restart" formNoValidate disabled={pending}>
          Ander e-mailadres
        </button>
      </div>
    </form>
  );
}
