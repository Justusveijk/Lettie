import Link from "next/link";
import { countryOf } from "@/lib/countries";
import { formOf, legalPages, sayIn } from "@/lib/lang";
import { titled } from "@/lib/web/page-lang";
import { addressed } from "@/components/addressed";
import { AddressChoice } from "../_components/address-choice";
import { CountryField } from "../_components/country-field";
import { TimeZoneField } from "../_components/time-zone-field";
import { APP_STORES, appStoreOf } from "@/lib/app-stores";
import { inPhoneApp } from "@/lib/web/native";
import { getWebDeps } from "@/lib/web/deps";
import { isPayer } from "@/lib/seats";
import { memberLabel } from "@/lib/web/family";
import { requireUser } from "@/lib/web/session";
import { site } from "@/lib/site";
import { BackLink } from "../_components/back-link";
import { deleteAccountAction, logoutAction, settingsAction, signOutElsewhereAction } from "../actions";

export const generateMetadata = titled("Instellingen", "Settings");

export default async function Settings({ searchParams }: { searchParams: Promise<{ opgeslagen?: string; wis?: string; elders?: string }> }) {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const app = await inPhoneApp();
  const family = user.familyId ? await getWebDeps().store.getFamily(user.familyId) : null;
  const appStore = appStoreOf(family);
  const paysStore = appStore && family!.status !== "cancelled" && isPayer(family!, user) ? APP_STORES[appStore] : null;
  const { opgeslagen, wis, elders } = await searchParams;
  // Only the person who set this account up can ever make a sign-in link for it.
  const helper = user.managedByFamily && user.familyLinkBy ? await getWebDeps().store.getUser(user.familyLinkBy) : null;

  return addressed(
    formOf(user),
    <>
      <BackLink href="/app/alles">{say("Alles", "All")}</BackLink>
      <h1>{say("Instellingen", "Settings")}</h1>
      {opgeslagen && <p className="ok">{say("Opgeslagen.", "Saved.")}</p>}

      <form action={settingsAction} className="lcard">
        <div className="field">
          <label htmlFor="name">{say("Uw voornaam", "Your first name")}</label>
          <input id="name" name="name" type="text" maxLength={40} defaultValue={user.name ?? ""} autoComplete="given-name" />
        </div>
        <fieldset className="address-choice" data-verbatim>
          <legend>{say("Taal", "Language")}</legend>
          <label className="toggle">
            <input type="radio" name="lang" value="nl" defaultChecked={user.lang === "nl"} />
            <span lang="nl">Nederlands</span>
          </label>
          <label className="toggle">
            <input type="radio" name="lang" value="en" defaultChecked={user.lang === "en"} />
            <span lang="en">English</span>
          </label>
        </fieldset>
        <CountryField lang={user.lang} value={countryOf(user)} form={formOf(user)} />
        <TimeZoneField />
        {user.lang === "nl" && <AddressChoice value={user.addressForm ?? "u"} />}
        <label className="toggle">
          <input type="checkbox" name="share" value="1" defaultChecked={!!user.shareWithFamily} />
          <span>
            <strong>{say("Mijn familie mag meekijken", "My family may look along")}</strong>
            {say(
              "Alleen uw herinneringen en waarschuwingen voor oplichting. Uw familie krijgt daar mail over. Uw brieven en antwoorden ziet niemand.",
              "Only your reminders and scam warnings. Your family gets email about them. Nobody sees your letters and answers.",
            )}
          </span>
        </label>
        <label className="toggle">
          <input type="checkbox" name="keep" value="1" defaultChecked={user.keepAnswers !== false} />
          <span>
            <strong>{say("Antwoorden bewaren", "Keep answers")}</strong>
            {say(
              "Dan kunt u ze later teruglezen. Staat dit uit, dan wissen we elk antwoord na een dag en blijft alleen een korte samenvatting. Foto's bewaren we nooit.",
              "Then you can read them again later. If this is off, we delete each answer after a day and only keep a short summary. We never keep photos.",
            )}
          </span>
        </label>
        {helper && (
          <label className="toggle">
            <input type="checkbox" name="relink" value="1" defaultChecked={user.allowFamilyLink !== false} />
            <span>
              <strong><span data-verbatim>{memberLabel(helper, user.lang)}</span> {say("mag een nieuwe inloglink voor mij maken", "may make a new sign-in link for me")}</strong>
              {say(
                "Handig bij een nieuwe telefoon. Wie de link gebruikt, komt in uw account. Zet u dit uit, dan wordt u op andere apparaten uitgelogd.",
                "Useful with a new phone. Whoever uses the link gets into your account. If you turn this off, you are signed out on other devices.",
              )}
            </span>
          </label>
        )}
        <label className="toggle">
          <input type="checkbox" name="reminders" value="1" defaultChecked={!user.remindersOff} />
          <span>
            <strong>{say("Mails van Lettie", "Emails from Lettie")}</strong>
            {user.email ? say(`Herinneringen, uw maandoverzicht en berichten over uw familie, naar ${user.email}.`, `Reminders, your monthly overview and news about your family, to ${user.email}.`) : say("U heeft geen e-mailadres bij Lettie; u ziet herinneringen in de app.", "Lettie has no email address for you; you see reminders in the app.")}
          </span>
        </label>
        <button className="lbtn wide" type="submit">
          {say("Opslaan", "Save")}
        </button>
      </form>

      {!app && (
        <details className="lcard fold" id="beginscherm">
          <summary>{say("Lettie op uw beginscherm", "Lettie on your home screen")}</summary>
        <p>
          <strong>iPhone:</strong>{" "}
          {say(
            "tik in Safari onderaan op het deel-icoon (vierkantje met pijl omhoog), dan op ‘Zet op beginscherm’.",
            "in Safari, tap the share icon at the bottom (a square with an arrow up), then ‘Add to Home Screen’.",
          )}
        </p>
        <p>
          <strong>Android:</strong>{" "}
          {say(
            "tik in Chrome rechtsboven op de drie puntjes, dan op ‘Toevoegen aan startscherm’ of ‘App installeren’.",
            "in Chrome, tap the three dots at the top right, then ‘Add to Home screen’ or ‘Install app’.",
          )}
        </p>
        </details>
      )}

      <h2 id="uitloggen">{say("Uitloggen", "Sign out")}</h2>
      {elders && <p className="ok">{say("U bent op alle andere apparaten uitgelogd.", "You are signed out on all other devices.")}</p>}
      <form action={logoutAction}>
        <button className="lbtn quiet wide" type="submit">
          {say("Uitloggen op deze telefoon", "Sign out on this phone")}
        </button>
      </form>
      <form action={signOutElsewhereAction} style={{ marginTop: "0.75rem" }}>
        <button className="linkbtn" type="submit">
          {say("Op alle andere apparaten uitloggen", "Sign out on all other devices")}
        </button>
      </form>

      <details className="lcard fold" id="wissen" open={!!wis} style={{ marginTop: "2rem" }}>
        <summary>{say("Alles wissen", "Delete everything")}</summary>
      <form action={deleteAccountAction}>
        <p>
          {say(
            "Hiermee wist u uw account, alles wat u vroeg en uw herinneringen. Dit kan niet ongedaan worden.",
            "This deletes your account, everything you asked and your reminders. It can’t be undone.",
          )}{" "}
          {paysStore ? (
            <>
              <strong>{say(`Uw abonnement loopt via ${paysStore.company} en stopt hiermee niet.`, `Your plan runs through ${paysStore.company} and doesn’t stop with this.`)}</strong>{" "}
              <a href={paysStore.subscriptionsUrl}>{say("Stop het eerst bij", "Cancel it first at")} {paysStore.company}</a>.
            </>
          ) : (
            say("Betaalt u het gezinsabonnement? Zeg dat dan eerst op.", "Do you pay for the family plan? Cancel that first.")
          )}
        </p>
        {wis && <p className="error">{say("Typ WIS ALLES om te bevestigen.", "Type DELETE ALL to confirm.")}</p>}
        <div className="field">
          <label htmlFor="confirm">{say("Typ WIS ALLES om te bevestigen", "Type DELETE ALL to confirm")}</label>
          <input id="confirm" name="confirm" type="text" autoComplete="off" />
        </div>
        <button className="lbtn danger wide" type="submit">
          {say("Alles wissen", "Delete everything")}
        </button>
      </form>
      </details>
      <p className="hint">
        {say("Vragen? Mail", "Questions? Email")} <a href={`mailto:${site.email}`}>{site.email}</a>.
      </p>
      <p className="hint">
        <Link href={legalPages(user.lang).terms}>{say("Voorwaarden", "Terms")}</Link> ·{" "}
        <Link href={legalPages(user.lang).privacy}>{say("Privacyverklaring", "Privacy statement")}</Link>
      </p>
    </>,
  );
}

export const instant = false;
