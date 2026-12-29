import { formOf, sayIn } from "@/lib/lang";
import { titled } from "@/lib/web/page-lang";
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
import { BackLink } from "../_components/back-link";
import { AddReminder } from "./add-reminder";

export const generateMetadata = titled("Herinneringen", "Reminders");

export default async function Reminders() {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const all = await getWebDeps().store.listReminders(user.id, { includeDone: true });
  const open = all.filter((r) => !r.doneAt);
  const done = all.filter((r) => r.doneAt);
  const plan = await planView(user);

  return addressed(
    formOf(user),
    <>
      <BackLink href="/app/alles">{say("Alles", "All")}</BackLink>
      <h1>{say("Herinneringen", "Reminders")}</h1>
      <ReminderSync user={user} />
      <p className="lapp-lede">
        {user.email && !user.remindersOff
          ? say(
              `Lettie mailt u ${config.reminderDaysBefore} dagen van tevoren, om ${config.reminderHour} uur.`,
              `Lettie emails you ${config.reminderDaysBefore} days ahead, at ${config.reminderHour} in the morning.`,
            )
          : say("Hier ziet u wat er binnenkort moet gebeuren.", "Here you see what needs doing soon.")}
      </p>

      {open.length === 0 ? (
        <p className="empty">{say("Nog geen herinneringen.", "No reminders yet.")}</p>
      ) : (
        <ul className="llist">
          {open.map((r) => {
            const w = whenText(r.deadline, user);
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
                        {say("Brief bekijken", "See the letter")}
                      </Link>
                    )}
                  </span>
                  <form action={toggleReminderAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="done" value="1" />
                    <button className="lbtn quiet small" type="submit">
                      {say("Gedaan", "Done")}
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
          {say("Uw gratis herinnering is gebruikt. Met het gezinsabonnement zet u er zoveel als u wilt.", "Your free reminder is used. With the family plan you can set as many as you like.")}
        </FeatureUpsell>
      )}

      {done.length > 0 && (
        <>
          <h2>{say("Gedaan", "Done")}</h2>
          <ul className="llist">
            {done.map((r) => (
              <li key={r.id}>
                <div className="row" style={{ flexWrap: "wrap" }}>
                  <span className="main">
                    <span className="title" style={{ textDecoration: "line-through", color: "var(--muted)" }}>
                      {r.what}
                    </span>
                    <span className="meta">{whenText(r.deadline, user).label}</span>
                  </span>
                  <form action={toggleReminderAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="done" value="0" />
                    <button className="linkbtn" type="submit">
                      {say("Terugzetten", "Put back")}
                    </button>
                  </form>
                  <form action={deleteReminderAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <button className="linkbtn" type="submit">
                      {say("Weghalen", "Remove")}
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
