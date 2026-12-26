"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LettieMark } from "@/components/logo";
import styles from "./simulator.module.css";

type Out =
  | { type: "text"; body: string }
  | { type: "image"; link: string; caption?: string }
  | { type: "buttons"; body: string; buttons: { id: string; title: string }[]; headerImage?: string }
  | { type: "template"; name: string; params: string[] };

// Lettie's line icons (24px grid, 2px round stroke), same style as the web app.
function Icon({ d, label }: { d: string; label?: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden={label ? undefined : true} role={label ? "img" : undefined} aria-label={label}>
      <path d={d} />
    </svg>
  );
}
const ICON = {
  clip: "M21 11.5l-8.6 8.6a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9",
  mic: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  close: "M6 6l12 12M18 6L6 18",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  file: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6",
};

type Bubble = { from: "me" | "lettie" | "system"; out?: Out; text?: string; image?: string; audio?: string; note?: string };
type Attachment = { dataUrl: string; name: string; isPdf: boolean };

// Minimal typing for the browser's speech recognition (Chrome/Edge/Safari prefix it).
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  start(): void;
  stop(): void;
};

/** Links become clickable and *text* turns bold, as in WhatsApp. */
function linkify(text: string) {
  return text.split(/(https?:\/\/\S+|\*[^*\n]+\*)/g).map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a key={i} href={part} target="_blank" rel="noreferrer">
        {part}
      </a>
    ) : /^\*[^*\n]+\*$/.test(part) ? (
      <strong key={i}>{part.slice(1, -1)}</strong>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

/** Phone photos are often 5–10 MB; WhatsApp compresses too, so shrink to keep under the upload limit. */
async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

export default function Simulator({ realAi, realVoice, freeChecks }: { realAi: boolean; realVoice: boolean; freeChecks: number }) {
  const [phone, setPhone] = useState("31612345678");
  const [text, setText] = useState("");
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [busy, setBusy] = useState(false);
  const [simDate, setSimDate] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [recording, setRecording] = useState<{ seconds: number; heard: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<{ rec: MediaRecorder; chunks: Blob[]; speech: Recognition | null; heard: string; timer: number; cancelled: boolean } | null>(null);
  const opened = useRef(false);

  useEffect(() => {
    // Scroll the chat itself, not the page: on a phone the settings sit below it.
    // Braces: newer browsers return a Promise from scrollTo, and React would call it as a clean-up.
    const chat = chatRef.current;
    const last = chat?.lastElementChild;
    if (!chat || !last) return;
    // A long answer starts at its first line, with the card in view; the browser clamps the rest to the bottom.
    const top = last.getBoundingClientRect().top - chat.getBoundingClientRect().top + chat.scrollTop - 12;
    chat.scrollTo({ top, behavior: "smooth" });
  }, [bubbles, recording, busy]);

  // Messages that arrive later (e.g. after paying in another tab).
  useEffect(() => {
    const id = setInterval(async () => {
      const res = await fetch("/api/simulator", { method: "POST", body: JSON.stringify({ action: "poll" }) });
      const { outbound } = (await res.json()) as { outbound: Out[] };
      if (outbound.length) setBubbles((b) => [...b, ...outbound.map((o) => ({ from: "lettie" as const, out: o }))]);
    }, 3000);
    return () => clearInterval(id);
  }, []);

  const call = useCallback(
    async (payload: Record<string, unknown>, mine?: Bubble) => {
      if (mine) setBubbles((b) => [...b, mine]);
      setBusy(true);
      try {
        const res = await fetch("/api/simulator", { method: "POST", body: JSON.stringify({ from: phone, ...payload }) });
        if (!res.ok) throw new Error(res.status === 413 ? "bestand te groot" : await res.text());
        const data = (await res.json()) as { outbound?: Out[]; simulatedDate?: string; sent?: number };
        if (data.simulatedDate) setSimDate(data.simulatedDate.slice(0, 10));
        const replies = (data.outbound ?? []).map((o) => ({ from: "lettie" as const, out: o }));
        setBubbles((b) => [...b, ...replies]);
        if (payload.action === "advance" && !replies.length) {
          setBubbles((b) => [...b, { from: "system", note: `${payload.days} dag(en) verder, geen herinneringen` }]);
        }
      } catch (err) {
        setBubbles((b) => [...b, { from: "system", note: `Fout: ${String(err)}` }]);
      } finally {
        setBusy(false);
      }
    },
    [phone],
  );

  // Opening the chat: on real WhatsApp, Meta tells Lettie someone opened the chat for the
  // first time (request_welcome), and Lettie speaks first. The simulator does the same.
  const openChat = useCallback(() => {
    setBubbles([{ from: "system", note: "Chat geopend. Zo ziet iemand Lettie de eerste keer." }]);
    call({ action: "open" });
  }, [call]);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    openChat();
  }, [openChat]);

  function send() {
    if (attachment) {
      const caption = text.trim();
      call(
        { action: "message", file: { dataUrl: attachment.dataUrl, name: attachment.name }, text: caption },
        attachment.isPdf
          ? { from: "me", text: `PDF: ${attachment.name}${caption ? `\n${caption}` : ""}` }
          : { from: "me", image: attachment.dataUrl, text: caption || undefined },
      );
      setAttachment(null);
      setText("");
      return;
    }
    if (!text.trim()) return;
    call({ action: "message", text }, { from: "me", text });
    setText("");
  }

  async function pickFile(file: File) {
    try {
      const isPdf = file.type === "application/pdf";
      const dataUrl = isPdf ? await readAsDataUrl(file) : await shrinkImage(file);
      setAttachment({ dataUrl, name: file.name, isPdf });
      textRef.current?.focus();
    } catch {
      setBubbles((b) => [...b, { from: "system", note: "Dit bestand kon ik niet openen." }]);
    }
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setBubbles((b) => [...b, { from: "system", note: "Deze browser kan geen geluid opnemen." }]);
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setBubbles((b) => [...b, { from: "system", note: "Geen toegang tot de microfoon. Sta de microfoon toe in de browser." }]);
      return;
    }
    const rec = new MediaRecorder(stream);
    const state = { rec, chunks: [] as Blob[], speech: null as Recognition | null, heard: "", timer: 0, cancelled: false };
    rec.ondataavailable = (e) => e.data.size && state.chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      window.clearInterval(state.timer);
      setRecording(null);
      if (state.cancelled || !state.chunks.length) return;
      const blob = new Blob(state.chunks, { type: rec.mimeType || "audio/webm" });
      const dataUrl = await readAsDataUrl(blob);
      const heard = state.heard.trim();
      call(
        { action: "message", voice: true, file: { dataUrl, name: "spraakbericht" }, transcript: heard },
        { from: "me", audio: dataUrl, note: realVoice ? undefined : heard ? `Lettie hoort: “${heard}”` : "Niets verstaan (geen spraak-naar-tekst in deze browser)" },
      );
    };

    // Without a speech-to-text key, the browser's own recognition stands in, so the demo
    // answers what you actually said. With STT configured, the server transcribes the audio.
    const SR = (window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition;
    if (!realVoice && SR) {
      const speech = new SR();
      speech.lang = phone.startsWith("31") || phone.startsWith("32") ? "nl-NL" : "en-GB";
      speech.continuous = true;
      speech.interimResults = true;
      speech.onresult = (e) => {
        state.heard = Array.from(e.results, (r) => r[0].transcript).join(" ");
        setRecording((r) => (r ? { ...r, heard: state.heard } : r));
      };
      try {
        speech.start();
        state.speech = speech;
      } catch {
        /* recognition is optional */
      }
    }

    rec.start();
    state.timer = window.setInterval(() => setRecording((r) => (r ? { ...r, seconds: r.seconds + 1 } : r)), 1000);
    recorderRef.current = state;
    setRecording({ seconds: 0, heard: "" });
  }

  function stopRecording(cancel = false) {
    const state = recorderRef.current;
    if (!state) return;
    state.cancelled = cancel;
    state.speech?.stop();
    // Give speech recognition a moment to deliver its last words.
    window.setTimeout(() => state.rec.state !== "inactive" && state.rec.stop(), state.speech ? 400 : 0);
    recorderRef.current = null;
  }

  return (
    <main className={styles.layout}>
      <aside className={styles.side}>
        <h1>Probeer Lettie</h1>
        <p>Dit is de demo. Werkt zoals WhatsApp, maar in de browser. Niets wordt echt verstuurd.</p>
        <ul>
          <li>AI: {realAi ? "echte Claude" : "testantwoorden (geen ANTHROPIC_API_KEY)"}</li>
          <li>Spraak: {realVoice ? "echte spraak-naar-tekst" : "spraakherkenning van de browser"}</li>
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
              setSimDate(null);
              setAttachment(null);
              openChat();
            }}
          >
            Opnieuw beginnen
          </button>
        </div>
        {simDate && <p className={styles.hint}>Gesimuleerde datum: {simDate}</p>}
        <p className={styles.hint}>
          Probeer: een foto van een brief met een vraag erbij, een spraakbericht, “Hoi mam, dit is mijn nieuwe nummer…”, HULP, WIS
          ALLES, STOP, ENGLISH, OPZEGGEN.
        </p>
      </aside>

      <section className={styles.phone} aria-label="Chat">
        <div className={styles.bar}>
          <LettieMark size={38} />
          <div>
            Lettie
            <span className={styles.sub}>{busy ? "typt…" : "online"}</span>
          </div>
        </div>
        <div ref={chatRef} className={styles.chat} aria-live="polite">
          {bubbles.map((b, i) =>
            b.from === "system" ? (
              <div key={i} className={styles.system}>
                {b.note}
              </div>
            ) : (
              <div key={i} className={b.from === "me" ? styles.me : styles.them}>
                {/* eslint-disable-next-line @next/next/no-img-element -- local data URL preview */}
                {b.image && <img src={b.image} alt="Verstuurde foto" className={styles.img} />}
                {b.audio && <audio controls src={b.audio} className={styles.audio} />}
                {b.text && <div>{b.text}</div>}
                {b.note && <div className={styles.note}>{b.note}</div>}
                {b.out?.type === "template" && (
                  <div>
                    <div className={styles.note}>Template {b.out.name}</div>
                    {b.out.params.join(" · ")}
                  </div>
                )}
                {b.out?.type === "image" && (
                  // eslint-disable-next-line @next/next/no-img-element -- Lettie's card, as WhatsApp shows it
                  <img src={b.out.link} alt={cardAlt(b.out.link)} className={styles.card} />
                )}
                {b.out?.type === "buttons" && b.out.headerImage && (
                  // eslint-disable-next-line @next/next/no-img-element -- Lettie's card, as WhatsApp shows it
                  <img src={b.out.headerImage} alt={cardAlt(b.out.headerImage)} className={styles.card} />
                )}
                {b.out?.type === "image" && b.out.caption && <div className={styles.body}>{linkify(b.out.caption)}</div>}
                {(b.out?.type === "text" || b.out?.type === "buttons") && <div className={styles.body}>{linkify(b.out.body)}</div>}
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
            ),
          )}
          {busy && <div className={`${styles.them} ${styles.typing}`}>…</div>}
        </div>

        {attachment && (
          <div className={styles.preview}>
            {attachment.isPdf ? (
              <span className={styles.file}>
                <Icon d={ICON.file} /> {attachment.name}
              </span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- local data URL preview
              <img src={attachment.dataUrl} alt="Te versturen foto" />
            )}
            <span className={styles.hint}>Typ eventueel een vraag erbij en tik op Stuur.</span>
            <button aria-label="Bijlage weghalen" onClick={() => setAttachment(null)}>
              <Icon d={ICON.close} />
            </button>
          </div>
        )}

        {recording ? (
          <div className={styles.compose}>
            <button aria-label="Opname weggooien" onClick={() => stopRecording(true)}>
              <Icon d={ICON.trash} />
            </button>
            <div className={styles.recording}>
              <span className={styles.dot} aria-hidden="true" /> {Math.floor(recording.seconds / 60)}:{String(recording.seconds % 60).padStart(2, "0")}
              <span className={styles.heard}>{recording.heard || "Spreek uw vraag in…"}</span>
            </div>
            <button className={styles.primary} onClick={() => stopRecording()}>
              Stuur
            </button>
          </div>
        ) : (
          <div className={styles.compose}>
            <button aria-label="Foto of PDF toevoegen" onClick={() => fileRef.current?.click()} disabled={busy}>
              <Icon d={ICON.clip} />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) pickFile(f);
                e.target.value = "";
              }}
            />
            <input
              ref={textRef}
              aria-label="Bericht"
              value={text}
              placeholder={attachment ? "Bijschrift (mag leeg)" : "Typ een bericht"}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !busy && send()}
            />
            {text.trim() || attachment ? (
              <button className={styles.primary} onClick={send} disabled={busy}>
                Stuur
              </button>
            ) : (
              <button aria-label="Spraakbericht opnemen" onClick={startRecording} disabled={busy}>
                <Icon d={ICON.mic} />
              </button>
            )}
          </div>
        )}
      </section>
    </main>
  );
}

function cardAlt(link: string): string {
  const card = link.split("/").pop()?.replace(/^\w+-|\.png$/g, "") ?? "";
  return (
    { scam: "Tekenen van oplichting", shop_scam: "Niet bestellen", careful: "Wees voorzichtig", ok: "Geen waarschuwingstekens", welcome: "Vraag Lettie" }[card] ??
    "Lettie"
  );
}
