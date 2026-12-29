import { formOf, sayIn } from "@/lib/lang";
import { titled } from "@/lib/web/page-lang";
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
import { BackLink } from "../_components/back-link";
import { ShareLink } from "./share-link";

export const generateMetadata = titled("Familie", "Family");

export default async function FamilyPage({ searchParams }: { searchParams: Promise<{ fout?: string }> }) {
  const user = await requireUser();
  const say = sayIn(user.lang);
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
        <p className="hint">{say("Eén uitnodiging is gratis.", "One invitation is free.")}</p>
      )}
      <InviteForm
        baseUrl={config.baseUrl}
        full={full}
        upsell={
          mayInvite ? undefined : (
            <FeatureUpsell>
              {say(
                `Uw gratis uitnodiging is gebruikt. Met het abonnement kan het met ${config.familySeats} mensen.`,
                `Your free invitation is used. The plan is for ${config.familySeats} people.`,
              )}
            </FeatureUpsell>
          )
        }
      />
    </>
  );

  return addressed(
    formOf(user),
    <>
      <BackLink href="/app/alles">{say("Alles", "All")}</BackLink>
      <h1>{say("Familie", "Family")}</h1>
      <p className="lapp-lede">
        {say("Gebruik Lettie samen. Uw brieven en antwoorden blijven privé.", "Use Lettie together. Your letters and answers stay private.")}
      </p>

      {fout === "betaler" && (
        <p className="error" role="alert">
          {say("U betaalt voor dit gezin. Zeg eerst het abonnement op bij", "You pay for this family. Cancel the plan first, under")}{" "}
          <Link href="/app/abonnement">{say("Abonnement", "Plan")}</Link>
          {say(", dan kunt u eruit stappen.", ". Then you can leave.")}
        </p>
      )}

      {family && !paid && (
        <p className="notice">
          {say(
            `Het gezinsabonnement is nog niet betaald. De ${config.freeChecks} gratis vragen deelt u samen.`,
            `The family plan isn’t paid yet. You share the ${config.freeChecks} free questions.`,
          )}{" "}
          <Link href="/app/abonnement">{say("Abonnement regelen", "Get the plan")}</Link>
        </p>
      )}

      {others.length > 0 && (
        <>
          <h2>{say("In uw gezin", "In your family")}</h2>
          {others.map((m) => (
            <div key={m.id} className="lcard">
              <h3 style={{ fontSize: "1.35rem", marginBottom: "0.25rem" }}>{m.label}</h3>
              <p className="hint" style={{ marginTop: 0 }}>
                {m.viaWhatsApp ? say("Gebruikt Lettie via WhatsApp", "Uses Lettie on WhatsApp") : say("Gebruikt de Lettie-app", "Uses the Lettie app")}
                {m.sharing ? say(" · deelt herinneringen en waarschuwingen", " · shares reminders and warnings") : say(" · deelt niets", " · shares nothing")}
              </p>
              {m.sharing && (
                <>
                  {m.reminders.length === 0 && m.warnings.length === 0 && <p>{say("Niets bijzonders op dit moment.", "Nothing special right now.")}</p>}
                  {m.reminders.length > 0 && (
                    <ul className="llist" style={{ background: "var(--desk)", marginTop: "0.75rem" }}>
                      {m.reminders.map((r) => {
                        const w = whenText(r.deadline, user);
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
                              <span className="title" data-verbatim>{verdictFor(c, user.lang) ?? say("Waarschuwing", "Warning")}</span>
                              <span className="meta">
                                {c.summary} · {shortDate(c.createdAt, user)}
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
      <h2 id="whatsapp">{say("Uw vader of moeder erbij halen", "Add your mum or dad")}</h2>
      <p>
        {say("Stuur een WhatsApp-link. Uw ouder tikt erop en drukt op verzenden. Een wachtwoord is niet nodig.", "Send a WhatsApp link. Your parent taps it and presses send. No password needed.")}
      </p>
      {!family ? (
        <form action={familyLinkAction} className="lcard">
          <button className="lbtn wide" type="submit">
            {say("Maak de WhatsApp-link", "Make the WhatsApp link")}
          </button>
        </form>
      ) : roomOnWhatsApp ? (
        <div className="lcard">
          <ShareLink
            url={startLink(config.whatsappNumber, family.startCode)}
            message={say("Hoi, ik heb Lettie voor je geregeld. Daar kun je brieven en vreemde berichten laten nakijken. Tik op de link en druk op verzenden:", "Hi, I’ve set up Lettie for you. It checks letters and strange messages for you. Tap the link and press send:")}
            days={null}
          />
          <p className="hint">
            {say("Of laat uw ouder dit naar Lettie sturen:", "Or let your parent send this to Lettie:")} <span className="code">START-{family.startCode}</span>
          </p>
        </div>
      ) : full ? (
        <p className="empty">{say("Uw gezin is vol. Er kunnen niet meer mensen bij.", "Your family is full. No more people can join.")}</p>
      ) : (
        <FeatureUpsell>
          {say(
            `Gratis gebruikt u Lettie met z’n tweeën. Met het abonnement kan het met ${config.familySeats} mensen.`,
            `Lettie is free for two people. The plan is for ${config.familySeats}.`,
          )}
        </FeatureUpsell>
      )}

      <details className="lcard" style={{ maxWidth: "none" }}>
        <summary>{say("Liever deze app dan WhatsApp?", "Rather use this app than WhatsApp?")}</summary>
        <p className="hint">
          {say("Is uw ouder later uitgelogd? Maak hier dan een nieuwe link.", "Is your parent signed out later? Make a new link here.")}
        </p>
          {invite}
      </details>
        </>
      ) : (
        <>
          <h2 id="whatsapp">{say("Uw vader of moeder erbij halen", "Add your mum or dad")}</h2>
          <p>{say("Maak een link en stuur die door. Uw ouder tikt erop en kan beginnen.", "Make a link and send it. Your parent taps it and can start.")}</p>
          {invite}
        </>
      )}

      <h2>{say("Wat ziet uw familie van u?", "What does your family see of you?")}</h2>
      <p>
        {user.shareWithFamily
          ? say("Uw herinneringen en waarschuwingen voor oplichting. Uw familie krijgt daar een mail over. Uw brieven en antwoorden ziet niemand.", "Your reminders and scam warnings. Your family gets an email about them. Nobody sees your letters and answers.")
          : say("Alleen uw naam.", "Only your name.")}{" "}
        <Link href="/app/instellingen">{say("Wijzigen", "Change")}</Link>
      </p>

      {family && others.length > 0 && (
        <form action={leaveFamilyAction} style={{ marginTop: "2rem" }}>
          <button className="linkbtn" type="submit">
            {say("Uit dit gezin stappen", "Leave this family")}
          </button>
        </form>
      )}
    </>,
  );
}

export const instant = false;
