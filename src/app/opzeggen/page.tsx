import { sayIn } from "@/lib/lang";
import { pageLang, titled } from "@/lib/web/page-lang";
import { Footer, Header } from "@/components/chrome";
import { APP_STORES, storeTexts } from "@/lib/app-stores";
import { verifyToken } from "@/lib/privacy";
import { config } from "@/lib/config";
import { site } from "@/lib/site";

export const generateMetadata = titled("Opzeggen – Vraag Lettie", "Cancel – Ask Lettie");

export default async function Opzeggen({ searchParams }: { searchParams: Promise<{ t?: string; status?: string }> }) {
  const { t, status } = await searchParams;
  const lang = await pageLang();
  const say = sayIn(lang);
  const valid = !!verifyToken(t, "cancel");
  return (
    <div lang={lang}>
      <Header lang={lang} />
      <main className="page">
        <div className="wrap">
          <h1>{say("Abonnement opzeggen", "Cancel the plan")}</h1>
          {status === "done" ? (
            <p>{say("Uw abonnement is opgezegd. Er wordt niets meer afgeschreven. Lettie werkt nog tot het einde van de periode die al betaald is.", "Your plan is cancelled. Nothing more will be charged. Lettie still works until the end of the period that is already paid.")}</p>
          ) : status === "apple" || status === "google" ? (
            <p>
              {say("Dit abonnement is gekocht in de app. Stoppen gaat via", "This plan was bought in the app. You cancel it at")}{" "}
              {APP_STORES[status].company}: {storeTexts(status, lang).howToStop}. {say("Of", "Or")}{" "}
              <a href={APP_STORES[status].subscriptionsUrl}>
                {say("open uw abonnementen bij", "open your subscriptions at")} {APP_STORES[status].company}
              </a>
              .
            </p>
          ) : status === "none" ? (
            <p>{say("Er is geen actief abonnement gevonden.", "No active plan was found.")}</p>
          ) : valid ? (
            <form className="card" method="post" action="/api/cancel">
              <input type="hidden" name="t" value={t} />
              <p>{say("Er wordt dan niets meer afgeschreven. Lettie blijft werken tot het einde van de periode die al betaald is.", "Nothing more will be charged. Lettie keeps working until the end of the period that is already paid.")}</p>
              <button className="btn" type="submit">
                {say("Abonnement opzeggen", "Cancel the plan")}
              </button>
            </form>
          ) : (
            <p>
              {say("Log in en kies", "Sign in and choose")} <a href="/app/abonnement">{say("Abonnement", "Plan")}</a>. {say("Daar kunt u opzeggen.", "You can cancel there.")}
              {config.whatsappReady && (
                <>
                  {" "}
                  {say("Gebruikt u WhatsApp? Stuur dan", "Do you use WhatsApp? Then send")} <strong>OPZEGGEN</strong> {say("naar Lettie.", "to Lettie.")}
                </>
              )}{" "}
              {say("Lukt het niet? Mail", "Not working? Email")} <a href={`mailto:${site.email}`}>{site.email}</a>.
            </p>
          )}
        </div>
      </main>
      <Footer lang={lang} />
    </div>
  );
}

// Reads the query string or the database on every request.
export const instant = false;
