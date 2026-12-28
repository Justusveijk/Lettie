"use client";

import type { Lang } from "@/lib/config";
import { useLang, useSay } from "@/components/address-context";
import { useEffect, useRef, useState } from "react";
import { IconSpeaker, IconStop } from "../../_components/icons";

/** A moment of silence. Playing it during the tap lets this player start the real sound later. */
function silence(): Blob {
  const wav = new DataView(new ArrayBuffer(844));
  const word = (at: number, s: string) => [...s].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF");
  wav.setUint32(4, 836, true);
  word(8, "WAVEfmt ");
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true);
  wav.setUint16(22, 1, true);
  wav.setUint32(24, 8000, true);
  wav.setUint32(28, 16000, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  word(36, "data");
  wav.setUint32(40, 800, true);
  return new Blob([wav.buffer], { type: "audio/wav" });
}

/** The phone's own voice in this language. Dutch: from the Netherlands if there is one, or else Flemish. English: as the phone is set. */
function phoneVoice(lang: Lang) {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
  const best = lang === "nl" ? "nl-nl" : navigator.language.toLowerCase();
  return voices.find((v) => v.lang.replace("_", "-").toLowerCase() === best) ?? voices[0];
}

/**
 * Reads the answer out loud in Lettie's own voice, made on our server (api/app/voice) piece by
 * piece: the next piece is fetched while one plays. If that fails, the phone's own voice reads on
 * from the piece that failed. `parts` is empty for answers that Lettie's voice can't read (not Dutch).
 */
export function ReadAloud({ id, text, parts }: { id: string; text: string; parts: string[] }) {
  const lang = useLang();
  const say = useSay();
  const [state, setState] = useState<"off" | "loading" | "speaking">("off");
  const player = useRef<HTMLAudioElement | null>(null);
  const stopped = useRef<AbortController | null>(null);

  function stop() {
    stopped.current?.abort();
    player.current?.pause();
    window.speechSynthesis?.cancel();
    setState("off");
  }

  useEffect(
    () => () => {
      stopped.current?.abort();
      player.current?.pause();
      window.speechSynthesis?.cancel();
    },
    [],
  );

  /** Plays one sound and waits until it is over. */
  function play(sound: Blob, signal: AbortSignal) {
    const audio = player.current!;
    const url = URL.createObjectURL(sound);
    return new Promise<void>((resolve, reject) => {
      signal.addEventListener("abort", () => resolve(), { once: true });
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error("the sound could not be played"));
      audio.src = url;
      audio.play().catch(reject);
    }).finally(() => URL.revokeObjectURL(url));
  }

  function readWithPhone(what: string) {
    const synth = window.speechSynthesis;
    if (!synth) return setState("off");
    const u = new SpeechSynthesisUtterance(what.replace(/•/g, ""));
    u.lang = lang === "nl" ? "nl-NL" : "en-GB";
    u.rate = 0.9;
    const voice = phoneVoice(lang);
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    }
    u.onend = () => setState("off");
    u.onerror = () => setState("off");
    synth.speak(u);
    setState("speaking");
  }

  async function read() {
    if (!parts.length) return readWithPhone(text);
    const control = new AbortController();
    const { signal } = control;
    stopped.current = control;
    setState("loading");
    // Both players must be used during the tap itself, or an iPhone won't let them speak later.
    player.current ??= new Audio();
    const unlocked = play(silence(), signal).catch(() => {});
    window.speechSynthesis?.speak(new SpeechSynthesisUtterance(""));

    const fetchPart = async (i: number) => {
      const res = await fetch(`/api/app/voice?vraag=${encodeURIComponent(id)}&deel=${i}`, { signal });
      if (!res.ok) throw new Error(`voice ${res.status}`);
      return res.blob();
    };
    let at = 0;
    try {
      let next = fetchPart(0);
      next.catch(() => {});
      await unlocked;
      for (; at < parts.length; at++) {
        const sound = await next;
        if (signal.aborted) return;
        if (at + 1 < parts.length) {
          next = fetchPart(at + 1);
          next.catch(() => {}); // handled when its turn comes
        }
        setState("speaking");
        await play(sound, signal);
        if (signal.aborted) return;
      }
      setState("off");
    } catch {
      if (!signal.aborted) readWithPhone(at === 0 ? text : parts.slice(at).join(" "));
    }
  }

  return (
    <button type="button" className="lbtn quiet small" onClick={state === "off" ? read : stop} style={{ marginTop: "1rem" }}>
      {state === "off" ? <IconSpeaker /> : <IconStop />}
      {state === "off" ? say("Voorlezen", "Read aloud") : state === "loading" ? say("Even wachten…", "One moment…") : say("Stoppen", "Stop")}
    </button>
  );
}
