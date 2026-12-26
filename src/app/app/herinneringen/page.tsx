import { addressed } from "@/components/addressed";
import Link from "next/link";
import { config } from "@/lib/config";
import { getWebDeps } from "@/lib/web/deps";
import { planView } from "@/lib/web/plan-view";
import { requireUser } from "@/lib/web/session";
import { deleteReminderAction, toggleReminderAction } from "../actions";
import { whenText } from "../_components/format";
import { FeatureUpsell } from "../_components/upgrade";
import { ReminderSync } from "../_components/reminder-sync";
import { AddReminder } from "./add-reminder";

export const metadata = { title: "Herinneringen" };

export default async function Reminders() {
  const user = await requireUser();
  const all = await getWebDeps().store.listReminders(user.id, { includeDone: true });
  const open = all.filter((r) => !r.doneAt);
  const done = all.filter((r) => r.doneAt);
  const plan = await planView(user);

  return addressed(
    user.addressForm,
    <>
      <h1>Herinneringen</h1>
      <ReminderSync user={user} />
      <p className="lapp-lede">
        {user.email && !user.remindersOff
          ? `Lettie mailt u ${config.reminderDaysBefore} dagen van tevoren, om ${config.reminderHour} uur.`
          : "Hier ziet u wat er binnenkort moet gebeuren."}
      </p>

      {open.length === 0 ? (
        <p className="empty">Geen herinneringen. Als een brief een datum heeft, kan Lettie u eraan herinneren.</p>
      ) : (
        <ul className="llist">
          {open.map((r) => {
            const w = whenText(r.deadline);
            return (
              <li key={r.id}>
                <div className="row" style={{ flexWrap: "wrap" }}>
                  <span className="main">
                    <span className="title" data-verbatim>{r.what}</span>
                    <span className="meta" style={w.urgent ? { color: "var(--alert)", fontWeight: 700 } : undefined}>
                      {w.label}
                    </span>
                    {r.checkId && (
                      <Link href={`/app/vraag/${r.checkId}`} className="meta">
                        Brief bekijken
                      </Link>
                    )}
                  </span>
                  <form action={toggleReminderAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="done" value="1" />
                    <button className="lbtn small" type="submit">
                      Gedaan
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {plan.tasteLeft.reminder ? (
        <AddReminder trial={!plan.paying} />
      ) : (
        <FeatureUpsell>
          U heeft uw gratis herinnering al gebruikt. Met het gezinsabonnement zet u zoveel herinneringen als u wilt, en Lettie zet ze
          zelf klaar bij elke brief met een datum.
        </FeatureUpsell>
      )}

      {done.length > 0 && (
        <>
          <h2>Gedaan</h2>
          <ul className="llist">
            {done.map((r) => (
              <li key={r.id}>
                <div className="row" style={{ flexWrap: "wrap" }}>
                  <span className="main">
                    <span className="title" style={{ textDecoration: "line-through", color: "var(--muted)" }}>
                      {r.what}
                    </span>
                    <span className="meta">{whenText(r.deadline).label}</span>
                  </span>
                  <form action={toggleReminderAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="done" value="0" />
                    <button className="linkbtn" type="submit">
                      Terugzetten
                    </button>
                  </form>
                  <form action={deleteReminderAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <button className="linkbtn" type="submit">
                      Weghalen
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>,
  );
}

export const instant = false;
