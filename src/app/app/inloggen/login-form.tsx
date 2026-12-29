"use client";

import { useLang, useSay } from "@/components/address-context";
import { legalPages } from "@/lib/lang";
import Link from "next/link";
import { useActionState } from "react";
import { loginAction, type LoginState } from "../actions";

export function LoginForm() {
  const say = useSay();
  const legal = legalPages(useLang());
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
          <label htmlFor="email">{say("Uw e-mailadres", "Your email address")}</label>
          <input id="email" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={state.email} />
        </div>
        <label className="toggle">
          <input type="checkbox" name="agree" value="1" required />
          <span>
            {say("Ik ben 18 jaar of ouder, ga akkoord met de", "I am 18 or older, I agree to the")}{" "}
            <Link href={legal.terms}>{say("voorwaarden", "terms")}</Link> {say("en heb de", "and I have read the")}{" "}
            <Link href={legal.privacy}>{say("privacyverklaring", "privacy statement")}</Link>
            {say(" gelezen.", ".")}
          </span>
        </label>
        <button className="lbtn wide" type="submit" disabled={pending}>
          {pending ? say("Even geduld…", "One moment…") : say("Stuur mij een code", "Send me a code")}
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
          {say("Testmodus (er wordt nog geen echte mail verstuurd). Uw code is:", "Test mode (no real email is sent yet). Your code is:")} <strong>{state.devCode}</strong>
        </p>
      )}
      <p>
        {say("Kijk in uw mail:", "Check your email:")} <strong>{state.email}</strong>. {say("Niets gekregen? Kijk bij ongewenste mail.", "Nothing there? Look in your spam folder.")}
      </p>
      <div className="field">
        <label htmlFor="code">{say("De 6 cijfers uit de mail", "The 6 digits from the email")}</label>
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
        {pending ? say("Even geduld…", "One moment…") : say("Inloggen", "Sign in")}
      </button>
      <div className="row-actions">
        <button className="linkbtn" type="submit" name="intent" value="resend" formNoValidate disabled={pending}>
          {say("Stuur een nieuwe code", "Send a new code")}
        </button>
        <button className="linkbtn" type="submit" name="intent" value="restart" formNoValidate disabled={pending}>
          {say("Ander e-mailadres", "Other email address")}
        </button>
      </div>
    </form>
  );
}
