import { Footer, Header } from "@/components/chrome";
import { APP_STORES } from "@/lib/app-stores";
import { verifyToken } from "@/lib/privacy";
import { config } from "@/lib/config";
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
            <p>Uw abonnement is opgezegd. Er wordt niets meer afgeschreven. Lettie werkt nog tot het einde van de periode die al betaald is.</p>
          ) : status === "apple" || status === "google" ? (
            <p>
              Dit abonnement is gekocht in de app. Stoppen gaat via {APP_STORES[status].company}: {APP_STORES[status].howToStop}. Of{" "}
              <a href={APP_STORES[status].subscriptionsUrl}>open uw abonnementen bij {APP_STORES[status].company}</a>.
            </p>
          ) : status === "none" ? (
            <p>Er is geen actief abonnement gevonden.</p>
          ) : valid ? (
            <form className="card" method="post" action="/api/cancel">
              <input type="hidden" name="t" value={t} />
              <p>Er wordt dan niets meer afgeschreven. Lettie blijft werken tot het einde van de periode die al betaald is.</p>
              <button className="btn" type="submit">
                Abonnement opzeggen
              </button>
            </form>
          ) : (
            <p>
              Log in en kies <a href="/app/abonnement">Abonnement</a>. Daar kunt u opzeggen.
              {config.whatsappReady && (
                <>
                  {" "}
                  Gebruikt u WhatsApp? Stuur dan <strong>OPZEGGEN</strong> naar Lettie.
                </>
              )}{" "}
              Lukt het niet? Mail <a href={`mailto:${site.email}`}>{site.email}</a>.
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
