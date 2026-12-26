import { Footer, Header } from "@/components/chrome";
import { StartCard } from "@/components/start-card";
import { getDeps } from "@/lib/deps";
import { verifyToken } from "@/lib/privacy";
import { seatsFor } from "@/lib/seats";
import { site } from "@/lib/site";

export const metadata = { title: "Bedankt – Vraag Lettie" };

export default async function Bedankt({
  searchParams,
}: {
  searchParams: Promise<{ f?: string; self?: string; pakket?: string }>;
}) {
  const { f, self, pakket } = await searchParams;
  const token = verifyToken<{ f: string }>(f, "thanks");
  const store = getDeps().store;
  const family = token ? await store.getFamily(token.f) : null;
  const members = family ? await store.countFamilyMembers(family.id) : 0;

  return (
    <>
      <Header />
      <main className="page">
        <div className="wrap">
          {!family ? (
            <>
              <h1>Deze link werkt niet</h1>
              <p>
                Mail ons op <a href={`mailto:${site.email}`}>{site.email}</a>,
                dan helpen we u verder.
              </p>
            </>
          ) : (
            <>
              <h1>Bedankt, het is geregeld</h1>
              {pakket ? (
                <p>
                  U kunt terug naar WhatsApp. Zodra uw bank de betaling
                  bevestigt (meestal binnen een paar seconden), stuurt Lettie u
                  een bericht en kunt u uw losse vragen stellen.
                </p>
              ) : (
                <>
                  {family.status === "pending" && (
                    <p className="notice">
                      We wachten nog op de bevestiging van uw bank. Dat duurt
                      meestal een paar seconden.
                    </p>
                  )}
                  {self ? (
                    <p>
                      U kunt terug naar WhatsApp. Lettie stuurt u een
                      bevestiging, en vanaf nu kunt u onbeperkt vragen stellen.
                    </p>
                  ) : (
                    <>
                      <p className={members > 0 ? "notice" : undefined}>
                        {members === 0
                          ? "Er is nog niemand begonnen. Zodra uw ouder de link gebruikt, ziet u dat hier en krijgt u een mail."
                          : members === 1
                            ? "Er is 1 persoon in uw gezin begonnen met Lettie."
                            : `Er zijn ${members} mensen in uw gezin begonnen met Lettie.`}
                      </p>
                      <StartCard family={family} lang="nl" />
                    </>
                  )}
                  <p>
                    Wilt u later meer familieleden toevoegen? Stuur hen dezelfde
                    link. Er passen {seatsFor(family)} mensen in uw gezin. De link verloopt niet,
                    en deze pagina staat ook in uw mail.
                  </p>
                </>
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

// Reads the query string or the database on every request.
export const instant = false;
