import Link from "next/link";
import { Footer, Header } from "@/components/chrome";
import { config } from "@/lib/config";
import { site } from "@/lib/site";

export const metadata = { title: "Account verwijderen – Vraag Lettie" };

/** The Play Console asks for a public page that says how to delete an account, also without the app. */
export default function DeleteAccount() {
  return (
    <>
      <Header />
      <main className="page">
        <div className="wrap">
          <h1>Uw Lettie-account verwijderen</h1>
          <ol>
            <li>
              Open <Link href="/app/instellingen">Instellingen</Link> in de Lettie-app of op deze website, en log in.
            </li>
            <li>Ga naar ‘Alles wissen’ en typ WIS ALLES.</li>
          </ol>
          <p>
            Kunt u niet inloggen? Mail <a href={`mailto:${site.email}`}>{site.email}</a> vanaf het e-mailadres van uw account. Dan
            doen wij het voor u.
          </p>
          <p>
            Meteen gewist: uw account, uw vragen en antwoorden, uw herinneringen en bonnetjes. Technische berichtgegevens verdwijnen
            binnen {config.retentionDays} dagen. Alles over bewaren staat in de <Link href="/privacy">privacyverklaring</Link>.
          </p>
          <p>
            Betaalt u een abonnement? Zeg dat eerst op. Kocht u het in de app, dan stopt u het zelf bij Apple of Google.{" "}
            <Link href="/opzeggen">Zo zegt u op</Link>.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
