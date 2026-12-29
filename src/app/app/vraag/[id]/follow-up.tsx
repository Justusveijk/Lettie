"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm, useSay } from "@/components/address-context";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Waiting } from "../../_components/waiting";

const SUGGESTIONS: Record<string, [nl: string, en: string][]> = {
  letter: [["Schrijf een antwoord voor mij", "Write a reply for me"], ["Wat als ik niet op tijd kan betalen?", "What if I can’t pay on time?"], ["Kunt u het nog eenvoudiger uitleggen?", "Can you explain it even more simply?"], ["Wie kan ik hierover bellen?", "Who can I call about this?"]],
  reply_writing: [["Kan het korter?", "Can it be shorter?"], ["Kan het vriendelijker?", "Can it be friendlier?"], ["Kan het strenger?", "Can it be firmer?"]],
  bill_check: [["Schrijf een opzegbrief voor mij", "Write a cancellation letter for me"], ["Wat kan ik het beste opzeggen?", "What should I cancel?"]],
  default: [["Kunt u het nog eenvoudiger uitleggen?", "Can you explain it even more simply?"], ["Wat moet ik nu doen?", "What should I do now?"]],
};

export function FollowUp({ checkId, first, kind = "letter" }: { checkId: string; first: boolean; kind?: string }) {
  const form = useAddressForm();
  const say = useSay();
  const suggestions = (SUGGESTIONS[kind] ?? SUGGESTIONS.default).map((s) => say(...s));
  const router = useRouter();
  const [q, setQ] = useState("");
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(question: string) {
    if (!question.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/app/followup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkId, question }),
      });
      const json = (await res.json().catch(() => ({}))) as { status?: string; reason?: string };
      if (json.status === "busy") {
        setError(
          json.reason === "service_busy"
            ? say("Het is nu erg druk bij Lettie. Probeert u het over een paar uur opnieuw?", "Lettie is very busy right now. Please try again in a few hours.")
            : say("U heeft vandaag al heel veel gevraagd. Probeert u het later nog eens?", "You’ve asked a lot today. Please try again later."),
        );
        return;
      }
      if (json.status !== "ok") {
        setError(say("Dat lukte niet. Probeert u het nog eens?", "That didn’t work. Please try again."));
        return;
      }
      setQ("");
      router.refresh();
    } catch {
      // The connection dropped (phone locked, bad signal). Lettie may have answered anyway:
      // reload the conversation, and only ask to try again if it isn't there.
      router.refresh();
      setError(say("De verbinding viel even weg. Staat het antwoord hierboven er niet bij? Probeert u het dan nog eens.", "The connection dropped for a moment. Isn’t the answer above? Then please try again."));
    } finally {
      setBusy(false);
    }
  }

  return addressed(
    form,
    <div className="lcard" style={{ marginTop: "1rem" }}>
      {busy && <Waiting sending={false} />}
      <h2 style={{ marginTop: 0 }}>{first ? say("Nog een vraag hierover?", "Another question about this?") : say("Nog iets vragen?", "Ask something else?")}</h2>
      {first && (
        <div className="row-actions" style={{ marginTop: 0 }}>
          {suggestions.map((s) => (
            <button key={s} type="button" className="lbtn quiet small" onClick={() => ask(s)} disabled={busy}>
              {s}
            </button>
          ))}
        </div>
      )}
      {typing && (
        <textarea
          id="door"
          aria-label={say("Uw vraag", "Your question")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          disabled={busy}
          maxLength={1500}
          placeholder={say("Typ uw vraag", "Type your question")}
          autoFocus
        />
      )}
      {error && (
        <p className="error" role="alert" style={{ marginTop: "0.75rem" }}>
          {error}
        </p>
      )}
      {typing ? (
        <button type="button" className="lbtn wide" style={{ marginTop: "0.75rem" }} onClick={() => ask(q)} disabled={busy || !q.trim()}>
          {busy ? say("Lettie denkt na…", "Lettie is thinking…") : say("Vraag het Lettie", "Ask Lettie")}
        </button>
      ) : (
        <button type="button" className="lbtn quiet wide" onClick={() => setTyping(true)} disabled={busy}>
          {say("Zelf een vraag typen", "Type your own question")}
        </button>
      )}
    </div>,
  );
}
