import type { MetadataRoute } from "next";

/** Makes the web app installable ("Zet op beginscherm"). Opens straight into /app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vraag Lettie",
    short_name: "Lettie",
    description: "Snap uw post en herken oplichting. Foto van een brief, Lettie legt het uit.",
    lang: "nl",
    start_url: "/app",
    scope: "/app",
    display: "standalone",
    background_color: "#f8f7f2",
    theme_color: "#16214F",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
