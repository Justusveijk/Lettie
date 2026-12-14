import Link from "next/link";
import { notFound } from "next/navigation";
import { MAX_FOLLOW_UPS } from "@/lib/web/ask";
import { getWebDeps } from "@/lib/web/deps";
import { requireUser } from "@/lib/web/session";
import { remindFromCheckAction } from "../../actions";
import { kindLabel, shortDate, verdictFor, whenText } from "../../_components/format";
import { IconBell, IconCheck, IconShield, IconWarn } from "../../_components/icons";
import { FollowUp } from "./follow-up";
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
  const thread = check.thread ?? [];
  const asked = thread.filter((t) => t.role === "user").length;
  const deadline = check.deadline ? whenText(check.deadline) : null;
  const verdict = verdictFor(check);
  const readText = [verdict ?? "", check.reply ?? "", ...thread.map((t) => t.text)].join("\n\n");

  return (
    <>
      <p className="hint" style={{ marginTop: 0 }}>
        <Link href="/app/geschiedenis">‹ Eerder gevraagd</Link> · {kindLabel(check)} · {shortDate(check.createdAt)}
      </p>
      <h1 style={{ fontSize: "1.8rem" }}>{check.summary}</h1>

      {check.verdict && (
        <div className={`verdict ${check.verdict}`} role="status">
          {check.verdict === "no_warning_signs" ? <IconShield /> : <IconWarn />}
          {verdict}
        </div>
      )}

      {check.reply ? (
        <div className="lcard">
          <p className="answer">{check.reply}</p>
          <ReadAloud text={readText} />
        </div>
      ) : (
        <p className="empty">
          {check.channel === "web"
            ? "Dit antwoord is gewist, omdat ‘Antwoorden bewaren’ uit staat. Alleen de korte samenvatting is er nog."
            : "Dit antwoord kreeg u via WhatsApp. Daar staat het nog in het gesprek met Lettie; hier bewaren we alleen de korte samenvatting."}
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
          ) : !deadline.past ? (
            <form action={remindFromCheckAction} style={{ marginTop: "0.75rem" }}>
              <input type="hidden" name="checkId" value={check.id} />
              <button className="lbtn" type="submit">
                <IconBell />
                Herinner mij hieraan
              </button>
            </form>
          ) : null}
        </div>
      )}

      {thread.length > 0 && (
        <>
          <h2>Uw vervolgvragen</h2>
          {thread.map((t, i) => (
            <div key={i} className={`turn ${t.role}`}>
              <span className="who">{t.role === "user" ? "U vroeg" : "Lettie"}</span>
              {t.text}
            </div>
          ))}
        </>
      )}

      {check.reply && (asked < MAX_FOLLOW_UPS ? <FollowUp checkId={check.id} first={asked === 0} /> : (
        <p className="hint">U heeft het maximum aantal vervolgvragen gesteld. Stel een nieuwe vraag op het beginscherm.</p>
      ))}

      <p style={{ marginTop: "1.5rem" }}>
        <Link className="lbtn quiet wide" href="/app">
          Iets anders vragen
        </Link>
      </p>
    </>
  );
}

export const instant = false;
