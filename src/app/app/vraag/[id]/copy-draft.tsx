"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm, useSay } from "@/components/address-context";
import { useState } from "react";

/** The text Lettie wrote, in a box with one big copy button. */
export function CopyDraft({ text }: { text: string }) {
  const form = useAddressForm();
  const say = useSay();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 4000);
    } catch {
      setCopied(false);
    }
  }
  return addressed(
    form,
    <div className="lcard">
      <h2 style={{ marginTop: 0 }}>{say("De tekst om te versturen", "The text to send")}</h2>
      <p className="hint">{say("Vul zelf in wat tussen [haken] staat. Lees het rustig na voordat u het verstuurt.", "Fill in what’s in [brackets] yourself. Read it through before you send it.")}</p>
      <textarea className="draft" readOnly value={text} rows={Math.min(16, Math.max(6, text.split("\n").length + 1))} />
      <button type="button" className="lbtn wide" onClick={copy} style={{ marginTop: "0.75rem" }}>
        {copied ? say("Gekopieerd", "Copied") : say("Tekst kopiëren", "Copy text")}
      </button>
    </div>,
  );
}
