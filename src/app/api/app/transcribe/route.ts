import { LIMITS, withinLimit } from "@/lib/limits";
import { getWebDeps } from "@/lib/web/deps";
import { currentUser } from "@/lib/web/session";

export const maxDuration = 60;

const MAX_AUDIO_BYTES = 4 * 1024 * 1024; // about 4 minutes of compressed speech

/**
 * Turns a spoken question into text. The text goes back into the question box so the user
 * can check it before sending; the recording is not stored.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "signed_out" }, { status: 401 });
  const { transcriber, log, store } = getWebDeps();
  if (!transcriber) return Response.json({ error: "unavailable" }, { status: 503 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_AUDIO_BYTES + 64 * 1024) return Response.json({ error: "too_long" }, { status: 413 });
  const { window, limit } = LIMITS.transcriptionsPerUserPerDay;
  if (!(await withinLimit(store, `stt:${user.id}`, window, limit))) {
    log?.("security_rate_limited", { gate: "transcribe" });
    return Response.json({ error: "too_many" }, { status: 429 });
  }
  const form = await request.formData();
  const audio = form.get("audio");
  if (!(audio instanceof File) || audio.size === 0) return Response.json({ error: "empty" }, { status: 400 });
  if (audio.size > MAX_AUDIO_BYTES) return Response.json({ error: "too_long" }, { status: 413 });
  try {
    const mime = (audio.type || "audio/webm").split(";")[0];
    const text = await transcriber.transcribe(Buffer.from(await audio.arrayBuffer()), mime, user.lang);
    log?.("web_voice_transcribed");
    return Response.json({ text });
  } catch (err) {
    log?.("web_voice_failed", { error: String(err).slice(0, 200) });
    return Response.json({ error: "failed" }, { status: 502 });
  }
}
