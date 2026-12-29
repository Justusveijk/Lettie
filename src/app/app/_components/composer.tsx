"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm, useSay } from "@/components/address-context";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { AskWay } from "./features";
import { IconCamera, IconFile, IconMic, IconStop, IconType } from "./icons";
import { hasNative, native, toFile } from "./native-bridge";
import { GIVE_UP_MS, readLastAsk, saveLastAsk } from "./pending-ask";
import { Waiting } from "./waiting";

const MAX_BYTES = 4 * 1024 * 1024; // all pages together
const MAX_PAGES = 5;
const MAX_RECORD_SECONDS = 120;

type Picked = { file: File; preview: string | null };

function newRequestId(): string {
  // randomUUID needs a secure context and a recent browser; older iPads only have getRandomValues.
  const c = globalThis.crypto as Crypto & { randomUUID?: () => string };
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}


const isPdf = (f: File) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");

/**
 * Shrinks a phone photo (often 4–8 MB, sometimes HEIC) to a readable JPEG, so that all pages
 * together stay under the upload limit. More pages means a little smaller each.
 */
async function shrinkImage(file: File, pages: number): Promise<File> {
  const budget = MAX_BYTES / pages;
  if (file.size < Math.min(budget * 0.8, 1.2 * 1024 * 1024) && /image\/(jpeg|png|webp)/.test(file.type)) return file;
  const maxSide = pages > 2 ? 1800 : 2200; // enough to read small print
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", pages > 2 ? 0.78 : 0.85));
  if (!blob) throw new Error("could not convert photo");
  return new File([blob], "brief.jpg", { type: "image/jpeg" });
}

function pickRecorderType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
}

interface Props {
  voiceAvailable: boolean;
  title: string;
  lede: string;
  second?: boolean;
  /** Which of the three ways to ask gets the big button. */
  way?: AskWay;
}

/**
 * One step at a time: first choose (photo or typing), then only what belongs to that choice.
 * `second`: something else on the page is the main action (the free questions are used up).
 */
