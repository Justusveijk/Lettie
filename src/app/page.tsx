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
              <p className="lede">Maak een foto. Lettie zegt in gewone taal wat u moet doen.</p>
              <div className="actions">
                <a className="btn" href={site.startHref}>
                  Probeer het gratis
                </a>
                <Link className="btn secondary" href="/betalen">
                  Voor uw ouder regelen
                </Link>
              </div>
              <p className="small">
                {free} vragen gratis. Daarna {site.priceNl} per maand, voor {config.familySeats} mensen.
              </p>
            </div>

            <div className="demo" aria-label="Voorbeeld: een brief en het antwoord van Lettie">
              <div className="letter" aria-hidden="true">
                <div className="head">Gemeente · Aanslagbiljet</div>
                <p>
                  Krachtens de Verordening afvalstoffenheffing wordt u hierbij een aanslag opgelegd ten bedrage van € 389,00.{" "}
                  <mark>Het verschuldigde bedrag dient uiterlijk 28 februari te zijn bijgeschreven.</mark>
                </p>
              </div>
              <div className="bubble">
                <span className="who">Lettie</span>
                Dit is de rekening voor uw afval. <strong>Betaal € 389 vóór 28 februari.</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="band" id="hoe">
          <div className="wrap">
            <h2>Zo werkt het</h2>
            <ol className="steps">
              <li>
                <span>Maak een foto van de brief of het bericht.</span>
              </li>
              <li>
                <span>
                  {config.whatsappReady ? (
                    <>
                      Stuur die via WhatsApp naar <strong>{site.waDisplay}</strong>.
                    </>
                  ) : (
                    "Lettie leest mee."
                  )}
                </span>
              </li>
              <li>
                <span>U leest wat het is en wat u moet doen.</span>
              </li>
            </ol>
          </div>
        </section>

        <section className="section">
          <div className="wrap">
            <h2>Waar Lettie bij helpt</h2>
            <div className="uses">
              <div>
                <h3>Brieven uitleggen</h3>
                <p>Van de Belastingdienst, de gemeente of uw zorgverzekeraar.</p>
              </div>
              <div>
                <h3>Oplichting herkennen</h3>
                <p>Een vreemde sms, mail of webwinkel? Lettie kijkt mee.</p>
              </div>
              <div>
                <h3>Op tijd herinneren</h3>
                <p>Zo vergeet u geen datum of rekening.</p>
              </div>
            </div>
            <details className="more">
              <summary>Wat kan Lettie nog meer?</summary>
              <ul>
                <li>Een brief voor u schrijven</li>
                <li>Uw vaste lasten nakijken</li>
                <li>Bonnen en garanties bewaren</li>
                <li>Elke maand een kort overzicht</li>
                <li>Helpen met uw telefoon</li>
                <li>Uw familie een seintje geven, als u dat wilt</li>
              </ul>
            </details>
          </div>
        </section>

        <section className="band" aria-labelledby="cijfers">
          <div className="wrap">
            <h2 id="cijfers">Het kan iedereen overkomen</h2>
            <div className="figures">
              <div className="figure soft">
                <div className="people" aria-hidden="true">
                  {Array.from({ length: 10 }, (_, i) => (
                    <Person key={i} lit={i === 7} />
                  ))}
                </div>
                <span className="big">1 op de 10</span>
                <p className="line">
                  Nederlanders werd in 2025 online <mark>opgelicht of bedrogen.</mark>
                </p>
                <p className="src">Bron: CBS, Veiligheidsmonitor 2025</p>
              </div>
              <div className="figure navy">
                <span className="big">€68,5 miljoen</span>
                <p className="line">raakten mensen in 2025 kwijt aan oplichters.</p>
                <p className="src">Bron: Fraudehelpdesk, Terugblik 2025</p>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="prijs">
          <div className="wrap split">
            <div className="price">
              <h2>Voor het hele gezin</h2>
              <div className="amount">{site.priceNl}</div>
              <div>per maand, of {site.priceYearNl} per jaar</div>
              <ul>
                <li>Zoveel vragen als u wilt</li>
                <li>
                  Voor {config.familySeats} mensen. Extra persoon: {site.extraNl} per maand
                </li>
                <li>Per maand betalen? Dan elke maand opzegbaar</li>
              </ul>
              <a className="btn" href={site.startHref}>
                Eerst {free} vragen gratis
              </a>
              <p className="after">
                <Link href="/betalen">Betalen voor uw ouder</Link>
              </p>
            </div>
            <div className="trust">
              <h2>Uw post blijft van u</h2>
              <ul>
                <li>Foto’s bewaren we niet.</li>
                <li>Wat Lettie bewaart, staat in Europa. De AI die uw bericht leest, kan in de Verenigde Staten staan.</li>
                <li>We trainen er geen AI mee.</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="band">
          <div className="wrap">
            <h2>Vragen</h2>
            <details>
              <summary>Is Lettie een mens?</summary>
              <p>
                Nee, Lettie is een computerprogramma (AI). Ze kan zich vergissen. Twijfelt u? Bel de afzender zelf, met het
                nummer van hun officiële website.
              </p>
            </details>
            <details>
              <summary>Weet Lettie zeker of iets veilig is?</summary>
              <p>
                Nee. Lettie zegt alleen of ze tekenen van oplichting ziet. Bel bij twijfel zelf het nummer op uw bankpas of
                afschrift.
              </p>
            </details>
            <details>
              <summary>Geeft Lettie juridisch advies?</summary>
              <p>Nee, Lettie geeft uitleg. Bij grote zaken wijst ze u de weg naar hulp.</p>
            </details>
            <details>
              <summary>Ik ben al opgelicht. Wat nu?</summary>
              <p>Bel direct uw bank. Vertel het daarna aan Lettie. Die hulp is altijd gratis.</p>
            </details>
            <details>
              <summary>Werkt het ook in België?</summary>
              <p>Ja. Belgische brieven leert Lettie nog beter kennen.</p>
            </details>
            <details>
              <summary>Hoe zeg ik op, of wis ik alles?</summary>
              <p>
                {config.whatsappReady
                  ? "Stuur OPZEGGEN of WIS ALLES naar Lettie. Het kan ook in de app."
                  : "Log in. Opzeggen doet u onder Alles, bij Abonnement. Alles wissen doet u bij Instellingen."}
              </p>
            </details>
            <details>
              <summary>Wie zit erachter?</summary>
              <p>
                {site.company}, uit Nederland. Mail gerust naar <a href={`mailto:${site.email}`}>{site.email}</a>.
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
