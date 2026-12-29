import { legalPages, sayIn } from "@/lib/lang";
import { pageLang, titled } from "@/lib/web/page-lang";
import Link from "next/link";
import { getWebDeps } from "@/lib/web/deps";
import { peekInvite } from "@/lib/web/accounts";
import { currentUser } from "@/lib/web/session";
import { acceptInviteAction } from "../actions";

export const generateMetadata = titled("Welkom", "Welcome");

/** A family invite. Opening the link changes nothing (link previews in WhatsApp also open it); the button does. */
export default async function Welcome({ searchParams }: { searchParams: Promise<{ t?: string; fout?: string }> }) {
  const { t = "", fout } = await searchParams;
  const lang = await pageLang();
  const say = sayIn(lang);
  const legal = legalPages(lang);
  const invite = await peekInvite(getWebDeps(), t);
  const me = await currentUser();

  if (!invite) {
    return (
      <div className="center-page">
        <h1>{say("Deze link werkt niet meer", "This link no longer works")}</h1>
        <p>{say("Een uitnodiging werkt 14 dagen en één keer. Vraag degene die hem stuurde om een nieuwe.", "An invitation works once, for 14 days. Ask the person who sent it for a new one.")}</p>
        <Link className="lbtn quiet" href="/app/inloggen">
          {say("Naar inloggen", "Go to sign in")}
        </Link>
      </div>
    );
  }

  const from = invite.inviterName ?? say("Uw familie", "Your family");
  return (
    <div className="center-page">
      <h1>{say("Hallo", "Hello")} {invite.name}!</h1>
      <p className="lapp-lede">{from} {say("heeft Lettie voor u geregeld.", "has set up Lettie for you.")}</p>
      <div className="lcard">
        <p>
          {say("Maak een foto van een brief of vreemd bericht. Lettie zegt in gewone taal wat u moet doen. Foto’s bewaren we niet. De AI die uw bericht leest, kan in de Verenigde Staten staan.", "Take a photo of a letter or a strange message. Lettie tells you in plain words what to do. We don’t keep photos. The AI that reads your message may be in the United States.")}
        </p>
        <form action={acceptInviteAction}>
          <input type="hidden" name="t" value={t} />
          {fout === "consent" && <p className="error">{say("Zet eerst een vinkje bij de voorwaarden.", "Tick the box for the terms first.")}</p>}
          {fout === "full" && <p className="error">{say("Dit gezin is al vol.", "This family is already full.")}</p>}
          {fout === "payer" && (
            <p className="error">
              {say("U betaalt nu voor een ander gezin. Zeg dat abonnement eerst op bij", "You are paying for another family. Cancel that plan first, under")}{" "}
              <Link href="/app/abonnement">{say("Abonnement", "Plan")}</Link>.
            </p>
          )}
          {fout === "invalid" && <p className="error">{say("Deze link werkt niet meer.", "This link no longer works.")}</p>}
          <label className="toggle">
            <input type="checkbox" name="share" value="1" />
            <span>
              <strong>{say("Mijn familie mag meekijken", "My family may look along")}</strong>
              {say(
                "Dan ziet uw familie uw herinneringen en waarschuwingen voor oplichting, en krijgt daar mail over. Uw brieven en antwoorden ziet niemand. U kunt dit later altijd uitzetten.",
                "Your family then sees your reminders and scam warnings, and gets email about them. Nobody sees your letters and answers. You can always turn this off later.",
              )}
            </span>
          </label>
          <label className="toggle">
            <input type="checkbox" name="agree" value="1" required />
            <span>
              {say("Ik ben 18 jaar of ouder, ga akkoord met de", "I am 18 or older, I agree to the")}{" "}
              <Link href={legal.terms}>{say("voorwaarden", "terms")}</Link> {say("en heb de", "and I have read the")}{" "}
              <Link href={legal.privacy}>{say("privacyverklaring", "privacy statement")}</Link>
              {say(" gelezen.", ".")}
            </span>
          </label>
          <label className="toggle">
            <input type="checkbox" name="relink" value="1" defaultChecked={!me} />
            <span>
              <strong>{from} {say("mag een nieuwe inloglink voor mij maken", "may make a new sign-in link for me")}</strong>
              {say(
                "Handig als u een nieuwe telefoon krijgt. Wie zo'n link gebruikt, komt in uw account. U kunt dit later uitzetten.",
                "Useful when you get a new phone. Whoever uses such a link gets into your account. You can turn this off later.",
              )}
            </span>
          </label>
          {me ? (
            <>
              <button className="lbtn wide" type="submit" name="join" value="me">
                {say("Toevoegen aan mijn account", "Add to my account")} ({me.name ?? me.email ?? say("ingelogd", "signed in")})
              </button>
              <button className="linkbtn" type="submit" name="join" value="new">
                {say(`Of: nieuw account voor ${invite.name} op dit toestel`, `Or: new account for ${invite.name} on this device`)}
              </button>
            </>
          ) : (
            <button className="lbtn wide" type="submit">
              {say("Beginnen", "Start")}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

export const instant = false;
