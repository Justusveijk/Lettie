"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm } from "@/components/address-context";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Waiting } from "../../_components/waiting";

const SUGGESTIONS: Record<string, string[]> = {
  letter: ["Schrijf een antwoord voor mij", "Wat als ik niet op tijd kan betalen?", "Kunt u het nog eenvoudiger uitleggen?", "Wie kan ik hierover bellen?"],
  reply_writing: ["Kan het korter?", "Kan het vriendelijker?", "Kan het strenger?"],
  bill_check: ["Schrijf een opzegbrief voor mij", "Wat kan ik het beste opzeggen?"],
  default: ["Kunt u het nog eenvoudiger uitleggen?", "Wat moet ik nu doen?"],
};

export function FollowUp({ checkId, first, kind = "letter" }: { checkId: string; first: boolean; kind?: string }) {
  const form = useAddressForm();
  const suggestions = SUGGESTIONS[kind] ?? SUGGESTIONS.default;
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
            ? "Het is nu erg druk bij Lettie. Probeert u het over een paar uur opnieuw?"
            : "U heeft vandaag al heel veel gevraagd. Probeert u het later nog eens?",
        );
        return;
      }
      if (json.status !== "ok") {
        setError("Dat lukte niet. Probeert u het nog eens?");
        return;
      }
      setQ("");
      router.refresh();
    } catch {
      // The connection dropped (phone locked, bad signal). Lettie may have answered anyway:
      // reload the conversation, and only ask to try again if it isn't there.
      router.refresh();
      setError("De verbinding viel even weg. Staat het antwoord hierboven er niet bij? Probeert u het dan nog eens.");
    } finally {
      setBusy(false);
    }
  }

  return addressed(
    form,
    <div className="lcard" style={{ marginTop: "1rem" }}>
      {busy && <Waiting sending={false} />}
      <h2 style={{ marginTop: 0 }}>{first ? "Nog een vraag hierover?" : "Nog iets vragen?"}</h2>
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
          aria-label="Uw vraag"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          disabled={busy}
          maxLength={1500}
          placeholder="Typ uw vraag"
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
          {busy ? "Lettie denkt na…" : "Vraag het Lettie"}
        </button>
      ) : (
        <button type="button" className="lbtn quiet wide" onClick={() => setTyping(true)} disabled={busy}>
          Zelf een vraag typen
        </button>
      )}
    </div>,
  );
}
