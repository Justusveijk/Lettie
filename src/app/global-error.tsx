"use client";

import { sayIn } from "@/lib/lang";
import { useSyncExternalStore } from "react";

/** Last resort when even the page frame fails. Plain, readable, with one way back. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  const english = useSyncExternalStore(
    () => () => {},
    () => {
      const picked = document.cookie.match(/(?:^|; )lettie_lang=(nl|en)/)?.[1];
      return picked ? picked === "en" : !/^nl/i.test(navigator.language);
    },
    () => false,
  );
  const say = sayIn(english ? "en" : "nl");
  return (
    <html lang={say("nl", "en")}>
      <body style={{ fontFamily: "system-ui, sans-serif", fontSize: "1.25rem", lineHeight: 1.5, background: "#f8f7f2", color: "#16214f", margin: 0 }}>
        <title>Lettie</title>
        <main style={{ maxWidth: "34rem", margin: "3rem auto", padding: "1.5rem", background: "#fff", borderRadius: 18 }}>
          <h1 style={{ marginTop: 0 }}>{say("Er ging iets mis", "Something went wrong")}</h1>
          <p>{say("Dat ligt niet aan u. Uw vragen en antwoorden zijn niet weg. Probeert u het nog eens?", "It’s not your fault. Your questions and answers are not lost. Please try again.")}</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ font: "inherit", fontWeight: 700, padding: "0.9rem 1.4rem", minHeight: 56, borderRadius: 12, border: 0, background: "#16214f", color: "#fff", width: "100%" }}
          >
            {say("Opnieuw proberen", "Try again")}
          </button>
          <p style={{ marginTop: "1rem" }}>
            <a href="/app" style={{ color: "#16214f" }}>
              {say("Naar het beginscherm", "Go to the home screen")}
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
