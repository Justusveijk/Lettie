import { addressed } from "@/components/addressed";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MAX_FOLLOW_UPS } from "@/lib/web/ask";
import { getWebDeps } from "@/lib/web/deps";
import { planView } from "@/lib/web/plan-view";
import { requireUser } from "@/lib/web/session";
import { remindFromCheckAction } from "../../actions";
import { kindLabel, shortDate, verdictFor, whenText } from "../../_components/format";
import { IconBell, IconCheck, IconShield, IconWarn } from "../../_components/icons";
import { FeatureUpsell } from "../../_components/upgrade";
import { ReminderSync } from "../../_components/reminder-sync";
import { CopyDraft } from "./copy-draft";
import { FollowUp } from "./follow-up";
import { ReportAnswer } from "./report-answer";
import { spokenParts, spokenText } from "../../_components/spoken";
import { ReadAloud } from "./read-aloud";

export const metadata = { title: "Antwoord" };

export default async function Answer({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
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
  const deadline = check.deadline ? whenText(check.deadline) : null;
  const verdict = verdictFor(check);
  // Lettie's own voice speaks Dutch only.
  const parts = user.lang === "nl" && check.reply ? spokenParts(check) : [];

  return addressed(
    user.addressForm,
    <>
      <ReminderSync user={user} />
      <p className="hint" style={{ marginTop: 0 }}>
        <Link href="/app/geschiedenis">‹ Eerder gevraagd</Link> · {kindLabel(check)} · {shortDate(check.createdAt)}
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
          <ReadAloud id={check.id} text={spokenText(check)} parts={parts} />
        </div>
      ) : (
        <p className="empty">
          {check.channel === "web"
            ? "Dit antwoord is gewist, omdat ‘Antwoorden bewaren’ uit staat. Alleen de korte samenvatting is er nog."
            : "Dit antwoord kreeg u via WhatsApp. Daar staat het nog in het gesprek met Lettie; hier bewaren we alleen de korte samenvatting."}
        </p>
      )}

      {draft && <CopyDraft text={draft} />}
      {check.kind === "receipt" && (
        <p>
          <Link href="/app/bonnetjes">Al uw bonnen en garanties bekijken</Link>
        </p>
      )}

      {check.kind === "shop_check" && check.verdict && check.verdict !== "no_warning_signs" && (
        <p className="notice">Twijfelt u? Koop het liever bij een winkel die u kent, of betaal achteraf of met creditcard.</p>
      )}
      {check.kind === "scam_check" && check.verdict && check.verdict !== "no_warning_signs" && (
        <p className="notice">
          Twijfelt u? Bel het bedrijf zelf, op het nummer van uw pas of afschrift. Nooit het nummer uit het bericht. Al betaald of
          gegevens gegeven? Bel meteen uw bank.
        </p>
      )}

      {check.deadline && deadline && (
        <div className="deadline">
          Uiterste datum{check.deadlineWhat ? `: ${check.deadlineWhat}` : ""}
          <strong>{deadline.label}</strong>
          {reminder ? (
            <p className="hint" style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
              <IconCheck className="ico" />
              Herinnering staat aan. <Link href="/app/herinneringen">Bekijken</Link>
            </p>
          ) : deadline.past ? null : !plan.tasteLeft.reminder ? (
            <FeatureUpsell>
              Zet deze datum zelf in uw agenda. Met het gezinsabonnement herinnert Lettie u er op tijd aan, per e-mail en in de app.
            </FeatureUpsell>
          ) : (
            <form action={remindFromCheckAction} style={{ marginTop: "0.75rem" }}>
              <input type="hidden" name="checkId" value={check.id} />
              <button className="lbtn" type="submit">
                <IconBell />
                Herinner mij hieraan
              </button>
              {!plan.paying && <p className="hint">Herinneringen horen bij het abonnement. Eén keer proberen is gratis.</p>}
            </form>
          )}
        </div>
      )}

      {!plan.paying && plan.freeLeft === 0 && plan.creditsLeft === 0 && (
        <FeatureUpsell>
          Uw gratis vragen zijn nu op. Met het
          gezinsabonnement vraagt u onbeperkt.
        </FeatureUpsell>
      )}

      {thread.length > 0 && (
        <>
          <h2>Uw vervolgvragen</h2>
          {thread.map((t, i) => (
            <div key={i} className={`turn ${t.role}`}>
              <span className="who">{t.role === "user" ? "U vroeg" : "Lettie"}</span>
              <span data-verbatim>{t.text}</span>
            </div>
          ))}
        </>
      )}

      {check.reply && (asked < MAX_FOLLOW_UPS ? <FollowUp checkId={check.id} first={asked === 0} kind={check.kind} /> : (
        <p className="hint">U heeft het maximum aantal vervolgvragen gesteld. Stel een nieuwe vraag op het beginscherm.</p>
      ))}

      <p style={{ marginTop: "1.5rem" }}>
        <Link className="lbtn quiet wide" href="/app">
          Iets anders vragen
        </Link>
      </p>
      {check.reply && <ReportAnswer checkId={check.id} email={user.email ?? null} />}
    </>,
  );
}

export const instant = false;
