import { getWebDeps } from "@/lib/web/deps";
import { reminderText } from "@/lib/web/reminders";
import { inPhoneApp } from "@/lib/web/native";
import type { User } from "@/lib/types";
import { SendReminders } from "./send-reminders";

/** In the phone app: the phone itself also gives a notification at the right moment. */
export async function ReminderSync({ user }: { user: User | null }) {
  if (!(await inPhoneApp())) return null;
  // Signed out: the reminders of whoever was signed in leave this phone.
  if (!user || user.remindersOff) return <SendReminders items={[]} />;
  const deps = getWebDeps();
  const now = (deps.now?.() ?? new Date()).toISOString();
  const open = (await deps.store.listReminders(user.id)).filter((r) => r.channel === "web" && r.dueAt > now);
  open.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  // An iPhone keeps at most 64 planned notifications per app.
  const items = open.slice(0, 60).map((r) => {
    const { title, body } = reminderText(r, new Date(r.dueAt), user);
    // `what` is all that the first version of the app shows, under its own title.
    return { id: r.id, what: `${title}\n${body}`, title, body, at: r.dueAt };
  });
  return <SendReminders items={items} />;
}
