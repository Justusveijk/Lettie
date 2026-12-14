import { cronAuthorized } from "@/lib/cron-auth";
import { getDeps } from "@/lib/deps";
import { sendDueReminders } from "@/lib/engine";

export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return new Response("Unauthorized", { status: 401 });
  const sent = await sendDueReminders(getDeps());
  return Response.json({ sent });
}
