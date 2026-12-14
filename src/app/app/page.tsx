import Link from "next/link";
import { config } from "@/lib/config";
import { freeLeft, isPaying } from "@/lib/web/ask";
import { getWebDeps } from "@/lib/web/deps";
import { requireUser } from "@/lib/web/session";
import { Composer } from "./_components/composer";
import { greeting, kindLabel, shortDate, whenText } from "./_components/format";
import { KindBadge } from "./_components/kind-badge";

export const metadata = { title: "Vraag Lettie" };

export default async function Home({ searchParams }: { searchParams: Promise<{ nieuw?: string }> }) {
  const user = await requireUser();
  const { nieuw } = await searchParams;
  const deps = getWebDeps();
  const [paying, checks, reminders] = await Promise.all([
    isPaying(deps, user),
    deps.store.listChecks(user.id, 3),
    deps.store.listReminders(user.id),
  ]);
  const left = await freeLeft(deps, user);
  const blocked = !paying && left === 0;
  const upcoming = reminders.slice(0, 3);

  return (
    <>
      {nieuw && (
        <p className="ok">
          Welkom{user.name ? `, ${user.name}` : ""}! Tip: zet Lettie op uw beginscherm, dan vindt u haar altijd terug. Hoe dat
          moet, staat onder <Link href="/app/instellingen#beginscherm">Instellingen</Link>.
        </p>
      )}
      <h1>
        {greeting()}
        {user.name ? `, ${user.name}` : ""}
      </h1>
      <p className="lapp-lede">Waar kan Lettie u mee helpen?</p>

      {blocked ? (
        <div className="lcard">
          <h2 style={{ marginTop: 0 }}>Uw {config.freeChecks} gratis vragen zijn op</h2>
          <p>Fijn dat Lettie kon helpen. Met het gezinsabonnement stelt u onbeperkt vragen, samen met uw familie.</p>
          <Link className="lbtn wide" href="/app/abonnement">
            Bekijk het abonnement
          </Link>
          <p className="hint">Of vraag uw zoon, dochter of kleinkind om het voor u te regelen.</p>
        </div>
      ) : (
        <>
          <Composer voiceAvailable={!!deps.transcriber} />
          {!paying && (
            <p className="hint" style={{ marginTop: "-0.25rem" }}>
              U heeft nog {left} gratis {left === 1 ? "vraag" : "vragen"}.
            </p>
          )}
        </>
      )}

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
                      <span className="title">{r.what}</span>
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
                    <span className="title">{c.summary}</span>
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

      <h2>Binnenkort ook in Lettie</h2>
      <div className="soon">
        <div>
          <span className="tag">Binnenkort</span>
          <strong>Antwoord schrijven</strong>
          <span>Lettie helpt een brief of bezwaar terug te schrijven.</span>
        </div>
        <div>
          <span className="tag">Binnenkort</span>
          <strong>Bonnetjes en papieren</strong>
          <span>Garantiebewijzen en polissen veilig bewaren.</span>
        </div>
        <div>
          <span className="tag">Binnenkort</span>
          <strong>Abonnementen</strong>
          <span>Zien wat u elke maand betaalt, en wat weg kan.</span>
        </div>
        <div>
          <span className="tag">Binnenkort</span>
          <strong>Agenda</strong>
          <span>Uw herinneringen in de agenda van uw telefoon.</span>
        </div>
      </div>
    </>
  );
}

export const instant = false;