export function Composer({ voiceAvailable, title, lede, second = false, way = "photo" }: Props) {
  const form = useAddressForm();
  const say = useSay();
  const router = useRouter();
  const [picked, setPicked] = useState<Picked[]>([]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  /** Where the last photo came from, so say("Nog een pagina", "Another page") opens the same thing. */
  const [fromCamera, setFromCamera] = useState(true);
  const [busy, setBusy] = useState<null | "sending" | "listening">(null);
  /** Set while Lettie works on a question: when it started, and whether the upload is still going. */
  const [waiting, setWaiting] = useState<null | { rid: string; at: number; uploading: boolean }>(null);
  /** The question from just now, when they came back to this screen: it only gets a line, never the waiting screen. */
  const [earlier, setEarlier] = useState<null | { rid: string; at: number; state: "working" | "ready" | "failed" }>(null);
  /** The question this screen is working on; null once they left the screen. */
  const current = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [canRecord, setCanRecord] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const camera = useRef<HTMLInputElement>(null);
  const chooser = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Feature detection has to run in the browser; the server render shows no voice button.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanRecord(voiceAvailable && !!navigator.mediaDevices?.getUserMedia && !!pickRecorderType());
  }, [voiceAvailable]);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);

  useEffect(() => {
    if (recording && seconds >= MAX_RECORD_SECONDS) recorder.current?.stop();
  }, [recording, seconds]);

  // Next keeps this screen alive (hidden) when they go to another one. Once a question was sent, clear
  // it on the way out, so that coming back means a new question. A question not sent yet stays put.
  useLayoutEffect(
    () => () => {
      if (!current.current) return;
      current.current = null;
      setWaiting(null);
      setBusy(null);
      setError(null);
      setPicked([]);
      setText("");
      setTyping(false);
    },
    [],
  );

  // Opened, or came back to (this also runs when a hidden screen shows again): was there a question just now?
  useEffect(() => {
    const p = readLastAsk();
    // Reading localStorage has to happen in the browser, after the first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEarlier(p && { rid: p.rid, at: p.at, state: p.done ? "ready" : "working" });
  }, []);

  // Ask now and then whether the answer is ready. That covers a dropped connection: the server keeps
  // working and saves the answer under this request's id. On the waiting screen the answer then opens;
  // for a question from before they left, only the line on this screen changes.
  const here = !!waiting;
  const rid = waiting ? (waiting.uploading ? null : waiting.rid) : earlier?.state === "working" ? earlier.rid : null;
  const at = waiting?.at ?? earlier?.at ?? 0;
  useEffect(() => {
    if (!rid) return;
    let stopped = false;
    async function check() {
      try {
        const res = await fetch(`/api/app/ask?rid=${rid}`, { cache: "no-store" });
        const json = (await res.json().catch(() => ({}))) as { status?: string; checkId?: string };
        if (stopped) return;
        if (json.status === "ok" && json.checkId) {
          saveLastAsk({ rid: rid!, at, done: true });
          if (here) router.push(`/app/vraag/${json.checkId}`);
          else setEarlier({ rid: rid!, at, state: "ready" });
          return;
        }
        if (json.status === "signed_out") {
          saveLastAsk(null);
          router.push("/app/inloggen");
          return;
        }
      } catch {
        /* no internet for a moment: try again on the next tick */
      }
      if (stopped || Date.now() - at <= GIVE_UP_MS) return;
      saveLastAsk(null);
      if (!here) return setEarlier({ rid: rid!, at, state: "failed" });
      current.current = null;
      setWaiting(null);
      setBusy(null);
      setError(say("Het antwoord kwam niet door. Kijk even bij Eerder, of probeer het nog eens. Er is geen gratis vraag voor gebruikt als het niet lukte.", "The answer didn’t come through. Look under Earlier, or try again. If it didn’t work, no free question was used."));
    }
    if (!here) void check();
    const id = setInterval(check, 4000);
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", check);
    return () => {
      stopped = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", check);
    };
  }, [rid, at, here, router, say]);

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    addFiles(files);
  }

  function addFiles(files: File[]) {
    if (files.length === 0) return;
    setError(null);
    const next = [...picked];
    for (const file of files) {
      if (!isPdf(file) && !file.type.startsWith("image/")) {
        setError(say("Dit soort bestand kan Lettie niet lezen. Kies een foto of een PDF.", "Lettie can’t read this kind of file. Choose a photo or a PDF."));
        continue;
      }
      if (isPdf(file) && file.size > MAX_BYTES) {
        setError(say("Deze PDF is te groot (meer dan 4 MB). Maak liever foto's van de brief.", "This PDF is too big (more than 4 MB). Please take photos of the letter instead."));
        continue;
      }
      if (isPdf(file) && next.length > 0) {
        setError(say("Een PDF stuurt u los. Haal eerst de andere foto's weg.", "Send a PDF by itself. Remove the other photos first."));
        continue;
      }
      if (next.some((p) => isPdf(p.file))) {
        setError(say("Bij een PDF kunnen geen foto's. Haal eerst de PDF weg.", "You can’t add photos to a PDF. Remove the PDF first."));
        continue;
      }
      if (next.length >= MAX_PAGES) {
        setError(say(`Hoogstens ${MAX_PAGES} pagina's tegelijk.`, `${MAX_PAGES} pages at most.`));
        break;
      }
      next.push({ file, preview: isPdf(file) ? null : URL.createObjectURL(file) });
    }
    setPicked(next);
  }

  /** In the phone app this opens the phone's letter scanner: straightens the page and takes several at once. */
  async function takePhoto() {
    setFromCamera(true);
    if (!hasNative()) return camera.current?.click();
    try {
      addFiles((await native("scan")).map(toFile));
    } catch {
      camera.current?.click(); // no scanner on this device: the normal camera
    }
  }

  function choosePhoto() {
    setFromCamera(false);
    chooser.current?.click();
  }

  // Something sent to Lettie from another app (a screenshot, a PDF, a text message) is put ready here.
  const takeShared = useEffectEvent(async () => {
    if (!hasNative()) return;
    try {
      const { text: words, files } = await native("takeShared");
      if (words) {
        setText((t) => (t ? `${t}\n${words}` : words).slice(0, 4000));
        setTyping(true);
      }
      addFiles(files.map(toFile));
    } catch {
      setError(say("Lettie kon dit bestand niet openen. Probeer het via 'Foto kiezen'.", "Lettie couldn’t open this file. Try 'Choose a photo'."));
    }
  });
  useEffect(() => {
    const onShared = () => void takeShared();
    onShared();
    window.addEventListener("lettie:shared", onShared);
    return () => window.removeEventListener("lettie:shared", onShared);
  }, []);

  function removePage(i: number) {
    const p = picked[i];
    if (p?.preview) URL.revokeObjectURL(p.preview);
    setPicked(picked.filter((_, j) => j !== i));
  }

  async function startRecording() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = pickRecorderType();
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks.current = [];
      rec.ondataavailable = (ev) => ev.data.size && chunks.current.push(ev.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks.current, { type: rec.mimeType || type || "audio/webm" });
        if (blob.size < 1000) return;
        setBusy("listening");
        try {
          const form = new FormData();
          form.append("audio", blob, "vraag");
          const res = await fetch("/api/app/transcribe", { method: "POST", body: form });
          const json = (await res.json()) as { text?: string; error?: string };
          if (!res.ok || !json.text) throw new Error(json.error);
          setText((t) => (t ? `${t} ${json.text}` : json.text!));
        } catch {
          setError(say("Lettie kon u niet goed verstaan. Probeer het nog eens, of typ uw vraag.", "Lettie couldn’t hear you well. Try again, or type your question."));
        } finally {
          setBusy(null);
        }
      };
      recorder.current = rec;
      rec.start();
      setSeconds(0);
      setRecording(true);
    } catch {
      setError(say("De microfoon mag niet gebruikt worden. Kijk in de instellingen van uw telefoon, of typ uw vraag.", "Lettie isn’t allowed to use the microphone. Check your phone’s settings, or type your question."));
    }
  }

  async function send() {
    if (picked.length === 0 && !text.trim()) {
      setError(say("Typ eerst uw vraag.", "Type your question first."));
      return;
    }
    setError(null);
    setBusy("sending");
    const rid = newRequestId();
    const startedAt = Date.now();
    current.current = rid;
    setEarlier(null);
    setWaiting({ rid, at: startedAt, uploading: true });
    const left = () => current.current !== rid;
    const stopWaiting = () => {
      current.current = null;
      saveLastAsk(null);
      setWaiting(null);
    };
    let sent = false;
    try {
      const form = new FormData();
      form.append("text", text);
      form.append("rid", rid);
      let total = 0;
      for (const [i, p] of picked.entries()) {
        const file = isPdf(p.file) ? p.file : await shrinkImage(p.file, picked.length);
        total += file.size;
        form.append("file", file, isPdf(p.file) ? "brief.pdf" : `pagina-${i + 1}.jpg`);
      }
      if (total > MAX_BYTES) {
        setError(say("Samen zijn deze pagina's te groot. Probeer minder pagina's tegelijk.", "These pages are too big together. Try fewer pages at a time."));
        stopWaiting();
        setBusy(null);
        return;
      }
      // From here on the question is on its way: remember it, so it can be picked up after a dropped connection.
      saveLastAsk({ rid, at: startedAt });
      sent = true;
      const upload = fetch("/api/app/ask", { method: "POST", body: form });
      if (!left()) setWaiting({ rid, at: startedAt, uploading: false });
      const res = await upload;
      const json = (await res.json().catch(() => ({}))) as { status?: string; checkId?: string; reason?: string };
      // They went to another screen meanwhile: don't pull them away from it. The line on this screen follows the answer.
      if (left()) return;
      if (json.status === "ok" && json.checkId) {
        saveLastAsk({ rid, at: startedAt, done: true });
        router.push(`/app/vraag/${json.checkId}`);
        return;
      }
      stopWaiting();
      if (json.status === "paywall") {
        setError(say("Uw gratis vragen zijn op. Kijk hierboven wat u kunt doen.", "Your free questions are used up. See above what you can do."));
        router.refresh();
        setBusy(null);
        return;
      }
      if (json.status === "signed_out") {
        router.push("/app/inloggen");
        return;
      }
      setError(
        json.reason === "too_big"
          ? say("Dit bestand is te groot. Maak liever een foto van de brief.", "This file is too big. Please take a photo of the letter instead.")
          : json.reason === "file_type"
            ? say("Dit soort bestand kan Lettie niet lezen. Kies een foto of een PDF.", "Lettie can’t read this kind of file. Choose a photo or a PDF.")
            : json.reason === "too_many_today"
              ? say("U heeft vandaag al heel veel gevraagd. Probeert u het later nog eens?", "You’ve asked a lot today. Please try again later.")
              : json.reason === "service_busy"
                ? say("Het is nu erg druk bij Lettie. Probeert u het over een paar uur opnieuw?", "Lettie is very busy right now. Please try again in a few hours.")
                : say("Dat lukte niet. Probeert u het nog eens? Maak de foto bij goed licht, met de hele brief erop.", "That didn’t work. Please try again. Take the photo in good light, with the whole letter in view."),
      );
      setBusy(null);
    } catch {
      if (sent || left()) {
        // The connection dropped (phone locked, app in the background, bad signal). Lettie keeps
        // working on the server; the waiting screen keeps asking until the answer is there.
        return;
      }
      stopWaiting();
      setError(say("Dat lukte niet. Is er internet? Probeert u het nog eens.", "That didn’t work. Is there internet? Please try again."));
      setBusy(null);
    }
  }

  const sending = busy === "sending";
  const hasPhotos = picked.length > 0;
  const hasPdf = picked.some((p) => isPdf(p.file));
  const step = hasPhotos ? "photo" : typing ? "type" : "start";
  const Title = second ? "h2" : "h1";
  const ways = {
    photo: { label: say("Foto maken", "Take a photo"), icon: <IconCamera />, start: takePhoto },
    choose: { label: say("Foto kiezen", "Choose a photo"), icon: <IconFile />, start: choosePhoto },
    type: { label: canRecord ? say("Typen of inspreken", "Type or speak") : say("Vraag typen", "Type a question"), icon: <IconType />, start: () => setTyping(true) },
  };

  return addressed(
    form,
    <div className="ask" data-step={step}>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={onPick} />
      <input ref={chooser} type="file" accept="image/*,application/pdf" multiple hidden onChange={onPick} />

      {step === "start" && (
        <>
          {earlier && (
            <Link className="ask-earlier" href="/app/geschiedenis" role="status">
              {earlier.state === "ready" ? (
                <>
                  {say("Zoekt u het antwoord van net?", "Looking for your last answer?")} <strong>{say("Kijk bij Eerder", "Check Earlier")}</strong>
                </>
              ) : earlier.state === "working" ? (
                <>
                  {say("Lettie is nog bezig met uw vraag van net.", "Lettie is still working on your last question.")} <strong>{say("Het antwoord komt bij Eerder", "The answer will be under Earlier")}</strong>
                </>
              ) : (
                <>
                  {say("Het antwoord op uw vraag van net kwam niet door. Vraag het nog eens, of", "The answer to your last question didn’t come through. Ask again, or")} <strong>{say("kijk bij Eerder", "check Earlier")}</strong>
                </>
              )}
            </Link>
          )}
          <Title className={second ? undefined : "home-title"}>{title}</Title>
          <p className="home-lede">{lede}</p>
          <button type="button" className={`lbtn wide ${second ? "quiet" : "ask-main"}`} onClick={ways[way].start} disabled={!!busy}>
            {ways[way].icon}
            {ways[way].label}
          </button>
          <ul className="llist ask-other">
            {(["photo", "choose", "type"] as const)
              .filter((w) => w !== way)
              .map((w) => (
                <li key={w}>
                  <button type="button" className="row" onClick={ways[w].start} disabled={!!busy}>
                    {ways[w].icon}
                    <span className="main">{ways[w].label}</span>
                  </button>
                </li>
              ))}
          </ul>
        </>
      )}

      {step === "photo" && (
        <>
          <Title className={second ? undefined : "home-title"}>{hasPdf ? say("Uw PDF", "Your PDF") : picked.length > 1 ? say("Uw foto’s", "Your photos") : say("Uw foto", "Your photo")}</Title>
          {picked.map((p, i) => (
            <div className="ask-file" key={p.preview ?? p.file.name}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a blob URL */}
              {p.preview ? <img src={p.preview} alt={`${say("Pagina", "Page")} ${i + 1}`} /> : <span className="pdf">PDF</span>}
              <span className="name">{p.preview ? `${say("Pagina", "Page")} ${i + 1}` : p.file.name}</span>
              <button type="button" className="linkbtn" onClick={() => removePage(i)} disabled={sending}>
                {say("Weghalen", "Remove")}
              </button>
            </div>
          ))}
          {!hasPdf && picked.length < MAX_PAGES && (
            <button type="button" className="lbtn quiet wide" onClick={fromCamera ? takePhoto : choosePhoto} disabled={sending}>
              {say("Nog een pagina", "Another page")}
            </button>
          )}
        </>
      )}

      {/* With a photo the question is optional, so the box only opens for who wants it. */}
      {(typing || (hasPhotos && !!text)) && (
        <div className="ask-text">
          {step === "type" ? (
            <Title className={second ? undefined : "home-title"}>
              <label htmlFor="vraag">{say("Wat is uw vraag?", "What is your question?")}</label>
            </Title>
          ) : (
            <label htmlFor="vraag">{say("Uw vraag erbij", "Add your question")}</label>
          )}
          <textarea
            id="vraag"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={hasPhotos ? say("Moet ik dit betalen?", "Do I have to pay this?") : say("Is deze sms van mijn bank echt?", "Is this text from my bank real?")}
            disabled={sending}
            maxLength={4000}
            autoFocus
          />
          {recording ? (
            <div className="recording" role="status">
              <span className="dot" />
              <span style={{ flex: 1 }}>
                {say("Lettie luistert…", "Lettie is listening…")} {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
              </span>
              <button type="button" className="lbtn small danger" onClick={() => recorder.current?.stop()}>
                <IconStop />
                {say("Klaar", "Done")}
              </button>
            </div>
          ) : (
            canRecord && (
              <button type="button" className="lbtn quiet wide" onClick={startRecording} disabled={!!busy}>
                <IconMic />
                {busy === "listening" ? say("Even luisteren…", "Listening…") : say("Inspreken", "Speak")}
              </button>
            )
          )}
        </div>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {step !== "start" && (
        <>
          <button type="button" className="lbtn wide ask-send" onClick={send} disabled={!!busy || recording}>
            {say("Vraag het Lettie", "Ask Lettie")}
          </button>
          {step === "type" ? (
            <button type="button" className="linkbtn ask-back" onClick={() => setTyping(false)} disabled={!!busy || recording}>
              {say("Terug", "Back")}
            </button>
          ) : (
            !typing &&
            !text && (
              <button type="button" className="linkbtn ask-back" onClick={() => setTyping(true)} disabled={sending}>
                {say("Vraag erbij typen", "Add a question")}
              </button>
            )
          )}
        </>
      )}

      {waiting && <Waiting startedAt={waiting.at} sending={waiting.uploading} />}
    </div>,
  );
}
