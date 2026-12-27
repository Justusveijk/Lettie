import { addressed } from "@/components/addressed";
import Link from "next/link";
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

      <ul className="llist">
        <li>
          <Link className="row" href="/app/abonnement">
            <span className="main">
              <span className="title">Abonnement</span>
            </span>
            <span className="chev">›</span>
          </Link>
        </li>
      </ul>

      <form action={settingsAction} className="lcard">
        <div className="field">
          <label htmlFor="name">Uw voornaam</label>
          <input id="name" name="name" type="text" maxLength={40} defaultValue={user.name ?? ""} autoComplete="given-name" />
        </div>
        <AddressChoice value={user.addressForm ?? "u"} />
        <label className="toggle">
          <input type="checkbox" name="share" value="1" defaultChecked={!!user.shareWithFamily} />
          <span>
            <strong>Mijn familie mag meekijken</strong>
            Alleen uw herinneringen en waarschuwingen voor oplichting. Uw familie krijgt daar mail over. Uw brieven en antwoorden
            ziet niemand.
          </span>
        </label>
        <label className="toggle">
          <input type="checkbox" name="keep" value="1" defaultChecked={user.keepAnswers !== false} />
          <span>
            <strong>Antwoorden bewaren</strong>
            Dan kunt u ze later teruglezen. Staat dit uit, dan wissen we elk antwoord na een dag en blijft alleen een korte
            samenvatting. Foto&apos;s bewaren we nooit.
          </span>
        </label>
        {helper && (
          <label className="toggle">
            <input type="checkbox" name="relink" value="1" defaultChecked={user.allowFamilyLink !== false} />
            <span>
              <strong><span data-verbatim>{memberLabel(helper)}</span> mag een nieuwe inloglink voor mij maken</strong>
              Handig bij een nieuwe telefoon. Wie de link gebruikt, komt in uw account. Zet u dit uit, dan wordt u op andere
              apparaten uitgelogd.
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
        <details className="lcard fold" id="beginscherm">
          <summary>Lettie op uw beginscherm</summary>
        <p>
          <strong>iPhone:</strong> tik in Safari onderaan op het deel-icoon (vierkantje met pijl omhoog), dan op ‘Zet op
          beginscherm’.
        </p>
        <p>
          <strong>Android:</strong> tik in Chrome rechtsboven op de drie puntjes, dan op ‘Toevoegen aan startscherm’ of ‘App
          installeren’.
        </p>
        </details>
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

      <details className="lcard fold" id="wissen" open={!!wis} style={{ marginTop: "2rem" }}>
        <summary>Alles wissen</summary>
      <form action={deleteAccountAction}>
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
      </details>
      <p className="hint">
        Vragen? Mail <a href={`mailto:${site.email}`}>{site.email}</a>.
      </p>
    </>,
  );
}

export const instant = false;
