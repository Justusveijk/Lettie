"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm, useSay } from "@/components/address-context";
import { useEffect, useState } from "react";

/** Shows a link with a QR code, a copy button and a "send with WhatsApp" button. */
export function ShareLink({ url, message, days = 14 }: { url: string; message: string; days?: number | null }) {
  const form = useAddressForm();
  const say = useSay();
  const [svg, setSvg] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    import("qrcode").then((QR) =>
      QR.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" }).then((s) => alive && setSvg(s)),
    );
    return () => {
      alive = false;
    };
  }, [url]);

  return addressed(
    form,
    <div>
      <p className="share-box">{url}</p>
      <div className="row-actions">
        <a className="lbtn small" href={`https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`} target="_blank" rel="noreferrer">
          {say("Versturen met WhatsApp", "Send with WhatsApp")}
        </a>
        <button
          type="button"
          className="lbtn quiet small"
          onClick={async () => {
            await navigator.clipboard?.writeText(url);
            setCopied(true);
          }}
        >
          {copied ? say("Gekopieerd", "Copied") : say("Link kopiëren", "Copy link")}
        </button>
      </div>
      {svg && <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />}
      <p className="hint">
        {say("Of laat de QR-code scannen met de camera van de telefoon.", "Or let them scan the QR code with the phone’s camera.")}{" "}
        {days === null ? say("De link verloopt niet en werkt voor iedereen in uw gezin.", "The link doesn’t expire and works for everyone in your family.") : say(`De link werkt ${days} dagen en één keer.`, `The link works once, for ${days} days.`)}
      </p>
    </div>,
  );
}
