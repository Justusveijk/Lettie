import { addressed } from "@/components/addressed";
import Link from "next/link";
import { config } from "@/lib/config";
import { startLink } from "@/lib/families";
import { seatsTaken } from "@/lib/seats";
import { getWebDeps } from "@/lib/web/deps";
import { familyOverview } from "@/lib/web/family";
import { planView } from "@/lib/web/plan-view";
import { requireUser } from "@/lib/web/session";
import { familyLinkAction, leaveFamilyAction } from "../actions";
import { shortDate, verdictFor, whenText } from "../_components/format";
import { KindBadge } from "../_components/kind-badge";
import { FeatureUpsell } from "../_components/upgrade";
import { InviteForm, MemberLinkButton } from "./forms";
import { ShareLink } from "./share-link";

export const metadata = { title: "Familie" };

export default async function FamilyPage({ searchParams }: { searchParams: Promise<{ fout?: string }> }) {
  const user = await requireUser();
  const { fout } = await searchParams;
  const { family, members, seats } = await familyOverview(getWebDeps(), user);
  const others = members.filter((m) => !m.isMe);
  const plan = await planView(user);
  const paid = plan.paying;
  const full = (family ? await seatsTaken(getWebDeps().store, family) : members.length) >= seats;
  // Without the plan a family can try it with two people (the same rule as on WhatsApp).
  const roomOnWhatsApp = paid ? !full : members.length < 2;

  const mayInvite = plan.tasteLeft.family || full;
  const invite = (
    <>
      {mayInvite && !paid && !full && (
        <p className="hint">Eén uitnodiging is gratis.</p>
      )}
      <InviteForm
        baseUrl={config.baseUrl}
        full={full}
        upsell={
          mayInvite ? undefined : (
            <FeatureUpsell>
              Uw gratis uitnodiging is gebruikt. Met het abonnement kan het met {config.familySeats} mensen.
            </FeatureUpsell>
          )
        }
      />
    </>
  );

  return addressed(
    user.addressForm,
    <>
      <h1>Familie</h1>
      <p className="lapp-lede">
        Gebruik Lettie samen. Uw brieven en antwoorden blijven privé.
      </p>

      {fout === "betaler" && (
        <p className="error" role="alert">
          U betaalt voor dit gezin. Zeg eerst het abonnement op bij <Link href="/app/abonnement">Abonnement</Link>, dan kunt u eruit
          stappen.
        </p>
      )}

      {family && !paid && (
        <p className="notice">
          Het gezinsabonnement is nog niet betaald. De {config.freeChecks} gratis vragen deelt u samen.{" "}
          <Link href="/app/abonnement">Abonnement regelen</Link>
        </p>
      )}

      {others.length > 0 && (
        <>
          <h2>In uw gezin</h2>
          {others.map((m) => (
            <div key={m.id} className="lcard">
              <h3 style={{ fontSize: "1.35rem", marginBottom: "0.25rem" }}>{m.label}</h3>
              <p className="hint" style={{ marginTop: 0 }}>
                {m.viaWhatsApp ? "Gebruikt Lettie via WhatsApp" : "Gebruikt de Lettie-app"}
                {m.sharing ? " · deelt herinneringen en waarschuwingen" : " · deelt niets"}
              </p>
              {m.sharing && (
                <>
                  {m.reminders.length === 0 && m.warnings.length === 0 && <p>Niets bijzonders op dit moment.</p>}
                  {m.reminders.length > 0 && (
                    <ul className="llist" style={{ background: "var(--desk)", marginTop: "0.75rem" }}>
                      {m.reminders.map((r) => {
                        const w = whenText(r.deadline);
                        return (
                          <li key={r.id}>
                            <div className="row">
                              <span className="main">
                                <span className="title" data-verbatim>{r.what}</span>
                                <span className="meta" style={w.urgent ? { color: "var(--alert)", fontWeight: 700 } : undefined}>
                                  {w.label}
                                </span>
                              </span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {m.warnings.length > 0 && (
                    <ul className="llist" style={{ background: "var(--desk)" }}>
                      {m.warnings.map((c) => (
                        <li key={c.id}>
                          <div className="row">
                            <KindBadge check={c} />
                            <span className="main">
                              <span className="title" data-verbatim>{verdictFor(c) ?? "Waarschuwing"}</span>
                              <span className="meta">
                                {c.summary} · {shortDate(c.createdAt)}
                              </span>
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
              {m.canRelink && <MemberLinkButton memberId={m.id} name={m.label} baseUrl={config.baseUrl} />}
            </div>
          ))}
        </>
      )}

      {config.whatsappReady ? (
        <>
      <h2 id="whatsapp">Uw vader of moeder erbij halen</h2>
      <p>
        Stuur een WhatsApp-link. Uw ouder tikt erop en drukt op verzenden. Een wachtwoord is niet nodig.
      </p>
      {!family ? (
        <form action={familyLinkAction} className="lcard">
          <button className="lbtn wide" type="submit">
            Maak de WhatsApp-link
          </button>
        </form>
      ) : roomOnWhatsApp ? (
        <div className="lcard">
          <ShareLink
            url={startLink(config.whatsappNumber, family.startCode)}
            message="Hoi, ik heb Lettie voor je geregeld. Daar kun je brieven en vreemde berichten laten nakijken. Tik op de link en druk op verzenden:"
            days={null}
          />
          <p className="hint">
            Of laat uw ouder dit naar Lettie sturen: <span className="code">START-{family.startCode}</span>
          </p>
        </div>
      ) : full ? (
        <p className="empty">Uw gezin is vol. Er kunnen niet meer mensen bij.</p>
      ) : (
        <FeatureUpsell>
          Gratis gebruikt u Lettie met z’n tweeën. Met het abonnement kan het met {config.familySeats} mensen.
        </FeatureUpsell>
      )}

      <details className="lcard" style={{ maxWidth: "none" }}>
        <summary>Liever deze app dan WhatsApp?</summary>
        <p className="hint">
          Is uw ouder later uitgelogd? Maak hier dan een nieuwe link.
        </p>
          {invite}
      </details>
        </>
      ) : (
        <>
          <h2 id="whatsapp">Uw vader of moeder erbij halen</h2>
          <p>Maak een link en stuur die door. Uw ouder tikt erop en kan beginnen.</p>
          {invite}
        </>
      )}

      <h2>Wat ziet uw familie van u?</h2>
      <p>
        {user.shareWithFamily
          ? "Uw herinneringen en waarschuwingen voor oplichting. Uw familie krijgt daar een mail over. Uw brieven en antwoorden ziet niemand."
          : "Alleen uw naam."}{" "}
        <Link href="/app/instellingen">Wijzigen</Link>
      </p>

      {family && others.length > 0 && (
        <form action={leaveFamilyAction} style={{ marginTop: "2rem" }}>
          <button className="linkbtn" type="submit">
            Uit dit gezin stappen
          </button>
        </form>
      )}
    </>,
  );
}

export const instant = false;
