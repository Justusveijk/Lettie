import Link from "next/link";
import { Footer, Header } from "@/components/chrome";
import { PlanChooser } from "@/components/plan-chooser";
import { verifyToken } from "@/lib/privacy";
import { config } from "@/lib/config";
import { site } from "@/lib/site";

export const metadata = { title: "Gezinsabonnement – Vraag Lettie" };

export default async function Betalen({
  searchParams,
}: {
  searchParams: Promise<{ t?: string; fout?: string }>;
}) {
  const { t, fout } = await searchParams;
  const self = verifyToken<{ u: string }>(t, "pay");
  // The parent's link is a WhatsApp link. Until WhatsApp works, a son or daughter sets it up in the app.
  const viaApp = !self && !config.whatsappReady;

  return (
    <>
      <Header />
      <main className="page">
        <div className="wrap">
          {self ? (
            <>
              <h1>Gezinsabonnement nemen</h1>
              <p>
                Na het betalen kunt u Lettie onbeperkt vragen stellen vanaf dit
                WhatsApp-nummer. In het abonnement passen {config.familySeats} mensen.
              </p>
            </>
          ) : viaApp ? (
            <>
              <h1>Regel Lettie voor uw vader of moeder</h1>
              <ol className="steps">
                <li>
                  <span>Maak zelf een account met uw e-mailadres.</span>
                </li>
                <li>
                  <span>Kies ‘Familie’ en maak een link voor uw ouder.</span>
                </li>
                <li>
                  <span>Stuur de link door. Uw ouder tikt erop en kan beginnen.</span>
                </li>
              </ol>
              <p>De post van uw ouder blijft privé.</p>
              <p>
                <Link className="btn" href="/app/inloggen">
                  Beginnen
                </Link>
              </p>
              <p className="small">
                De eerste {config.freeChecks} vragen zijn gratis. Daarna {site.priceNl} per maand of {site.priceYearNl} per jaar.
              </p>
            </>
          ) : (
            <>
              <h1>Regel Lettie voor uw vader of moeder</h1>
              <p>
                U betaalt hier. Daarna krijgt u een persoonlijke link en een
                kaartje met een QR-code. Stuur de link door of geef het kaartje.
                Uw ouder tikt erop, stuurt het berichtje dat klaarstaat, en kan
                meteen beginnen.
              </p>
              <p>
                U ziet niets van de post van uw ouder. Lettie stuurt uw ouder
                nooit zelf als eerste een bericht.
              </p>
            </>
          )}

          {!viaApp && (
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
            <PlanChooser prices={site.planPrices} />
            <p>
              Onbeperkt vragen, herinneringen, winkelcheck, brieven laten schrijven en bonnetjes bewaren.
            </p>
            {fout && (
              <p className="notice" role="alert">
                {fout === "actief" ? "Uw gezin heeft al een abonnement. U hoeft niets te betalen." : "Betalen lukt nu even niet. Probeer het later nog eens."}
              </p>
            )}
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
          )}
          {self && t && (
            <form
              className="card"
              method="post"
              action="/api/checkout"
              style={{
                background: "transparent",
                border: "2px dashed var(--rule)",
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
                ({site.packPerQuestionNl} per vraag). Eén keer betalen, geen
                abonnement. Ze blijven staan tot u ze gebruikt.
              </p>
              <p className="small">
                Alleen vragen: geen herinneringen, winkelcheck, brieven
                schrijven of bonnetjes. Vraagt u vaker dan{" "}
                {Math.floor(
                  config.priceEurCents /
                    (config.packEurCents / config.packQuestions),
                )}{" "}
                keer per maand, dan is het abonnement goedkoper.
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
          {!viaApp && (
            <p className="notice">
              Betalen gaat via Mollie, een Nederlandse betaaldienst. Lettie ziet
              uw bankgegevens niet.
            </p>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

// Reads the query string or the database on every request.
export const instant = false;
