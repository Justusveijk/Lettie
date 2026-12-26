import { addressed } from "@/components/addressed";
import { AddressChoice } from "../_components/address-choice";
import { APP_STORES, appStoreOf } from "@/lib/app-stores";
import { inPhoneApp } from "@/lib/web/native";
import { getWebDeps } from "@/lib/web/deps";
import { isPayer } from "@/lib/seats";
import { memberLabel } from "@/lib/web/family";
import { requireUser } from "@/lib/web/session";
import { site } from "@/lib/site";
import { deleteAccountAction, logoutAction, settingsAction, signOutElsewhereAction } from "../actions";

export const metadata = { title: "Instellingen" };

export default async function Settings({ searchParams }: { searchParams: Promise<{ opgeslagen?: string; wis?: string; elders?: string }> }) {
  const user = await requireUser();
  const app = await inPhoneApp();
  const family = user.familyId ? await getWebDeps().store.getFamily(user.familyId) : null;
  const appStore = appStoreOf(family);
  const paysStore = appStore && family!.status !== "cancelled" && isPayer(family!, user) ? APP_STORES[appStore] : null;
  const { opgeslagen, wis, elders } = await searchParams;
  // Only the person who set this account up can ever make a sign-in link for it.
  const helper = user.managedByFamily && user.familyLinkBy ? await getWebDeps().store.getUser(user.familyLinkBy) : null;

  return addressed(
    user.addressForm,
    <>
      <h1>Instellingen</h1>
      {opgeslagen && <p className="ok">Opgeslagen.</p>}

      <form action={settingsAction} className="lcard">
        <div className="field">
          <label htmlFor="name">Uw voornaam</label>
          <input id="name" name="name" type="text" maxLength={40} defaultValue={user.name ?? ""} autoComplete="given-name" />
          <p className="hint">Zo ziet uw familie u ook in de app.</p>
        </div>
        <AddressChoice value={user.addressForm ?? "u"} />
        <label className="toggle">
          <input type="checkbox" name="share" value="1" defaultChecked={!!user.shareWithFamily} />
          <span>
            <strong>Mijn familie mag meekijken</strong>
            Uw familie ziet uw herinneringen en waarschuwingen voor oplichting, en krijgt een mail bij een herinnering of bij een
            oplichtingsbericht. Uw brieven en antwoorden ziet niemand.
          </span>
        </label>
        <label className="toggle">
          <input type="checkbox" name="keep" value="1" defaultChecked={user.keepAnswers !== false} />
          <span>
            <strong>Antwoorden bewaren</strong>
            Dan kunt u een antwoord later teruglezen en er meer over vragen. Staat dit uit, dan wissen we het antwoord na een dag
            en houden we alleen een korte samenvatting. Uw foto&apos;s bewaren we nooit.
          </span>
        </label>
        {helper && (
          <label className="toggle">
            <input type="checkbox" name="relink" value="1" defaultChecked={user.allowFamilyLink !== false} />
            <span>
              <strong><span data-verbatim>{memberLabel(helper)}</span> mag een nieuwe inloglink voor mij maken</strong>
              Handig als u een nieuwe telefoon heeft. Wie zo&apos;n link gebruikt, komt in uw account. Zet u dit uit, dan
              wordt u op andere apparaten uitgelogd.
            </span>
          </label>
        )}
        <label className="toggle">
          <input type="checkbox" name="reminders" value="1" defaultChecked={!user.remindersOff} />
          <span>
            <strong>Mails van Lettie</strong>
            {user.email ? `Herinneringen, uw maandoverzicht en berichten over uw familie, naar ${user.email}.` : "U heeft geen e-mailadres bij Lettie; u ziet herinneringen in de app."}
          </span>
        </label>
        <button className="lbtn wide" type="submit">
          Opslaan
        </button>
      </form>

      {!app && (
        <>
      <h2 id="beginscherm">Lettie op uw beginscherm</h2>
      <div className="lcard">
        <p>
          <strong>iPhone:</strong> tik in Safari onderaan op het deel-icoon (vierkantje met pijl omhoog), dan op ‘Zet op
          beginscherm’.
        </p>
        <p>
          <strong>Android:</strong> tik in Chrome rechtsboven op de drie puntjes, dan op ‘Toevoegen aan startscherm’ of ‘App
          installeren’.
        </p>
      </div>
        </>
      )}

      <h2 id="uitloggen">Uitloggen</h2>
      {elders && <p className="ok">U bent op alle andere apparaten uitgelogd.</p>}
      <form action={logoutAction}>
        <button className="lbtn quiet wide" type="submit">
          Uitloggen op deze telefoon
        </button>
      </form>
      <form action={signOutElsewhereAction} style={{ marginTop: "0.75rem" }}>
        <button className="linkbtn" type="submit">
          Op alle andere apparaten uitloggen
        </button>
      </form>

      <h2 id="wissen">Alles wissen</h2>
      <form action={deleteAccountAction} className="lcard">
        <p>
          Hiermee wist u uw account, alles wat u vroeg en uw herinneringen. Dit kan niet ongedaan worden. {paysStore ? (
            <>
              <strong>Uw abonnement loopt via {paysStore.company} en stopt hiermee niet.</strong>{" "}
              <a href={paysStore.subscriptionsUrl}>Stop het eerst bij {paysStore.company}</a>.
            </>
          ) : (
            "Betaalt u het gezinsabonnement? Zeg dat dan eerst op."
          )}
        </p>
        {wis && <p className="error">Typ WIS ALLES om te bevestigen.</p>}
        <div className="field">
          <label htmlFor="confirm">Typ WIS ALLES om te bevestigen</label>
          <input id="confirm" name="confirm" type="text" autoComplete="off" />
        </div>
        <button className="lbtn danger wide" type="submit">
          Alles wissen
        </button>
      </form>
      <p className="hint">
        Vragen? Mail <a href={`mailto:${site.email}`}>{site.email}</a>.
      </p>
    </>,
  );
}

export const instant = false;
