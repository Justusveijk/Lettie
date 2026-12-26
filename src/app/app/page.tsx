import { addressed } from "@/components/addressed";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getWebDeps } from "@/lib/web/deps";
import { planView } from "@/lib/web/plan-view";
import { inIphoneApp } from "@/lib/web/native";
import { requireUser } from "@/lib/web/session";
import { Composer } from "./_components/composer";
import { greeting, kindLabel, shortDate, whenText } from "./_components/format";
import { KindBadge } from "./_components/kind-badge";
import { ReminderSync } from "./_components/reminder-sync";
import { OutOfFreeCard } from "./_components/upgrade";

export const metadata = { title: "Vraag Lettie" };

export default async function Home({ searchParams }: { searchParams: Promise<{ nieuw?: string }> }) {
  const user = await requireUser();
  if (!user.addressForm) redirect("/app/begin"); // asked once, also people who signed up before we asked
  const { nieuw } = await searchParams;
  const iphone = await inIphoneApp();
  const deps = getWebDeps();
  const [plan, checks, reminders] = await Promise.all([
    planView(user),
    deps.store.listChecks(user.id, 3),
    deps.store.listReminders(user.id),
  ]);
  const { paying, freeLeft: left } = plan;
  const credits = plan.creditsLeft;
  const blocked = !paying && left === 0 && credits === 0;
  const upcoming = reminders.slice(0, 3);

  return addressed(
    user.addressForm,
    <>
      <ReminderSync user={user} />
      {nieuw && (
        <p className="ok">
          Welkom{user.name ? `, ${user.name}` : ""}!{" "}
          {iphone ? (
            "Tip: een vreemd bericht op uw iPhone? Maak er een schermafbeelding van, tik op Deel en kies Lettie."
          ) : (
            <>
              Tip: zet Lettie op uw beginscherm, dan vindt u haar altijd terug. Hoe dat moet, staat onder{" "}
              <Link href="/app/instellingen#beginscherm">Instellingen</Link>.
            </>
          )}
        </p>
      )}
      <p className="home-hello">
        {greeting()}
        {user.name ? `, ${user.name}` : ""}
      </p>
      <h1 className="home-title">
        Twijfelt u? Laat het Lettie <mark>even zien.</mark>
      </h1>
      <p className="lapp-lede">Een brief, een vreemd bericht of een webshop? Lettie kijkt mee en zegt rustig wat u kunt doen.</p>

      {blocked && <OutOfFreeCard plan={plan} />}
      {/* Help after a scam is always free, so the composer stays, also when the free questions are used. */}
      <Composer voiceAvailable={!!deps.transcriber} />
      {!paying && (
        <p className="hint" style={{ marginTop: "-0.25rem" }}>
          {blocked
            ? "Bent u opgelicht? Vertel Lettie wat er gebeurde. Daar helpt ze altijd gratis mee."
            : left > 0
              ? `U heeft nog ${left} gratis ${left === 1 ? "vraag" : "vragen"}${user.familyId ? ", samen met uw gezin" : ""}.`
              : `U heeft nog ${credits} losse ${credits === 1 ? "vraag" : "vragen"}.`}
        </p>
      )}

      <div className="help-after">
        <strong>Al geld overgemaakt?</strong>
        <span>Bel direct uw bank. Vertel Lettie daarna wat er gebeurde, dan helpt ze u met melden. Dat is altijd gratis.</span>
      </div>

      {upcoming.length > 0 && (
        <>
          <h2>Binnenkort</h2>
          <ul className="llist">
            {upcoming.map((r) => {
              const w = whenText(r.deadline);
              return (
                <li key={r.id}>
                  <Link className="row" href="/app/herinneringen">
                    <span className="main">
                      <span className="title" data-verbatim>{r.what}</span>
                      <span className="meta" style={w.urgent ? { color: "var(--alert)", fontWeight: 700 } : undefined}>
                        {w.label}
                      </span>
                    </span>
                    <span className="chev">›</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {checks.length > 0 && (
        <>
          <h2>Laatst gevraagd</h2>
          <ul className="llist">
            {checks.map((c) => (
              <li key={c.id}>
                <Link className="row" href={`/app/vraag/${c.id}`}>
                  <KindBadge check={c} />
                  <span className="main">
                    <span className="title" data-verbatim>{c.summary}</span>
                    <span className="meta">
                      {kindLabel(c)} · {shortDate(c.createdAt)}
                      {c.channel === "whatsapp" ? " · via WhatsApp" : ""}
                    </span>
                  </span>
                  <span className="chev">›</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/app/geschiedenis">Alles bekijken</Link>
        </>
      )}

      <h2>Lettie kan ook</h2>
      <div className="soon">
        <div>
          <strong>Een brief terugschrijven</strong>
          <span>Bezwaar, opzegging of uitstel vragen. Typ wat u wilt zeggen.</span>
        </div>
        <Link href="/app/bonnetjes">
          <strong>Bonnetjes en garanties</strong>
          <span>Stuur een foto van de bon. Lettie waarschuwt voor de garantie afloopt.</span>
        </Link>
        <div>
          <strong>Vaste lasten nakijken</strong>
          <span>Stuur uw afschrift. Lettie ziet wat u elke maand betaalt, en wat weg kan.</span>
        </div>
        <div>
          <strong>Hulp met uw telefoon</strong>
          <span>Vraag hoe iets werkt, stap voor stap.</span>
        </div>
      </div>
    </>,
  );
}

export const instant = false;
