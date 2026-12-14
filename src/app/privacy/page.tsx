import { Footer, Header } from "@/components/chrome";
import { config } from "@/lib/config";
import { site } from "@/lib/site";

export const metadata = { title: "Privacyverklaring – Vraag Lettie" };

// CONCEPT: laat een jurist dit lezen voor de lancering (staat in het lanceringsplan).
export default function Privacy() {
  return (
    <>
      <Header />
      <main className="page">
        <div className="wrap prose">
          <h1>Privacyverklaring</h1>
          <p className="notice">Concept, versie december 2026. Nog niet juridisch gecontroleerd.</p>

          <p>
            Vraag Lettie is een dienst van {site.company}, {site.address}, KvK {site.kvk}. Wij zijn de
            verwerkingsverantwoordelijke voor uw gegevens. Vragen? Mail <a href={`mailto:${site.email}`}>{site.email}</a>.
          </p>

          <h2>In het kort</h2>
          <ul>
            <li>Wij lezen uw bericht alleen om u te antwoorden, en pas nadat u akkoord heeft gegeven.</li>
            <li>Foto’s, PDF’s en spraakberichten bewaren wij niet. Wij halen ze op bij WhatsApp, lezen ze en gooien ze weg.</li>
            <li>Wij bewaren een korte samenvatting per vraag (zonder BSN), eventuele herinneringen en uw telefoonnummer.</li>
            <li>Uw gegevens worden niet gebruikt om AI te trainen.</li>
            <li>Stuur WIS ALLES en wij wissen alles direct.</li>
          </ul>

          <h2>Welke gegevens en waarom</h2>
          <ul>
            <li>
              <strong>Telefoonnummer en WhatsApp-naam</strong>: om u te kunnen antwoorden. Grondslag: uitvoering van de
              overeenkomst.
            </li>
            <li>
              <strong>De inhoud van uw bericht</strong> (foto, tekst, spraak): alleen om het antwoord te maken. Dit kan
              gevoelige informatie bevatten, zoals gezondheidsgegevens of een BSN. Wij vragen daarom vooraf uw uitdrukkelijke
              toestemming. Wij slaan geen BSN op en herhalen het niet in antwoorden.
            </li>
            <li>
              <strong>Samenvatting, datum en herinnering</strong>: zodat Lettie u op tijd kan herinneren.
            </li>
            <li>
              <strong>Teller van gratis vragen en abonnement</strong>: om de dienst te kunnen leveren en te laten betalen.
            </li>
            <li>
              <strong>Betaalgegevens</strong>: die verwerkt Mollie (of Stripe voor betalingen uit de VS). Zij zijn daarvoor zelf
              verantwoordelijk. Wij zien alleen of u betaald heeft.
            </li>
          </ul>

          <h2>Hoe lang</h2>
          <ul>
            <li>Foto’s, PDF’s en spraak: niet bewaard.</li>
            <li>Technische berichtgegevens (zoals berichtnummers): maximaal {config.retentionDays} dagen.</li>
            <li>Samenvattingen, herinneringen en uw nummer: zolang u Lettie gebruikt, of tot u WIS ALLES stuurt.</li>
            <li>Facturen: 7 jaar, omdat de wet dat vraagt.</li>
          </ul>

          <h2>Wie helpen ons (verwerkers)</h2>
          <ul>
            <li>Meta (WhatsApp Business Platform): het versturen en ontvangen van berichten.</li>
            <li>Anthropic (Claude): het lezen en uitleggen van uw bericht. Anthropic traint niet op deze gegevens.</li>
            <li>Supabase (database, servers in Frankfurt) en Vercel (website en server, regio Frankfurt).</li>
            <li>Een spraak-naar-tekstdienst, als u spraakberichten stuurt.</li>
          </ul>
          <p>
            Meta en Anthropic kunnen gegevens in de Verenigde Staten verwerken. Dat gebeurt onder het EU-VS Data Privacy
            Framework of de standaardcontractbepalingen van de Europese Commissie. Met alle verwerkers hebben wij een
            verwerkersovereenkomst.
          </p>

          <h2>Familie</h2>
          <p>
            Betaalt iemand anders voor uw abonnement, dan ziet die persoon alleen de betaling. Uw brieven, vragen en
            antwoorden ziet niemand anders.
          </p>

          <h2>Uw rechten</h2>
          <p>
            U mag uw gegevens inzien, laten verbeteren of wissen, bezwaar maken en uw gegevens meenemen. Stuur WIS ALLES in
            WhatsApp of mail ons. U kunt ook een klacht indienen bij de Autoriteit Persoonsgegevens.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
