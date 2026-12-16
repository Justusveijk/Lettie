"use client";

/** Last resort when even the page frame fails. Plain, readable, with one way back. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="nl">
      <body style={{ fontFamily: "system-ui, sans-serif", fontSize: "1.25rem", lineHeight: 1.5, background: "#eef2f6", color: "#1f3a5f", margin: 0 }}>
        <title>Lettie</title>
        <main style={{ maxWidth: "34rem", margin: "3rem auto", padding: "1.5rem", background: "#fff", borderRadius: 18 }}>
          <h1 style={{ marginTop: 0 }}>Er ging iets mis</h1>
          <p>Dat ligt niet aan u. Uw vragen en antwoorden zijn niet weg. Probeert u het nog eens?</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ font: "inherit", fontWeight: 700, padding: "0.9rem 1.4rem", minHeight: 56, borderRadius: 12, border: 0, background: "#1f3a5f", color: "#fff", width: "100%" }}
          >
            Opnieuw proberen
          </button>
          <p style={{ marginTop: "1rem" }}>
            <a href="/app" style={{ color: "#1f3a5f" }}>
              Naar het beginscherm
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
