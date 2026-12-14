import QRCode from "qrcode";
import { config } from "@/lib/config";
import { startLink } from "@/lib/families";
import type { Family } from "@/lib/types";

/** The forwardable link and printable QR card for a parent. */
export async function StartCard({ family, lang }: { family: Family; lang: "nl" | "en" }) {
  const link = startLink(config.whatsappNumber, family.startCode);
  const svg = await QRCode.toString(link, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  const nl = lang === "nl";
  return (
    <div className="card">
      <h2>{nl ? "De link voor uw ouder" : "The link for your parent"}</h2>
      <p>
        {nl
          ? "Stuur deze link via WhatsApp door. Als uw ouder erop tikt, staat er een berichtje klaar. Op ‘verzenden’ drukken is genoeg."
          : "Forward this link on WhatsApp. When your parent taps it, a message is ready. They just press send."}
      </p>
      <p>
        <a href={link}>{link}</a>
      </p>
      <p>
        {nl ? "Of laat uw ouder de code zelf sturen:" : "Or have them send this code:"}{" "}
        <span className="code">START-{family.startCode}</span>
      </p>
      <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="no-print">
        {nl
          ? "Print deze pagina om een kaartje te maken. Scannen met de camera van de telefoon werkt ook."
          : "Print this page to make a card. Scanning with the phone camera also works."}
      </p>
    </div>
  );
}
