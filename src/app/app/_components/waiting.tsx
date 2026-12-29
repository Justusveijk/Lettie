"use client";

import type { Say } from "@/lib/lang";
import { addressed } from "@/components/addressed";
import { useAddressForm, useSay } from "@/components/address-context";
import { useEffect, useState } from "react";
import { IconCheck } from "./icons";

/**
 * The screen while Lettie works on a question (usually 10 to 30 seconds, a web shop up to a
 * minute). Calm and clear for someone of 75: it covers the whole screen, says what is happening
 * in words, and moves on its own every few seconds, also with "reduce motion" on (no spinner
 * needed to see that something is happening). It says plainly that they may put the phone down.
 */

type Step = { at: number; text: [nl: string, en: string] };

const STEPS: Step[] = [
  { at: 0, text: ["Uw vraag is aangekomen", "Your question has arrived"] },
  { at: 2, text: ["Lettie leest alles goed door", "Lettie is reading everything carefully"] },
  { at: 10, text: ["Lettie zoekt uit wat u moet doen", "Lettie is working out what you should do"] },
  { at: 20, text: ["Lettie schrijft het antwoord voor u op", "Lettie is writing the answer for you"] },
];

function note(seconds: number, sending: boolean, say: Say): string {
  if (sending) return say("Uw foto's en vraag worden verstuurd.", "Your photos and question are being sent.");
  if (seconds < 30) return say("Dit duurt meestal 10 tot 30 seconden.", "This usually takes 10 to 30 seconds.");
  if (seconds < 60) return say("Nog even geduld. Bij een webwinkel of aanbieding zoekt Lettie ook op internet, dat duurt wat langer.", "Just a little longer. For a web shop or an offer, Lettie also searches the internet, which takes more time.");
  return say("Dit duurt langer dan normaal. U mag de telefoon wegleggen: het antwoord staat straks ook onder Geschiedenis.", "This is taking longer than usual. You can put your phone down: the answer will also be under Earlier.");
}

/** Fills quickly at first, then slower, and never reaches the end before the answer is there. */
function progress(seconds: number): number {
  return Math.round(100 * (1 - Math.exp(-seconds / 22)) * 0.95);
}

/** `startedAt`: when the question was sent (kept across a reload); without it, from when this screen opened. */
export function Waiting({ startedAt: given, sending }: { startedAt?: number; sending: boolean }) {
  const form = useAddressForm();
  const say = useSay();
  const [opened] = useState(() => Date.now());
  const startedAt = given ?? opened;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const reached = sending ? 0 : STEPS.filter((s) => seconds >= s.at).length;
  const pct = sending ? 4 : Math.max(8, progress(seconds));

  return addressed(
    form,
    <div className="waiting" role="dialog" aria-modal="true" aria-labelledby="waiting-title">
      <div className="waiting-in">
        <h2 id="waiting-title">{say("Lettie is bezig", "Lettie is on it")}</h2>
        <p className="waiting-lede">{say("U hoeft niets te doen. Het antwoord verschijnt vanzelf op dit scherm.", "You don’t need to do anything. The answer will appear on this screen.")}</p>

        <div className="waiting-bar" aria-hidden="true">
          <span style={{ width: `${pct}%` }} />
        </div>

        <ol className="waiting-steps">
          {(sending ? [{ at: 0, text: ["Versturen", "Sending"] as Step["text"] }] : STEPS).map((s, i) => {
            const state = sending ? "now" : i < reached - 1 ? "done" : i === reached - 1 ? "now" : "todo";
            return (
              <li key={s.at} className={state} aria-current={state === "now" ? "step" : undefined}>
                <span className="mark">{state === "done" ? <IconCheck /> : null}</span>
                <span>{say(...s.text)}</span>
              </li>
            );
          })}
        </ol>

        <p className="waiting-note" role="status" aria-live="polite">
          {note(seconds, sending, say)}
        </p>
      </div>
    </div>,
  );
}
