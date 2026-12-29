import { Footer, Header } from "@/components/chrome";
import { config } from "@/lib/config";
import { site } from "@/lib/site";
import { REPORT_DAYS, WAITLIST_DAYS } from "@/lib/store/types";

export const metadata = { title: "Privacyverklaring – Vraag Lettie" };

// CONCEPT: laat een jurist dit lezen voor de lancering (staat in het lanceringsplan).
export default function Privacy() {
  return (
    <>
      <Header plain />
      <main className="page">
        <div className="wrap prose">
          <h1>Privacyverklaring</h1>
          <p>Versie december 2026.</p>

          <p>
            Vraag Lettie is een dienst van {site.company}, {site.address}, KvK {site.kvk}. Wij zijn de
            verwerkingsverantwoordelijke voor uw gegevens. Vragen? Mail <a href={`mailto:${site.email}`}>{site.email}</a>.
          </p>

          <h2>In het kort</h2>
          <ul>
            <li>Wij lezen uw bericht alleen om u te antwoorden, en pas nadat u akkoord heeft gegeven.</li>
            <li>Foto’s, PDF’s en spraakberichten bewaren wij niet. De AI van Anthropic leest foto’s en PDF’s, en wist ze normaal binnen 30 dagen.</li>
            <li>Wij bewaren een korte samenvatting per vraag (zonder BSN), eventuele herinneringen en uw telefoonnummer.</li>
            <li>
              Stuurt u een kassabon of garantiebewijs om te bewaren, dan bewaren wij alleen de winkel, het product, de datum, het
              bedrag en de garantiedatum, niet de foto. Met WIS ALLES is dit ook weg.
            </li>
            <li>
              Zet u FAMILIE AAN, dan krijgen de anderen in uw gezinsabonnement een kort seintje als u een bericht met tekenen
              van oplichting stuurde. Wat erin stond, delen wij niet. Met FAMILIE UIT stopt dit.
            </li>
            <li>
              In de Lettie-app bewaren wij ook het antwoord van Lettie en uw vervolgvragen (zonder BSN), zodat u ze kunt
              teruglezen. Uw foto bewaren wij ook daar niet. Wilt u dat niet, zet dan ‘Antwoorden bewaren’ uit: dan wissen wij
              het antwoord na een dag.
            </li>
            <li>Lettie is een computerhulp met AI (kunstmatige intelligentie), geen mens. Uw gegevens worden niet gebruikt om AI te trainen.</li>
            <li>Stuur WIS ALLES in WhatsApp, of kies ‘Alles wissen’ in de app, en wij wissen alles direct.</li>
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
              <strong>In de Lettie-app: het antwoord en uw vervolgvragen</strong> (BSN en rekeningnummer afgeschermd): zodat u
              ze later kunt teruglezen en er meer over kunt vragen. Ook uw e-mailadres (om in te loggen en voor herinneringen) en
              uw voornaam. Grondslag: uitvoering van de overeenkomst en uw toestemming.
            </li>
            <li>
              <strong>Uw taal, land en tijdzone</strong>: zodat Lettie uw taal spreekt, de juiste hulp noemt en herinneringen op het
              goede uur stuurt. Het land stellen wij voor op basis van uw internetverbinding; u kunt het aanpassen. Grondslag:
              uitvoering van de overeenkomst.
            </li>
            <li>
              <strong>Tellingen om Lettie te verbeteren</strong>: wij tellen hoe vaak welk soort vraag wordt gesteld (brief,
              oplichting, webwinkel, gewone vraag) en welke onderdelen van de app worden gebruikt. Dat zijn alleen aantallen,
              zonder namen, nummers of inhoud. Uw berichten lezen wij daarvoor niet en wij gebruiken ze niet om AI te trainen.
              Grondslag: gerechtvaardigd belang.
            </li>
            <li>
              <strong>Teller van gratis vragen en abonnement</strong>: om de dienst te kunnen leveren en te laten betalen.
            </li>
            <li>
              <strong>Uw melding als een antwoord niet klopt</strong>: wat u typt, het soort vraag en uw e-mailadres, om Lettie te
              verbeteren en u te kunnen antwoorden. Uw brief en het antwoord zitten er niet bij. Grondslag: gerechtvaardigd belang.
            </li>
            <li>
              <strong>De wachtlijst</strong>: uw e-mailadres, de taal en, als u die invult, uw voornaam. Alleen om uw
              aanmelding per mail te bevestigen en u één keer te mailen als Lettie er is. Grondslag: uw toestemming. Wilt u eerder van de lijst af? Mail ons, dan wissen wij uw
              gegevens.
            </li>
            <li>
              <strong>Betaalgegevens</strong>: die verwerkt Mollie (of Apple of Google als u in de telefoon-app betaalt, en Stripe voor betalingen
              uit de VS). Zij zijn daarvoor zelf verantwoordelijk. Wij zien alleen of u betaald heeft.
            </li>
          </ul>

          <h2>Hoe lang</h2>
          <ul>
            <li>Foto’s, PDF’s en spraak: niet bewaard door ons. Foto’s en PDF’s bij Anthropic, dat ze leest: normaal hoogstens 30 dagen, langer alleen bij misbruik of als de wet dat vraagt.</li>
            <li>Technische berichtgegevens (zoals berichtnummers): maximaal {config.retentionDays} dagen.</li>
            <li>
              Samenvattingen, antwoorden in de app, herinneringen, uw nummer, e-mailadres, taal, land en tijdzone: zolang u Lettie gebruikt, of tot u
              alles wist.
            </li>
            <li>Inlogcodes: 15 minuten. Inloglinks van familie: 3 dagen. Inloggen op een telefoon: maximaal 180 dagen.</li>
            <li>Bent u begonnen maar zei u (nog) geen ja? Dan wissen we uw nummer en bericht na 7 dagen.</li>
            <li>
              Tegen misbruik houden we tellers bij, bijvoorbeeld hoeveel gratis vragen bij een nummer of e-mailadres horen en
              hoeveel vragen er per dag komen. Die tellers bevatten geen nummer, e-mailadres of IP-adres, alleen een onleesbare
              code (hash) die daarvan is afgeleid. De teller van gratis vragen blijft na WIS ALLES 2 jaar bestaan,
              zodat wissen en opnieuw beginnen geen nieuwe gratis vragen geeft. Andere tellers verdwijnen na een uur of een dag.
            </li>
            <li>Meldingen over een antwoord: maximaal {REPORT_DAYS} dagen, ook de mail die wij ervan krijgen.</li>
            <li>De wachtlijst: tot wij u hebben gemaild dat Lettie er is, en nooit langer dan {WAITLIST_DAYS} dagen.</li>
            <li>Facturen: 7 jaar, omdat de wet dat vraagt.</li>
          </ul>

          <h2>Wie helpen ons (verwerkers)</h2>
          <ul>
            <li>Meta (WhatsApp Business Platform): het versturen en ontvangen van berichten.</li>
            <li>Anthropic (Claude): het lezen en uitleggen van uw bericht. Anthropic traint niet op deze gegevens en wist ze normaal binnen 30 dagen.</li>
            <li>Supabase (database, servers in Frankfurt) en Vercel (website en server, regio Frankfurt).</li>
            <li>Een spraak-naar-tekstdienst, als u spraakberichten stuurt of een vraag inspreekt.</li>
            <li>Een e-maildienst, voor de mail aan de wachtlijst, inlogcodes, herinneringen, het maandoverzicht, berichten over uw familie, bevestigingen van betalingen en herroepingen, uw melding over een antwoord, en om wie betaalt de link voor de familie te sturen en te laten weten wanneer iemand is begonnen (alleen de laatste twee cijfers van het nummer).</li>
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
          <p>
            In de Lettie-app kunt u zelf kiezen of uw familie mag meekijken. Zet u dat aan, dan ziet uw familie uw
            herinneringen en waarschuwingen voor oplichting of nepwinkels, en krijgt zij een mail bij een herinnering of een bericht dat op oplichting
            lijkt (niet wat erin stond). Uw brieven en antwoorden ziet uw familie ook dan niet. U kunt dit altijd weer uitzetten.
          </p>
          <p>
            Heeft een familielid u uitgenodigd zonder e-mailadres, dan kan dat familielid een nieuwe inloglink voor u maken
            (bijvoorbeeld als u een nieuwe telefoon heeft). Met die link komt men in uw account. Wilt u dat niet, zet het dan
            uit bij Instellingen in de app.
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
