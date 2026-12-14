"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconSend } from "../../_components/icons";

const SUGGESTIONS: Record<string, string[]> = {
  letter: ["Wat als ik niet op tijd kan betalen?", "Kunt u het nog eenvoudiger uitleggen?", "Wie kan ik hierover bellen?"],
  reply_writing: ["Kan het korter?", "Kan het vriendelijker?", "Kan het strenger?"],
  default: ["Kunt u het nog eenvoudiger uitleggen?", "Wat moet ik nu doen?"],
};

export function FollowUp({ checkId, first, kind = "letter" }: { checkId: string; first: boolean; kind?: string }) {
  const suggestions = SUGGESTIONS[kind] ?? SUGGESTIONS.default;
  const router = useRouter();
  const [q, setQ] = useState("");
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
      const json = (await res.json().catch(() => ({}))) as { status?: string };
      if (json.status !== "ok") throw new Error();
      setQ("");
      router.refresh();
    } catch {
      setError("Dat lukte niet. Probeert u het nog eens?");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="lcard" style={{ marginTop: "1rem" }}>
      <label htmlFor="door">{first ? "Nog een vraag hierover?" : "Nog iets vragen?"}</label>
      {first && (
        <div className="row-actions" style={{ marginTop: 0 }}>
          {suggestions.map((s) => (
            <button key={s} type="button" className="lbtn quiet small" onClick={() => ask(s)} disabled={busy}>
              {s}
            </button>
          ))}
        </div>
      )}
      <textarea id="door" value={q} onChange={(e) => setQ(e.target.value)} disabled={busy} maxLength={1500} placeholder="Typ uw vraag" />
      {error && (
        <p className="error" role="alert" style={{ marginTop: "0.75rem" }}>
          {error}
        </p>
      )}
      <button type="button" className="lbtn wide" style={{ marginTop: "0.75rem" }} onClick={() => ask(q)} disabled={busy || !q.trim()}>
        <IconSend />
        {busy ? "Lettie denkt na…" : "Vraag het Lettie"}
      </button>
    </div>
  );
}
