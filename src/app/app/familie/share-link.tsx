"use client";

import { useEffect, useState } from "react";

/** Shows a link with a QR code, a copy button and a "send with WhatsApp" button. */
export function ShareLink({ url, message, days = 14 }: { url: string; message: string; days?: number | null }) {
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

  return (
    <div>
      <p className="share-box">{url}</p>
      <div className="row-actions">
        <a className="lbtn small" href={`https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`} target="_blank" rel="noreferrer">
          Versturen met WhatsApp
        </a>
        <button
          type="button"
          className="lbtn quiet small"
          onClick={async () => {
            await navigator.clipboard?.writeText(url);
            setCopied(true);
          }}
        >
          {copied ? "Gekopieerd" : "Link kopiëren"}
        </button>
      </div>
      {svg && <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />}
      <p className="hint">
        Of laat de QR-code scannen met de camera van de telefoon.{" "}
        {days === null ? "De link verloopt niet en werkt voor iedereen in uw gezin." : `De link werkt ${days} dagen en één keer.`}
      </p>
    </div>
  );
}
