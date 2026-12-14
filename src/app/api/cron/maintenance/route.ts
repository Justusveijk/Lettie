import { cronAuthorized } from "@/lib/cron-auth";
import { getDeps } from "@/lib/deps";
import { maintenance } from "@/lib/engine";
import { getWebDeps } from "@/lib/web/deps";
import { forgetOldAnswers } from "@/lib/web/reminders";

export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return new Response("Unauthorized", { status: 401 });
  const result = await maintenance(getDeps());
  const answersForgotten = await forgetOldAnswers(getWebDeps());
  // Retention: expired sessions and sign-in secrets, old limit counters, people who never said yes.
  const purgedExpired = await getDeps().store.purgeExpired(new Date());
  return Response.json({ ...result, answersForgotten, purgedExpired });
}
