import { cronAuthorized } from "@/lib/cron-auth";
import { getDeps } from "@/lib/deps";
import { sendDueReminders } from "@/lib/engine";
import { getWebDeps } from "@/lib/web/deps";
import { sendWebReminders } from "@/lib/web/reminders";

export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return new Response("Unauthorized", { status: 401 });
  const sent = await sendDueReminders(getDeps());
  const web = await sendWebReminders(getWebDeps());
  return Response.json({ sent, web });
}
