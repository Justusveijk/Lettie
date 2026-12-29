import { formOf, sayIn } from "@/lib/lang";
import { titled } from "@/lib/web/page-lang";
import { addressed } from "@/components/addressed";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MAX_FOLLOW_UPS } from "@/lib/web/ask";
import { getWebDeps } from "@/lib/web/deps";
import { planView } from "@/lib/web/plan-view";
import { requireUser } from "@/lib/web/session";
import { remindFromCheckAction } from "../../actions";
import { verdictFor, whenText } from "../../_components/format";
import { IconBell, IconCheck, IconShield, IconWarn } from "../../_components/icons";
import { FeatureUpsell } from "../../_components/upgrade";
import { ReminderSync } from "../../_components/reminder-sync";
import { CopyDraft } from "./copy-draft";
import { FollowUp } from "./follow-up";
import { ReportAnswer } from "./report-answer";
import { spokenParts, spokenText } from "../../_components/spoken";
import { ReadAloud } from "./read-aloud";

export const generateMetadata = titled("Antwoord", "Answer");

export default async function Answer({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const { id } = await params;
  const deps = getWebDeps();
  const check = await deps.store.getCheck(id);
  if (!check || check.userId !== user.id) notFound();
  const reminders = await deps.store.listReminders(user.id, { includeDone: true });
  const reminder = reminders.find((r) => r.checkId === check.id);
  const plan = await planView(user);
  const draft = (check.thread ?? []).find((t) => t.role === "draft")?.text ?? null;
  const thread = (check.thread ?? []).filter((t) => t.role !== "draft");
  const asked = thread.filter((t) => t.role === "user").length;
  const deadline = check.deadline ? whenText(check.deadline, user) : null;
  const verdict = verdictFor(check, user.lang);
  // Lettie's own voice speaks Dutch only.
  const parts = user.lang === "nl" && check.reply ? spokenParts(check) : [];

  return addressed(
    formOf(user),
    <>
      <ReminderSync user={user} />
      <p className="hint" style={{ marginTop: 0 }}>
        <Link href="/app/geschiedenis">{say("‹ Eerder gevraagd", "‹ Asked earlier")}</Link>
      </p>
      <h1 style={{ fontSize: "1.8rem" }} data-verbatim>{check.summary}</h1>

      {check.verdict && (
        <div className={`verdict ${check.verdict}`} role="status">
          {check.verdict === "no_warning_signs" ? <IconShield /> : <IconWarn />}
          {verdict}
        </div>
      )}

      {check.reply ? (
        <div className="lcard">
          <p className="answer" data-verbatim>{check.reply}</p>
          <ReadAloud id={check.id} text={spokenText(check, user.lang)} parts={parts} />
        </div>
      ) : (
        <p className="empty">
          {check.channel === "web"
            ? say("Dit antwoord is gewist, omdat ‘Antwoorden bewaren’ uit staat. Alleen de korte samenvatting is er nog.", "This answer is deleted, because ‘Keep answers’ is off. Only the short summary is left.")
            : say("Dit antwoord kreeg u via WhatsApp. Daar staat het nog in het gesprek met Lettie; hier bewaren we alleen de korte samenvatting.", "You got this answer on WhatsApp. It’s still there in your chat with Lettie; here we only keep the short summary.")}
        </p>
      )}

      {draft && <CopyDraft text={draft} />}
      {check.kind === "receipt" && (
        <p>
          <Link href="/app/bonnetjes">{say("Al uw bonnen en garanties bekijken", "See all your receipts and warranties")}</Link>
        </p>
      )}

      {check.kind === "shop_check" && check.verdict && check.verdict !== "no_warning_signs" && (
        <p className="notice">{say("Twijfelt u? Koop het liever bij een winkel die u kent, of betaal achteraf of met creditcard.", "Not sure? Buy it from a shop you know, or pay afterwards or by credit card.")}</p>
      )}
      {check.kind === "scam_check" && check.verdict && check.verdict !== "no_warning_signs" && (
        <p className="notice">
          {say("Twijfelt u? Bel het bedrijf zelf, op het nummer van uw pas of afschrift. Nooit het nummer uit het bericht. Al betaald of gegevens gegeven? Bel meteen uw bank.", "Not sure? Call the company yourself, on the number from your card or statement. Never the number in the message. Already paid or gave details? Call your bank right away.")}
        </p>
      )}

      {check.deadline && deadline && (
        <div className="deadline">
          {say("Uiterste datum", "Deadline")}{check.deadlineWhat ? `: ${check.deadlineWhat}` : ""}
          <strong>{deadline.label}</strong>
          {reminder ? (
            <p className="hint" style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
              <IconCheck className="ico" />
              {say("Herinnering staat aan.", "Reminder is on.")} <Link href="/app/herinneringen">{say("Bekijken", "See it")}</Link>
            </p>
          ) : deadline.past ? null : !plan.tasteLeft.reminder ? (
            <FeatureUpsell>
              {say("Zet deze datum zelf in uw agenda. Met het gezinsabonnement herinnert Lettie u er op tijd aan, per e-mail en in de app.", "Put this date in your diary yourself. With the family plan Lettie reminds you in time, by email and in the app.")}
            </FeatureUpsell>
          ) : (
            <form action={remindFromCheckAction} style={{ marginTop: "0.75rem" }}>
              <input type="hidden" name="checkId" value={check.id} />
              <button className="lbtn" type="submit">
                <IconBell />
                {say("Herinner mij hieraan", "Remind me")}
              </button>
              {!plan.paying && <p className="hint">{say("Herinneringen horen bij het abonnement. Eén keer proberen is gratis.", "Reminders are part of the plan. One try is free.")}</p>}
            </form>
          )}
        </div>
      )}

      {!plan.paying && plan.freeLeft === 0 && plan.creditsLeft === 0 && (
        <FeatureUpsell>
          {say("Uw gratis vragen zijn nu op. Met het gezinsabonnement vraagt u onbeperkt.", "Your free questions are used up. With the family plan you ask as much as you like.")}
        </FeatureUpsell>
      )}

      {thread.length > 0 && (
        <>
          <h2>{say("Uw vervolgvragen", "Your follow-up questions")}</h2>
          {thread.map((t, i) => (
            <div key={i} className={`turn ${t.role}`}>
              <span className="who">{t.role === "user" ? say("U vroeg", "You asked") : "Lettie"}</span>
              <span data-verbatim>{t.text}</span>
            </div>
          ))}
        </>
      )}

      {check.reply && (asked < MAX_FOLLOW_UPS ? <FollowUp checkId={check.id} first={asked === 0} kind={check.kind} /> : (
        <p className="hint">{say("U heeft het maximum aantal vervolgvragen gesteld. Stel een nieuwe vraag op het beginscherm.", "You’ve asked the most follow-up questions possible. Ask a new question on the home screen.")}</p>
      ))}

      <p style={{ marginTop: "1.5rem" }}>
        <Link className="lbtn quiet wide" href="/app">
          {say("Iets anders vragen", "Ask something else")}
        </Link>
      </p>
      {check.reply && <ReportAnswer checkId={check.id} email={user.email ?? null} />}
    </>,
  );
}

export const instant = false;
