"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./simulator.module.css";

type Out =
  | { type: "text"; body: string }
  | { type: "buttons"; body: string; buttons: { id: string; title: string }[] }
  | { type: "template"; name: string; params: string[] };

type Bubble = { from: "me" | "lettie"; out?: Out; text?: string; image?: string; note?: string };

function linkify(text: string) {
  return text.split(/(https?:\/\/\S+)/g).map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a key={i} href={part} target="_blank" rel="noreferrer">
        {part}
      </a>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

export default function Simulator({ realAi, realVoice, freeChecks }: { realAi: boolean; realVoice: boolean; freeChecks: number }) {
  const [phone, setPhone] = useState("31612345678");
  const [text, setText] = useState("");
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [busy, setBusy] = useState(false);
  const [simDate, setSimDate] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), [bubbles]);

  // Messages that arrive later (e.g. after paying in another tab).
  useEffect(() => {
    const id = setInterval(async () => {
      const res = await fetch("/api/simulator", { method: "POST", body: JSON.stringify({ action: "poll" }) });
      const { outbound } = (await res.json()) as { outbound: Out[] };
      if (outbound.length) setBubbles((b) => [...b, ...outbound.map((o) => ({ from: "lettie" as const, out: o }))]);
    }, 3000);
    return () => clearInterval(id);
  }, []);

  async function call(payload: Record<string, unknown>, mine?: Bubble) {
    if (mine) setBubbles((b) => [...b, mine]);
    setBusy(true);
    try {
      const res = await fetch("/api/simulator", { method: "POST", body: JSON.stringify({ from: phone, ...payload }) });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as { outbound?: Out[]; simulatedDate?: string; sent?: number };
      if (data.simulatedDate) setSimDate(data.simulatedDate.slice(0, 10));
      const replies = (data.outbound ?? []).map((o) => ({ from: "lettie" as const, out: o }));
      setBubbles((b) => [...b, ...replies]);
      if (payload.action === "advance" && !replies.length) {
        setBubbles((b) => [...b, { from: "lettie", note: `(${payload.days} dag(en) verder, geen herinneringen)` }]);
      }
    } catch (err) {
      setBubbles((b) => [...b, { from: "lettie", note: `Fout: ${String(err)}` }]);
    } finally {
      setBusy(false);
    }
  }

  function send() {
    if (!text.trim()) return;
    call({ action: "message", text }, { from: "me", text });
    setText("");
  }

  function sendFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      call(
        { action: "message", file: { dataUrl, name: file.name }, text },
        { from: "me", image: file.type.startsWith("image/") ? dataUrl : undefined, text: file.type === "application/pdf" ? `📄 ${file.name}` : text || undefined },
      );
      setText("");
    };
    reader.readAsDataURL(file);
  }

  return (
    <main className={styles.layout}>
      <aside className={styles.side}>
        <h1>Lettie simulator</h1>
        <p>Werkt zoals WhatsApp, maar lokaal. Niets wordt echt verstuurd.</p>
        <ul>
          <li>AI: {realAi ? "echte Claude" : "testantwoorden (geen ANTHROPIC_API_KEY)"}</li>
          <li>Spraak: {realVoice ? "echte transcriptie" : "nep-transcriptie"}</li>
          <li>Gratis vragen: {freeChecks}</li>
          <li>Betalen: nep-checkout</li>
        </ul>
        <label htmlFor="phone">Telefoonnummer van de ‘gebruiker’</label>
        <input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <p className={styles.hint}>Begin met 31 of 32. Een 1-nummer laat de VS-regel zien.</p>
        <div className={styles.tools}>
          <button disabled={busy} onClick={() => call({ action: "advance", days: 1 })}>
            +1 dag
          </button>
          <button disabled={busy} onClick={() => call({ action: "advance", days: 7 })}>
            +7 dagen
          </button>
          <button
            onClick={async () => {
              await fetch("/api/simulator", { method: "POST", body: JSON.stringify({ action: "reset" }) });
              setBubbles([]);
              setSimDate(null);
            }}
          >
            Alles wissen
          </button>
        </div>
        {simDate && <p className={styles.hint}>Gesimuleerde datum: {simDate}</p>}
        <p className={styles.hint}>
          Probeer: een foto van een brief, “Hoi mam, dit is mijn nieuwe nummer…”, HULP, WIS ALLES, STOP, ENGLISH, OPZEGGEN.
        </p>
      </aside>

      <section className={styles.phone} aria-label="Chat">
        <div className={styles.bar}>Lettie</div>
        <div className={styles.chat} aria-live="polite">
          {bubbles.map((b, i) => (
            <div key={i} className={b.from === "me" ? styles.me : styles.them}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local data URL preview */}
              {b.image && <img src={b.image} alt="Verstuurde foto" className={styles.img} />}
              {b.text && <div>{b.text}</div>}
              {b.note && <div className={styles.note}>{b.note}</div>}
              {b.out?.type === "template" && (
                <div>
                  <div className={styles.note}>Template {b.out.name}</div>
                  {b.out.params.join(" · ")}
                </div>
              )}
              {b.out && b.out.type !== "template" && <div className={styles.body}>{linkify(b.out.body)}</div>}
              {b.out?.type === "buttons" && (
                <div className={styles.btns}>
                  {b.out.buttons.map((btn) => (
                    <button
                      key={btn.id}
                      disabled={busy}
                      onClick={() => call({ action: "message", buttonId: btn.id, buttonTitle: btn.title }, { from: "me", text: btn.title })}
                    >
                      {btn.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          {busy && <div className={styles.them}>…</div>}
          <div ref={endRef} />
        </div>
        <div className={styles.compose}>
          <button aria-label="Foto of PDF sturen" onClick={() => fileRef.current?.click()} disabled={busy}>
            📎
          </button>
          <button aria-label="Spraakbericht sturen" onClick={() => call({ action: "message", voice: true }, { from: "me", text: "🎤 spraakbericht" })} disabled={busy}>
            🎤
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,application/pdf"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) sendFile(f);
              e.target.value = "";
            }}
          />
          <input
            aria-label="Bericht"
            value={text}
            placeholder="Typ een bericht"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
          />
          <button onClick={send} disabled={busy}>
            Stuur
          </button>
        </div>
      </section>
    </main>
  );
}
