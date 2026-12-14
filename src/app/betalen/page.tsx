import Link from "next/link";
import { Footer, Header } from "@/components/chrome";
import { verifyToken } from "@/lib/privacy";
import { site } from "@/lib/site";

export const metadata = { title: "Gezinsabonnement – Vraag Lettie" };

export default async function Betalen({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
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
                Na het betalen kunt u Lettie onbeperkt vragen stellen vanaf dit WhatsApp-nummer. U kunt later tot 5
                familieleden toevoegen.
              </p>
            </>
          ) : (
            <>
              <h1>Regel Lettie voor uw vader of moeder</h1>
              <p>
                U betaalt hier. Daarna krijgt u een persoonlijke link en een kaartje met een QR-code. Stuur de link door of
                geef het kaartje. Uw ouder tikt erop, stuurt het berichtje dat klaarstaat, en kan meteen beginnen.
              </p>
              <p>
                U ziet niets van de post van uw ouder. Lettie stuurt uw ouder nooit zelf als eerste een bericht.
              </p>
            </>
          )}

          <form className="card" method="post" action="/api/checkout">
            <input type="hidden" name="currency" value="EUR" />
            {t && <input type="hidden" name="t" value={t} />}
            <p>
              <strong>{site.priceNl} per maand</strong>, voor tot 6 telefoonnummers. Maandelijks opzegbaar. De eerste
              betaling gaat met iDEAL, daarna schrijven we het maandelijks af.
            </p>
            <label htmlFor="email">{self ? "Uw e-mailadres (voor de factuur, mag leeg)" : "Uw e-mailadres (voor de factuur en de link)"}</label>
            <input id="email" name="email" type="email" autoComplete="email" required={!self} />
            <label className="check">
              <input type="checkbox" name="agree" value="1" required />
              <span>
                Ik ga akkoord met de <Link href="/voorwaarden">voorwaarden</Link> en heb de{" "}
                <Link href="/privacy">privacyverklaring</Link> gelezen.
              </span>
            </label>
            <button className="btn" type="submit">
              Betalen met iDEAL
            </button>
          </form>
          <p className="notice">
            Betalen gaat via Mollie, een Nederlandse betaaldienst. Lettie ziet uw bankgegevens niet.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}

// Reads the query string or the database on every request.
export const instant = false;
