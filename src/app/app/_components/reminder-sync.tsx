import { getWebDeps } from "@/lib/web/deps";
import { inIphoneApp } from "@/lib/web/native";
import type { User } from "@/lib/types";
import { SendReminders } from "./send-reminders";

/** In the iPhone app: the phone itself also gives a notification at the right moment. */
export async function ReminderSync({ user }: { user: User | null }) {
  if (!(await inIphoneApp())) return null;
  // Signed out: the reminders of whoever was signed in leave this phone.
  if (!user || user.remindersOff) return <SendReminders items={[]} />;
  const deps = getWebDeps();
  const now = (deps.now?.() ?? new Date()).toISOString();
  const open = (await deps.store.listReminders(user.id)).filter((r) => r.channel === "web" && r.dueAt > now);
  open.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  // An iPhone keeps at most 64 planned notifications per app.
  return <SendReminders items={open.slice(0, 60).map((r) => ({ id: r.id, what: r.what, at: r.dueAt }))} />;
}
