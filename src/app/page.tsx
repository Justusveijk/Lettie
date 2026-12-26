import Link from "next/link";
import { Footer, Header } from "@/components/chrome";
import { config } from "@/lib/config";
import { site } from "@/lib/site";

export default function Home() {
  const free = config.freeChecks;
  return (
    <>
      <Header />
      <main>
        <section className="hero">
          <div className="wrap">
            <div>
              <h1>
                Twijfelt u over een brief of bericht? Laat het Lettie <mark>even zien.</mark>
              </h1>
              <p className="lede">
                Stuur {config.whatsappReady ? "via WhatsApp " : ""}een foto van een brief of een vreemd bericht. Lettie legt in gewone taal uit wat het is,
                wat u moet doen en wanneer. En ze zegt het eerlijk als iets op oplichting lijkt.
              </p>
              <div className="actions">
                <a className="btn" href={site.startHref}>
                  Stuur Lettie een bericht
                </a>
                <Link className="btn secondary" href="/betalen">
                  Regel het voor uw ouder
                </Link>
              </div>
              <p className="small">
                De eerste {free} vragen gratis, per gezin. Meer nodig? {site.priceNl} per maand voor een gezin van {config.familySeats}.{" "}
                {config.whatsappReady ? "Geen app nodig." : "U hoeft niets te installeren."}
              </p>
            </div>

            <div className="demo" aria-label="Voorbeeld: een brief en het antwoord van Lettie">
              <div className="letter" aria-hidden="true">
                <div className="head">Gemeente · Aanslagbiljet gemeentelijke belastingen</div>
                <p>
                  Krachtens de Verordening afvalstoffenheffing wordt u hierbij een aanslag opgelegd ten bedrage van € 389,00.
                </p>
                <p>
                  <mark>Het verschuldigde bedrag dient uiterlijk 28 februari te zijn bijgeschreven</mark>, tenzij u gebruikmaakt
                  van automatische incasso.
                </p>
                <p>Tegen deze aanslag kunt u binnen zes weken na dagtekening bezwaar aantekenen.</p>
              </div>
              <div className="bubble">
                <span className="who">Lettie</span>
                Dit is de rekening van de gemeente voor het ophalen van uw afval: € 389.{" "}
                <strong>Betaal dit vóór 28 februari</strong>, of laat het in termijnen afschrijven. Klopt het bedrag niet? Dan
                kunt u tot 11 februari bezwaar maken.
                <br />
                Zal ik u een paar dagen van tevoren herinneren?
              </div>
            </div>
          </div>
        </section>

        <section className="section" aria-labelledby="cijfers">
          <div className="wrap">
            <h2 id="cijfers">Oplichting kan iedereen overkomen</h2>
            <div className="figures">
              <div className="figure">
                <div className="people" aria-hidden="true">
                  {Array.from({ length: 10 }, (_, i) => (
                    <Person key={i} lit={i === 7} />
                  ))}
                </div>
                <span className="big">1 op de 10</span>
                <p className="line">
                  Nederlanders werd in 2025 online <mark>opgelicht of bedrogen.</mark>
                </p>
                <p className="src">Bron: CBS, Veiligheidsmonitor 2025 (10,3% van de 15-plussers, online oplichting en fraude)</p>
              </div>
              <div className="figure navy">
                <span className="big">€68,5 miljoen</span>
                <p className="line">
                  raakten mensen in 2025 kwijt aan oplichters. <mark>En dat is alleen wat gemeld is.</mark>
                </p>
                <div className="inner">
                  <strong>15.116</strong>
                  mensen verloren geld
                </div>
                <p className="src">Bron: Fraudehelpdesk, Terugblik 2025</p>
              </div>
            </div>
          </div>
        </section>

        <section className="band">
          <div className="wrap">
            <h2>Waar Lettie bij helpt</h2>
            <div className="uses">
              <div>
                <h3>Brieven uitleggen</h3>
                <p>
                  Van de Belastingdienst, de gemeente, het CJIB, uw zorgverzekeraar of de energiemaatschappij, en in
                  Vlaanderen van de FOD Financiën of uw ziekenfonds. Wat staat er, wat moet u doen, en vóór wanneer.
                </p>
              </div>
              <div>
                <h3>Oplichting herkennen</h3>
                <p>
                  Een sms van ‘de bank’, een betaalverzoek van ‘uw kind met een nieuw nummer’, een pakketje met
                  verzendkosten. Lettie wijst de waarschuwingstekens aan en zegt wat u nu doet.
                </p>
              </div>
              <div>
                <h3>Op tijd herinnerd worden</h3>
                <p>
                  Staat er een datum in de brief? Met één tik krijgt u een paar dagen van tevoren een herinnering
                  {config.whatsappReady ? " via WhatsApp. Elke maand krijgt u een kort overzicht." : " per e-mail en in de app. Elke maand krijgt u een kort overzicht."}
                </p>
              </div>
              <div>
                <h3>Brieven laten schrijven</h3>
                <p>Een antwoord, een bezwaar of een opzegbrief: Lettie schrijft het, u vult uw naam in en verstuurt het.</p>
              </div>
              <div>
                <h3>Vaste lasten nakijken</h3>
                <p>
                  Stuur een bankafschrift of rekening. Lettie zet op een rij wat u elke maand betaalt en wat u kunt opzeggen.
                </p>
              </div>
              <div>
                <h3>Webwinkels checken</h3>
                <p>Een aanbieding op Instagram of Facebook? Lettie zoekt uit wat andere kopers zeggen en hoe oud de winkel is.</p>
              </div>
              <div>
                <h3>Bonnen en garanties</h3>
                <p>Stuur een kassabon: Lettie bewaart de gegevens en waarschuwt u voordat de garantie afloopt.</p>
              </div>
              <div>
                <h3>Hulp met uw telefoon</h3>
                <p>Lukt iets niet op uw telefoon of computer? Stuur een foto van het scherm en krijg het stap voor stap uitgelegd.</p>
              </div>
              <div>
                <h3>Familie op de hoogte</h3>
                <p>
                  Als u dat wilt, krijgt uw familie een seintje als u een oplichtingsbericht kreeg. Wat erin stond, blijft van
                  u.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="hoe">
          <div className="wrap split">
            <div>
              <h2>Zo werkt het</h2>
              <ol className="steps">
                <li>
                  <span>
                    {config.whatsappReady ? (
                      <>
                        Sla het nummer van Lettie op: <strong>{site.waDisplay}</strong>, of tik op de knop bovenaan.
                      </>
                    ) : (
                      "Tik op ‘Stuur Lettie een bericht’ en log in met uw e-mailadres."
                    )}
                  </span>
                </li>
                <li>
                  <span>Maak een foto van de brief, stuur een screenshot, of {config.whatsappReady ? "spreek uw vraag in" : "typ uw vraag"}.</span>
                </li>
                <li>
                  <span>Binnen een minuut krijgt u één duidelijk antwoord terug.</span>
                </li>
              </ol>
            </div>
            <div className="trust">
              <h3>Uw post blijft van u</h3>
              <p>
                Lettie leest uw bericht alleen om u te antwoorden. Foto’s worden niet bewaard. Wat Lettie wel bewaart,
                staat in Europa. De AI die uw bericht leest, kan in de Verenigde Staten staan. Uw gegevens worden niet gebruikt
                om AI te trainen en zijn beschermd door de AVG.
              </p>
              <p>
                {config.whatsappReady ? (
                  <>
                    Stuur <strong>WIS ALLES</strong>
                  </>
                ) : (
                  <>
                    Kies <strong>Alles wissen</strong> bij Instellingen
                  </>
                )}{" "}
                en alles wat Lettie over u weet, is weg.
              </p>
              <p>Lettie geeft uitleg, geen juridisch of financieel advies. Bij grote zaken wijst ze u de weg naar hulp.</p>
            </div>
          </div>
        </section>

        <section className="band" id="prijs">
          <div className="wrap split">
            <div>
              <h2>Eén prijs voor het hele gezin</h2>
              <p>
                Gratis zijn de eerste {free} vragen (samen met uw gezin), en hulp als u al bent opgelicht is altijd gratis. Elke betaalde functie (herinneringen,
                winkelcheck, brieven schrijven, vaste lasten, bonnen) mag u één keer gratis proberen. Bevalt het, dan neemt u het gezinsabonnement. Uw zoon, dochter of kleinkind kan
                het ook voor u regelen: zij betalen,{" "}
                {config.whatsappReady
                  ? "u krijgt een linkje of een kaartje met een QR-code, en u stuurt één berichtje om te beginnen."
                  : "en u krijgt een linkje waarmee u meteen kunt beginnen."}
              </p>
              <p>
                <Link href="/betalen">Betalen voor uw ouder</Link>
              </p>
            </div>
            <div className="price">
              <div className="amount">{site.priceNl}</div>
              <div>per maand, of {site.priceYearNl} per jaar</div>
              <ul>
                <li>Onbeperkt brieven, berichten en vragen</li>
                <li>Herinneringen voor betaaldata</li>
                <li>Webwinkels en aanbiedingen laten checken</li>
                <li>Antwoorden, bezwaren en opzegbrieven schrijven</li>
                <li>Vaste lasten, bonnen en garanties</li>
                <li>Maandoverzicht en seintje aan de familie</li>
                <li>
                  Voor {config.familySeats} mensen. Extra persoon: {site.extraNl} per maand
                </li>
                <li>Per maand betalen? Dan elke maand opzegbaar</li>
                <li>Betalen met iDEAL, daarna automatische incasso</li>
              </ul>
              <a className="btn" href={site.startHref}>
                Probeer het gratis
              </a>
            </div>
          </div>
        </section>

        <section className="section">
          <div className="wrap">
            <h2>Vragen</h2>
            <details>
              <summary>Is Lettie een mens?</summary>
              <p>
                Nee. Lettie is een computerprogramma dat brieven leest met kunstmatige intelligentie (AI). Daarom kan ze dag
                en nacht antwoorden. Twijfelt u aan een antwoord, bel dan zelf de afzender via het nummer op hun officiële
                website.
              </p>
            </details>
            <details>
              <summary>Kan Lettie zeggen dat een bericht veilig is?</summary>
              <p>
                Nee, en dat zal ze ook nooit zeggen. Ze zegt ‘tekenen van oplichting gevonden’, ‘wees voorzichtig’ of ‘geen
                waarschuwingstekens gevonden’. Bel bij twijfel altijd zelf het nummer van uw bankpas of afschrift.
              </p>
            </details>
            <details>
              <summary>Werkt het ook in België?</summary>
              <p>Ja, ook in België kunt u Lettie gewoon gebruiken. Belgische brieven leert ze nog beter kennen.</p>
            </details>
            <details>
              <summary>Hoe zeg ik op?</summary>
              <p>
                {config.whatsappReady ? (
                  <>
                    Stuur <strong>OPZEGGEN</strong> naar Lettie. U krijgt een link waarmee u met één klik opzegt.
                  </>
                ) : (
                  <>
                    Ga in de app naar <strong>Abonnement</strong> en kies opzeggen.
                  </>
                )}{" "}
                Daarna wordt er niets meer afgeschreven.
              </p>
            </details>
            <details>
              <summary>Wie zit erachter?</summary>
              <p>
                Lettie is gemaakt in Nederland door {site.company}. Mail gerust naar{" "}
                <a href={`mailto:${site.email}`}>{site.email}</a>.
              </p>
            </details>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

/** One person in the "1 op de 10" row; the lit one is drawn in the highlighter colour. */
function Person({ lit }: { lit: boolean }) {
  return (
    <svg viewBox="0 0 40 46">
      <circle cx="20" cy="10" r="9" fill={lit ? "#e4ff3a" : "#16214f"} stroke="#16214f" strokeWidth={lit ? 2.5 : 0} />
      <path
        d="M4 44V32a12 12 0 0 1 12-12h8a12 12 0 0 1 12 12v12z"
        fill={lit ? "#e4ff3a" : "#16214f"}
        stroke="#16214f"
        strokeWidth={lit ? 2.5 : 0}
        strokeLinejoin="round"
      />
    </svg>
  );
}
