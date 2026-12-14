"use client";

import { useEffect, useState } from "react";
import { IconSpeaker, IconStop } from "../../_components/icons";

/** Reads the answer out loud with the phone's own Dutch voice. Nothing is sent anywhere. */
export function ReadAloud({ text }: { text: string }) {
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported("speechSynthesis" in window);
    return () => window.speechSynthesis?.cancel();
  }, []);

  if (!supported) return null;

  function toggle() {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(text.replace(/•/g, ""));
    u.lang = "nl-NL";
    u.rate = 0.9;
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith("nl"));
    if (voice) u.voice = voice;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    synth.speak(u);
    setSpeaking(true);
  }

  return (
    <button type="button" className="lbtn quiet small" onClick={toggle} style={{ marginTop: "1rem" }}>
      {speaking ? <IconStop /> : <IconSpeaker />}
      {speaking ? "Stoppen" : "Voorlezen"}
    </button>
  );
}
