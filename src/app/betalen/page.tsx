import Link from "next/link";
import { Footer, Header } from "@/components/chrome";
import { PaidExtras, PaidList } from "@/app/app/_components/upgrade";
import { verifyToken } from "@/lib/privacy";
import { config } from "@/lib/config";
import { site } from "@/lib/site";

export const metadata = { title: "Gezinsabonnement – Vraag Lettie" };

export default async function Betalen({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  const { t } = await searchParams;
  const self = verifyToken<{ u: string }>(t, "pay");

  return (
    <>
      <Header />
      <main className="page">
        <div className="wrap">
          {self ? (
            <>
              <h1>Gezinsabonnement nemen</h1>
              <p>
                Zoveel vragen als u wilt, voor het hele gezin.
              </p>
            </>
          ) : (
            <>
              <h1>Regel Lettie voor uw vader of moeder</h1>
              <p>
                U betaalt en krijgt een link. Stuur die door. Uw ouder tikt erop en kan beginnen.
              </p>
              <p>
                De post van uw ouder blijft privé.
              </p>
            </>
          )}

          <form
            className="card"
            method="post"
            action="/api/checkout"
            style={{ border: "3px solid #16214f" }}
          >
            <input type="hidden" name="currency" value="EUR" />
            {t && <input type="hidden" name="t" value={t} />}
            {self && (
              <p>
                <span
                  style={{
                    background: "#e4ff3a",
                    borderRadius: 999,
                    padding: "0.2rem 0.7rem",
                    fontWeight: 800,
                  }}
                >
                  Beste keuze
                </span>
              </p>
            )}
            <p>
              <strong style={{ fontSize: "1.6rem" }}>
                {site.priceNl} per maand
              </strong>
              
            </p>
            <PaidList />
            <PaidExtras />
            <p>U betaalt nu met iDEAL. Daarna schrijven we het elke maand automatisch af.</p>
            <label htmlFor="email">
              {self
                ? "Uw e-mailadres (voor de factuur, mag leeg)"
                : "Uw e-mailadres (voor de factuur en de link)"}
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required={!self}
            />
            <label className="check">
              <input type="checkbox" name="agree" value="1" required />
              <span>
                Ik ga akkoord met de{" "}
                <Link href="/voorwaarden">voorwaarden</Link> en heb de{" "}
                <Link href="/privacy">privacyverklaring</Link> gelezen.
              </span>
            </label>
            <button className="btn" type="submit">
              Betalen met iDEAL
            </button>
          </form>
          {self && t && (
            <form
              className="card"
              method="post"
              action="/api/checkout"
              style={{
                background: "transparent",
                border: "2px dashed #cfd8e3",
                boxShadow: "none",
              }}
            >
              <input type="hidden" name="currency" value="EUR" />
              <input type="hidden" name="kind" value="pack" />
              <input type="hidden" name="t" value={t} />
              <h2 style={{ marginTop: 0 }}>Liever los?</h2>
              <p>
                <strong>
                  {config.packQuestions} losse vragen voor {site.packNl}
                </strong>{" "}
                ({site.packPerQuestionNl} per vraag). Geen abonnement.
              </p>
              <p className="small">
                Alleen vragen, zonder herinneringen of andere extra’s.
              </p>
              <label className="check">
                <input type="checkbox" name="agree" value="1" required />
                <span>
                  Ik ga akkoord met de{" "}
                  <Link href="/voorwaarden">voorwaarden</Link>.
                </span>
              </label>
              <button className="btn secondary" type="submit">
                {config.packQuestions} losse vragen kopen
              </button>
            </form>
          )}
          <p className="notice">
            Betalen gaat via Mollie. Lettie ziet uw bankgegevens niet.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}

// Reads the query string or the database on every request.
export const instant = false;
