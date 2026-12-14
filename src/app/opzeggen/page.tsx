import { Footer, Header } from "@/components/chrome";
import { verifyToken } from "@/lib/privacy";
import { site } from "@/lib/site";

export const metadata = { title: "Opzeggen – Vraag Lettie" };

export default async function Opzeggen({ searchParams }: { searchParams: Promise<{ t?: string; status?: string }> }) {
  const { t, status } = await searchParams;
  const valid = !!verifyToken(t, "cancel");
  return (
    <>
      <Header />
      <main className="page">
        <div className="wrap">
          <h1>Abonnement opzeggen</h1>
          {status === "done" ? (
            <p>Uw abonnement is opgezegd. Er wordt niets meer afgeschreven. Bedankt dat u Lettie gebruikte.</p>
          ) : status === "none" ? (
            <p>Er is geen actief abonnement gevonden bij dit nummer.</p>
          ) : valid ? (
            <form className="card" method="post" action="/api/cancel">
              <input type="hidden" name="t" value={t} />
              <p>Na het opzeggen stopt het abonnement direct en wordt er niets meer afgeschreven.</p>
              <button className="btn" type="submit">
                Abonnement opzeggen
              </button>
            </form>
          ) : (
            <p>
              Stuur <strong>OPZEGGEN</strong> naar Lettie in WhatsApp. U krijgt dan een persoonlijke link om op te zeggen. Of
              mail <a href={`mailto:${site.email}`}>{site.email}</a>.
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
