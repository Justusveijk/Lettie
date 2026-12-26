"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm } from "@/components/address-context";
import { useState } from "react";

/** The text Lettie wrote, in a box with one big copy button. */
export function CopyDraft({ text }: { text: string }) {
  const form = useAddressForm();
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
      <h2 style={{ marginTop: 0 }}>De tekst om te versturen</h2>
      <p className="hint">Vul zelf in wat tussen [haken] staat. Lees het rustig na voordat u het verstuurt.</p>
      <textarea className="draft" readOnly value={text} rows={Math.min(16, Math.max(6, text.split("\n").length + 1))} />
      <button type="button" className="lbtn wide" onClick={copy} style={{ marginTop: "0.75rem" }}>
        {copied ? "Gekopieerd" : "Tekst kopiëren"}
      </button>
    </div>,
  );
}
