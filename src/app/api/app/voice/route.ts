import { spokenParts } from "@/app/app/_components/spoken";
import { LIMITS, withinLimit } from "@/lib/limits";
import { hasVoice, speak } from "@/lib/speech/voice";
import { getWebDeps } from "@/lib/web/deps";
import { currentUser } from "@/lib/web/session";

export const maxDuration = 60;

/**
 * One piece of an answer, read aloud: ?vraag=<answer>&deel=<piece>. It reads only the person's own
 * saved answers, never text from the request. The sound is made on this server and is not stored.
 * On any error the page falls back to the phone's own voice.
 */
export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "signed_out" }, { status: 401 });
  const { store, log } = getWebDeps();
  if (!hasVoice()) {
    log?.("web_read_aloud_unavailable");
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
  const query = new URL(request.url).searchParams;
  const check = await store.getCheck(query.get("vraag") ?? "");
  if (!check?.reply || check.userId !== user.id) return Response.json({ error: "not_found" }, { status: 404 });
  const part = spokenParts(check)[Number(query.get("deel") ?? 0)];
  if (!part) return Response.json({ error: "not_found" }, { status: 404 });

  const { window, limit } = LIMITS.spokenPartsPerUserPerDay;
  if (!(await withinLimit(store, `tts:${user.id}`, window, limit))) {
    log?.("security_rate_limited", { gate: "read_aloud" });
    return Response.json({ error: "too_many" }, { status: 429 });
  }
  try {
    const sound = await speak(part);
    return new Response(new Uint8Array(sound), { headers: { "Content-Type": "audio/wav" } });
  } catch (err) {
    log?.("web_read_aloud_failed", { error: String(err).slice(0, 200) });
    return Response.json({ error: "failed" }, { status: 502 });
  }
}
