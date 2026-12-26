import Link from "next/link";
import { getWebDeps } from "@/lib/web/deps";
import { peekInvite } from "@/lib/web/accounts";
import { currentUser } from "@/lib/web/session";
import { acceptInviteAction } from "../actions";

export const metadata = { title: "Welkom" };

/** A family invite. Opening the link changes nothing (link previews in WhatsApp also open it); the button does. */
export default async function Welcome({ searchParams }: { searchParams: Promise<{ t?: string; fout?: string }> }) {
  const { t = "", fout } = await searchParams;
  const invite = await peekInvite(getWebDeps(), t);
  const me = await currentUser();

  if (!invite) {
    return (
      <div className="center-page">
        <h1>Deze link werkt niet meer</h1>
        <p>Een uitnodiging werkt 14 dagen en één keer. Vraag degene die hem stuurde om een nieuwe.</p>
        <Link className="lbtn quiet" href="/app/inloggen">
          Naar inloggen
        </Link>
      </div>
    );
  }

  const from = invite.inviterName ?? "Uw familie";
  return (
    <div className="center-page">
      <h1>Hallo {invite.name}!</h1>
      <p className="lapp-lede">{from} heeft Lettie voor u geregeld.</p>
      <div className="lcard">
        <p>
          Met Lettie maakt u een foto van een brief of een vreemd bericht. Lettie legt in gewone taal uit wat het is en wat u moet
          doen. Foto&apos;s bewaren we niet. Wat Lettie wel bewaart, staat in Europa. De AI die uw
          bericht leest, kan in de Verenigde Staten staan. Uw gegevens worden niet gebruikt om AI te trainen.
        </p>
        <form action={acceptInviteAction}>
          <input type="hidden" name="t" value={t} />
          {fout === "consent" && <p className="error">Zet eerst een vinkje bij de voorwaarden.</p>}
          {fout === "full" && <p className="error">Dit gezin is al vol.</p>}
          {fout === "payer" && (
            <p className="error">
              U betaalt nu voor een ander gezin. Zeg dat abonnement eerst op bij <Link href="/app/abonnement">Abonnement</Link>.
            </p>
          )}
          {fout === "invalid" && <p className="error">Deze link werkt niet meer.</p>}
          <label className="toggle">
            <input type="checkbox" name="share" value="1" />
            <span>
              <strong>Mijn familie mag meekijken</strong>
              Dan ziet uw familie uw herinneringen en waarschuwingen voor oplichting, en krijgt daar mail over. Uw brieven en antwoorden ziet niemand. U kunt dit
              later altijd uitzetten.
            </span>
          </label>
          <label className="toggle">
            <input type="checkbox" name="agree" value="1" required />
            <span>
              Ik ben 18 jaar of ouder, ga akkoord met de <Link href="/voorwaarden">voorwaarden</Link> en heb de{" "}
              <Link href="/privacy">privacyverklaring</Link> gelezen.
            </span>
          </label>
          <label className="toggle">
            <input type="checkbox" name="relink" value="1" defaultChecked={!me} />
            <span>
              <strong>{from} mag een nieuwe inloglink voor mij maken</strong>
              Handig als u een nieuwe telefoon krijgt. Wie zo&apos;n link gebruikt, komt in uw account. U kunt dit later uitzetten.
            </span>
          </label>
          {me ? (
            <>
              <button className="lbtn wide" type="submit" name="join" value="me">
                Toevoegen aan mijn account ({me.name ?? me.email ?? "ingelogd"})
              </button>
              <button className="linkbtn" type="submit" name="join" value="new">
                Of: nieuw account voor {invite.name} op dit toestel
              </button>
            </>
          ) : (
            <button className="lbtn wide" type="submit">
              Beginnen
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

export const instant = false;
