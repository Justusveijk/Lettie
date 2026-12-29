"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { joinWaitlistAction, type WaitlistState } from "@/app/wachtlijst/actions";
import { legalPages } from "@/lib/lang";
import s from "./waitlist.module.css";

const TEXT = {
  nl: {
    email: "Uw e-mailadres",
    name: "Uw voornaam",
    optional: "(hoeft niet)",
    button: "Zet mij op de wachtlijst",
    busy: "Even geduld…",
    note: "Gratis. U krijgt een bevestiging per mail, en nog één mail als Lettie er is. Daarna wissen we uw gegevens.",
    privacy: "Privacy",
    done: "U staat op de lijst.",
    doneText: "We hebben u een bevestiging gemaild. Niets gezien? Kijk even bij de ongewenste mail.",
    savedText: "U krijgt een mail zodra Lettie er is. U hoeft verder niets te doen.",
    invalid: "Dit e-mailadres klopt niet. Kijkt u het nog even na?",
    rate: "Er zijn net te veel aanmeldingen vanaf uw netwerk. Probeer het over een uur opnieuw.",
    failed: "Het is niet gelukt. Probeer het zo nog eens.",
  },
  en: {
    email: "Your email address",
    name: "Your first name",
    optional: "(optional)",
    button: "Put me on the waiting list",
    busy: "One moment…",
    note: "Free. You get a confirmation by email, and one more email when Lettie is here. After that we delete your details. The app is in English and Dutch.",
    privacy: "Privacy",
    done: "You're on the list.",
    doneText: "We've sent you a confirmation by email. Can't see it? Check your spam folder.",
    savedText: "You'll get an email as soon as Lettie is here. There's nothing else to do.",
    invalid: "This email address doesn't look right. Could you check it?",
    rate: "Too many sign-ups from your network just now. Please try again in an hour.",
    failed: "That didn't work. Please try again in a moment.",
  },
} as const;

export function WaitlistForm({ lang }: { lang: "nl" | "en" }) {
  const t = TEXT[lang];
  const [state, action, pending] = useActionState<WaitlistState, FormData>(joinWaitlistAction, {});
  const done = useRef<HTMLHeadingElement>(null);
  const { result } = state;
  const onList = result === "ok" || result === "saved";

  // The form is gone by then: take keyboard and screen reader users to the news.
  useEffect(() => {
    if (onList) done.current?.focus();
  }, [onList]);

  if (onList) {
    return (
      <div className={`${s.box} ${s.done}`}>
        <h2 ref={done} tabIndex={-1}>
          {t.done}
        </h2>
        <p>{result === "ok" ? t.doneText : t.savedText}</p>
      </div>
    );
  }

  return (
    <form action={action} className={s.box}>
      {result && (
        <p id="waitlist-error" className={s.error} role="alert">
          {t[result]}
        </p>
      )}
      <input type="hidden" name="lang" value={lang} />
      <div className={s.trap} aria-hidden="true">
        <input name="extra" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <label htmlFor="email">{t.email}</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        required
        maxLength={200}
        defaultValue={state.email}
        aria-invalid={result === "invalid" || undefined}
        aria-describedby={result ? "waitlist-error" : undefined}
      />
      <label htmlFor="name">
        {t.name} <span className={s.optional}>{t.optional}</span>
      </label>
      <input id="name" name="name" type="text" autoComplete="given-name" maxLength={60} defaultValue={state.name} />
      <button className="btn" type="submit" disabled={pending}>
        {pending ? t.busy : t.button}
      </button>
      <p className={s.note}>
        {t.note} <Link href={legalPages(lang).privacy}>{t.privacy}</Link>
      </p>
    </form>
  );
}
