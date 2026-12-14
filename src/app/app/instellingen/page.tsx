import { requireUser } from "@/lib/web/session";
import { site } from "@/lib/site";
import { deleteAccountAction, logoutAction, settingsAction } from "../actions";

export const metadata = { title: "Instellingen" };

export default async function Settings({ searchParams }: { searchParams: Promise<{ welkom?: string; opgeslagen?: string; wis?: string }> }) {
  const user = await requireUser();
  const { welkom, opgeslagen, wis } = await searchParams;

  return (
    <>
      <h1>{welkom ? "Fijn dat u er bent" : "Instellingen"}</h1>
      {welkom && <p className="lapp-lede">Hoe mag Lettie u noemen?</p>}
      {opgeslagen && <p className="ok">Opgeslagen.</p>}

      <form action={settingsAction} className="lcard">
        {welkom && <input type="hidden" name="welkom" value="1" />}
        <div className="field">
          <label htmlFor="name">Uw voornaam</label>
          <input id="name" name="name" type="text" maxLength={40} defaultValue={user.name ?? ""} autoComplete="given-name" />
          <p className="hint">Zo ziet uw familie u ook in de app.</p>
        </div>
        <label className="toggle">
          <input type="checkbox" name="share" value="1" defaultChecked={!!user.shareWithFamily} />
          <span>
            <strong>Mijn familie mag meekijken</strong>
            Uw familie ziet uw herinneringen en waarschuwingen voor oplichting, en krijgt een mail bij een herinnering. Uw brieven en
            antwoorden ziet niemand.
          </span>
        </label>
        {!welkom && (
          <label className="toggle">
            <input type="checkbox" name="keep" value="1" defaultChecked={user.keepAnswers !== false} />
            <span>
              <strong>Antwoorden bewaren</strong>
              Dan kunt u een antwoord later teruglezen en er meer over vragen. Staat dit uit, dan wissen we het antwoord na een
              dag en houden we alleen een korte samenvatting. Uw foto&apos;s bewaren we nooit.
            </span>
          </label>
        )}
        {!welkom && user.managedByFamily && (
          <label className="toggle">
            <input type="checkbox" name="relink" value="1" defaultChecked={user.allowFamilyLink !== false} />
            <span>
              <strong>Familie mag een nieuwe inloglink voor mij maken</strong>
              Handig als u een nieuwe telefoon heeft. Wie zo&apos;n link gebruikt, komt in uw account.
            </span>
          </label>
        )}
        <label className="toggle">
          <input type="checkbox" name="reminders" value="1" defaultChecked={!user.remindersOff} />
          <span>
            <strong>Herinneringen per mail</strong>
            {user.email ? `Naar ${user.email}.` : "U heeft geen e-mailadres bij Lettie; u ziet herinneringen in de app."}
          </span>
        </label>
        <button className="lbtn wide" type="submit">
          {welkom ? "Verder" : "Opslaan"}
        </button>
      </form>

      {!welkom && (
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

          <h2>Uitloggen</h2>
          <form action={logoutAction}>
            <button className="lbtn quiet wide" type="submit">
              Uitloggen op deze telefoon
            </button>
          </form>

          <h2 id="wissen">Alles wissen</h2>
          <form action={deleteAccountAction} className="lcard">
            <p>
              Hiermee wist u uw account, alles wat u vroeg en uw herinneringen. Dit kan niet ongedaan worden. Betaalt u het
              gezinsabonnement? Zeg dat dan eerst op.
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
        </>
      )}
    </>
  );
}

export const instant = false;
