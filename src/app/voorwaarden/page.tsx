import { Footer, Header } from "@/components/chrome";
import { config } from "@/lib/config";
import { site } from "@/lib/site";

export const metadata = { title: "Voorwaarden – Vraag Lettie" };

// CONCEPT: laat een jurist dit lezen, vooral de aansprakelijkheid bij scam-checks.
export default function Voorwaarden() {
  return (
    <>
      <Header plain />
      <main className="page">
        <div className="wrap prose">
          <h1>Algemene voorwaarden</h1>
          <p>Versie december 2026.</p>

          <h2>1. Wie wij zijn</h2>
          <p>
            Vraag Lettie (“Lettie”) is een dienst van {site.company}, {site.address}, KvK {site.kvk}, btw {site.btw}.
          </p>

          <h2>2. Wat Lettie doet</h2>
          <p>
            Lettie legt in de web-app{config.whatsappReady ? " en via WhatsApp" : ""} in gewone taal uit wat er in brieven en berichten staat, wijst waarschuwingstekens van
            oplichting aan en stuurt op verzoek herinneringen. Lettie gebruikt kunstmatige intelligentie. Antwoorden kunnen
            fouten bevatten.
          </p>

          <h2>3. Geen advies</h2>
          <p>
            Lettie geeft uitleg, geen juridisch, financieel, fiscaal of medisch advies. Controleer belangrijke beslissingen
            altijd bij de afzender van de brief of een deskundige. Lettie zegt nooit dat een bericht veilig is. Ook als Lettie
            geen waarschuwingstekens vindt, kan een bericht toch oplichting zijn.
          </p>

          <h2>4. Gratis proberen en abonnement</h2>
          <ul>
            <li>
              De eerste {config.freeChecks} vragen zijn gratis. Dat geldt één keer, niet elke maand. Wie in een gezin bij Lettie zit, deelt die gratis vragen met het hele gezin. Elke betaalde functie (herinneringen, winkelcheck, brieven schrijven, vaste lasten, bonnen) kunt u één
              keer gratis proberen. Hulp nadat u bent opgelicht is altijd gratis.
            </li>
            <li>
              In plaats van een abonnement kunt u ook {config.packQuestions} losse vragen kopen voor {site.packNl} (inclusief btw),
              met één betaling. Ze gelden voor vragen, niet voor de extra&apos;s van het abonnement, en uw gezin kan ze ook gebruiken.
              Ze vervallen niet. Ongebruikte losse vragen krijgt u binnen 14 dagen na aankoop op verzoek terugbetaald; een gebruikte
              vraag niet, want die dienst is dan al geleverd.
            </li>
            <li>
              Het gezinsabonnement kost {site.priceNl} per maand of {site.priceYearNl} per jaar (inclusief btw), voor een gezin tot {config.familySeats} mensen. Elke
              persoon extra kost {site.extraNl} per maand, of {site.extraYearNl} bij betaling per jaar. Een gezin heeft hoogstens{" "}
              {config.maxSeats} mensen. Wie alleen betaalt en zelf niets vraagt, telt niet mee.
            </li>
            <li>Op de website gaat de eerste betaling via iDEAL; daarna schrijven wij elke maand of elk jaar af via automatische incasso.</li>
            <li>
              Koopt u in de telefoon-app, dan betaalt u via Apple of Google. U ziet de prijs voordat u betaalt. Een abonnement gaat elke
              maand of elk jaar automatisch door, tot u het stopt. Stoppen of geld terugvragen regelt u dan bij Apple of Google.
            </li>
            <li>
              Lukt een afschrijving niet, dan krijgt wie betaalt een mail. Het abonnement werkt nog {config.graceDays} dagen door,
              zodat u opnieuw kunt betalen.
            </li>
            <li>
              U kunt op elk moment opzeggen: in de app onder Alles, bij Abonnement, {config.whatsappReady && "met OPZEGGEN in WhatsApp, "}of per
              mail. Er wordt daarna niets meer afgeschreven, en Lettie blijft werken tot het einde van de periode die u al heeft
              betaald. Betaalt u per jaar, dan kunt u na het eerste jaar ook tussentijds opzeggen, met een maand opzegtermijn. Het
              bedrag voor de maanden daarna betalen wij terug; mail ons daarvoor.
            </li>
            <li>
              U heeft 14 dagen bedenktijd. Door de dienst direct te gebruiken, stemt u ermee in dat wij meteen beginnen. Wilt u
              binnen 14 dagen herroepen? Kies dan <a href="/app/abonnement/herroepen">Overeenkomst herroepen</a> in de app, of mail
              ons. U krijgt een bevestiging per mail en binnen 14 dagen uw geld terug.
            </li>
          </ul>

          <h2>5. Redelijk gebruik</h2>
          <p>
            Lettie is bedoeld voor persoonlijk gebruik binnen een gezin. Wij mogen het gebruik beperken bij misbruik, zoals
            geautomatiseerde berichten of zakelijk gebruik op grote schaal. Stelt een gezin veel meer dan 100 vragen per maand, dan
            kunnen wij contact opnemen. Wij sluiten u niet automatisch af, en hulp na oplichting blijft altijd beschikbaar.
          </p>

          <h2>6. Aansprakelijkheid</h2>
          <p>
            Wij doen ons best om correcte uitleg te geven, maar zijn niet aansprakelijk voor schade door een onjuist of
            onvolledig antwoord, een gemiste herinnering of oplichting die Lettie niet herkende, behalve bij opzet of grove
            schuld. Onze aansprakelijkheid is in elk geval beperkt tot het bedrag dat u in de laatste 12 maanden betaalde.
          </p>

          <h2>7. Privacy</h2>
          <p>
            Hoe wij met uw gegevens omgaan, staat in onze <a href="/privacy">privacyverklaring</a>.
          </p>

          <h2>8. Wijzigingen en klachten</h2>
          <p>
            Wij melden wijzigingen van deze voorwaarden of de prijs minstens 30 dagen vooraf. Klachten kunt u mailen naar{" "}
            <a href={`mailto:${site.email}`}>{site.email}</a>. Op deze voorwaarden is Nederlands recht van toepassing.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
