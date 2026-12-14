import Link from "next/link";
import { getWebDeps } from "@/lib/web/deps";
import { planView } from "@/lib/web/plan-view";
import { requireUser } from "@/lib/web/session";
import { Composer } from "./_components/composer";
import { greeting, kindLabel, shortDate, whenText } from "./_components/format";
import { KindBadge } from "./_components/kind-badge";
import { OutOfFreeCard } from "./_components/upgrade";

export const metadata = { title: "Vraag Lettie" };

export default async function Home({ searchParams }: { searchParams: Promise<{ nieuw?: string }> }) {
  const user = await requireUser();
  const { nieuw } = await searchParams;
  const deps = getWebDeps();
  const [plan, checks, reminders] = await Promise.all([
    planView(user),
    deps.store.listChecks(user.id, 3),
    deps.store.listReminders(user.id),
  ]);
  const { paying, freeLeftThisMonth: left } = plan;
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

      {blocked && <OutOfFreeCard plan={plan} />}
      {/* Help after a scam is always free, so the composer stays, also when the free questions are used. */}
      <Composer voiceAvailable={!!deps.transcriber} />
      {!paying && (
        <p className="hint" style={{ marginTop: "-0.25rem" }}>
          {blocked
            ? "Bent u opgelicht? Vertel Lettie wat er gebeurde. Daar helpt ze altijd gratis mee."
            : `U heeft deze maand nog ${left} gratis ${left === 1 ? "vraag" : "vragen"}. Op ${plan.resetsOnText} krijgt u er weer ${plan.freeLimit}.`}
        </p>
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
