import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import { config } from "@/lib/config";
import "./globals.css";

// Atkinson Hyperlegible was designed by the Braille Institute for readers with low vision:
// most of Lettie's readers are over 65.
const atkinson = Atkinson_Hyperlegible_Next({ subsets: ["latin"], variable: "--font-text", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(config.baseUrl),
  title: "Vraag Lettie – snap uw post, herken oplichting",
  description:
    "Stuur een foto van een brief of een vreemd bericht via WhatsApp. Lettie legt in gewone taal uit wat het is en wat u moet doen. Een product van Numina Labs.",
  openGraph: { title: "Vraag Lettie", description: "Twijfelt u over een brief, bericht of rekening? Laat het Lettie even zien.", locale: "nl_NL" },
};

export const viewport: Viewport = { themeColor: "#16214F" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl" className={atkinson.variable}>
      <body>{children}</body>
    </html>
  );
}
