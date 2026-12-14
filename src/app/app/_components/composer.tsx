"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconCamera, IconFile, IconMic, IconSend, IconStop } from "./icons";

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_SIDE = 2200; // enough to read small print, small enough to upload quickly
const MAX_RECORD_SECONDS = 120;

type Picked = { file: File; preview: string | null };

/** Shrinks a phone photo (often 4–8 MB, sometimes HEIC) to a readable JPEG under the upload limit. */
async function shrinkImage(file: File): Promise<File> {
  if (file.size < 1.5 * 1024 * 1024 && /image\/(jpeg|png|webp)/.test(file.type)) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.85));
  if (!blob) throw new Error("could not convert photo");
  return new File([blob], "brief.jpg", { type: "image/jpeg" });
}

function pickRecorderType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
}

export function Composer({ voiceAvailable }: { voiceAvailable: boolean }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<null | "sending" | "listening">(null);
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

  useEffect(() => () => {
    if (picked?.preview) URL.revokeObjectURL(picked.preview);
  }, [picked]);

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf && !file.type.startsWith("image/")) {
      setError("Dit soort bestand kan Lettie niet lezen. Kies een foto of een PDF.");
      return;
    }
    if (isPdf && file.size > MAX_BYTES) {
      setError("Deze PDF is te groot (meer dan 4 MB). Maak liever een foto van de brief.");
      return;
    }
    setPicked({ file, preview: isPdf ? null : URL.createObjectURL(file) });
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
          setError("Lettie kon u niet goed verstaan. Probeer het nog eens, of typ uw vraag.");
        } finally {
          setBusy(null);
        }
      };
      recorder.current = rec;
      rec.start();
      setSeconds(0);
      setRecording(true);
    } catch {
      setError("De microfoon mag niet gebruikt worden. Kijk in de instellingen van uw telefoon, of typ uw vraag.");
    }
  }

  async function send() {
    if (!picked && !text.trim()) {
      setError("Kies eerst een foto of PDF, of typ uw vraag.");
      return;
    }
    setError(null);
    setBusy("sending");
    try {
      const form = new FormData();
      form.append("text", text);
      if (picked) {
        const isPdf = picked.file.type === "application/pdf" || picked.file.name.toLowerCase().endsWith(".pdf");
        const file = isPdf ? picked.file : await shrinkImage(picked.file);
        if (file.size > MAX_BYTES) throw new Error("too_big");
        form.append("file", file, isPdf ? "brief.pdf" : "brief.jpg");
      }
      const res = await fetch("/api/app/ask", { method: "POST", body: form });
      const json = (await res.json().catch(() => ({}))) as { status?: string; checkId?: string; reason?: string };
      if (json.status === "ok" && json.checkId) {
        router.push(`/app/vraag/${json.checkId}`);
        return;
      }
      if (json.status === "paywall") {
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
          ? "Dit bestand is te groot. Maak liever een foto van de brief."
          : json.reason === "file_type"
            ? "Dit soort bestand kan Lettie niet lezen. Kies een foto of een PDF."
            : "Dat lukte niet. Probeert u het nog eens? Maak de foto bij goed licht, met de hele brief erop.",
      );
      setBusy(null);
    } catch {
      setError("Dat lukte niet. Is er internet? Probeert u het nog eens.");
      setBusy(null);
    }
  }

  const sending = busy === "sending";

  return (
    <div className="lcard ask">
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={onPick} />
      <input ref={chooser} type="file" accept="image/*,application/pdf" hidden onChange={onPick} />

      {!picked && (
        <div className="ask-pick">
          <button type="button" className="lbtn" onClick={() => camera.current?.click()} disabled={sending}>
            <IconCamera />
            Foto maken
          </button>
          <button type="button" className="lbtn quiet" onClick={() => chooser.current?.click()} disabled={sending}>
            <IconFile />
            Foto of PDF kiezen
          </button>
        </div>
      )}

      {picked && (
        <div className="ask-file">
          {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a blob URL */}
          {picked.preview ? <img src={picked.preview} alt="Uw foto" /> : <span className="pdf">PDF</span>}
          <span className="name">{picked.preview ? "Foto gekozen" : picked.file.name}</span>
          <button type="button" className="linkbtn" onClick={() => setPicked(null)} disabled={sending}>
            Weghalen
          </button>
        </div>
      )}

      <label htmlFor="vraag">{picked ? "Wilt u er iets bij vragen? (mag leeg)" : "Of typ uw vraag"}</label>
      <textarea
        id="vraag"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={picked ? "Bijvoorbeeld: moet ik dit betalen?" : "Bijvoorbeeld: ik kreeg een sms van de bank, is dit echt?"}
        disabled={sending}
        maxLength={4000}
      />

      {recording && (
        <div className="recording" role="status">
          <span className="dot" />
          <span style={{ flex: 1 }}>
            Lettie luistert… {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </span>
          <button type="button" className="lbtn small danger" onClick={() => recorder.current?.stop()}>
            <IconStop />
            Klaar
          </button>
        </div>
      )}

      {canRecord && !recording && (
        <div className="ask-pick" style={{ marginTop: "0.75rem" }}>
          <button type="button" className="lbtn quiet voice" onClick={startRecording} disabled={!!busy}>
            <IconMic />
            {busy === "listening" ? "Even luisteren…" : "Vraag inspreken"}
          </button>
        </div>
      )}

      {error && (
        <p className="error" role="alert" style={{ marginTop: "0.75rem" }}>
          {error}
        </p>
      )}

      <button type="button" className="lbtn wide" onClick={send} disabled={!!busy || recording} style={{ marginTop: "0.5rem" }}>
        <IconSend />
        Vraag het Lettie
      </button>

      {sending && (
        <div className="thinking" role="status" aria-live="polite">
          <span className="spinner" />
          <span>Lettie leest mee. Dit duurt meestal 10 tot 30 seconden.</span>
        </div>
      )}
    </div>
  );
}
