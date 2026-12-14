import { config } from "@/lib/config";
import { ipKey, LIMITS, withinLimit } from "@/lib/limits";
import { getDeps, getSimulator, resetSimulator, serviceStatus } from "@/lib/deps";
import { MockTranscriber } from "@/lib/stt";
import { handleInbound, sendDueReminders } from "@/lib/engine";
import { newId } from "@/lib/privacy";
import type { InboundMessage } from "@/lib/types";

export const maxDuration = 180; // shop checks search the web first

type Global = typeof globalThis & { __lettieSimOffsetDays?: number };
const g = globalThis as Global;

/**
 * Local stand-in for WhatsApp. The simulator page posts here as if it were Meta, and gets
 * back exactly what Lettie would have sent. Off in production unless LETTIE_SIMULATOR=true.
 */
export async function POST(request: Request) {
  if (!config.simulatorEnabled) return new Response("Not found", { status: 404 });
  // On a deployed demo the simulator calls the real AI: cap it so a leaked URL can't run up a bill.
  if (process.env.NODE_ENV === "production") {
    const { window, limit } = LIMITS.simulatorPerIpPerHour;
    if (!(await withinLimit(getDeps().store, `sim:${ipKey(request.headers)}`, window, limit))) {
      return new Response("Too many requests", { status: 429 });
    }
  }
  if (Number(request.headers.get("content-length") ?? 0) > 6 * 1024 * 1024) return new Response("Too large", { status: 413 });
  const body = (await request.json()) as {
    action: "message" | "open" | "reset" | "advance" | "state" | "poll";
    from?: string;
    text?: string;
    buttonId?: string;
    buttonTitle?: string;
    file?: { dataUrl: string; name: string };
    voice?: boolean;
    /** What the browser heard while recording; stands in for speech-to-text when none is configured. */
    transcript?: string;
    days?: number;
  };

  if (body.action === "reset") {
    resetSimulator();
    g.__lettieSimOffsetDays = 0;
    return Response.json({ ok: true });
  }

  const sim = getSimulator();
  const offset = () => (g.__lettieSimOffsetDays ?? 0) * 24 * 3600 * 1000;
  const deps = { ...sim.deps, now: () => new Date(Date.now() + offset()) };

  if (body.action === "advance") {
    g.__lettieSimOffsetDays = (g.__lettieSimOffsetDays ?? 0) + (body.days ?? 1);
    const sent = await sendDueReminders(deps);
    return Response.json({ outbound: sim.wa.drain(), sent, simulatedDate: deps.now().toISOString() });
  }

  if (body.action === "poll") return Response.json({ outbound: sim.wa.drain() });

  if (body.action === "state") {
    const user = body.from ? await sim.store.getUserByPhone(body.from) : null;
    const family = user?.familyId ? await sim.store.getFamily(user.familyId) : null;
    return Response.json({ user, family, reminders: [...sim.store.reminders.values()].filter((r) => r.userId === user?.id) });
  }

  const from = (body.from ?? "31612345678").replace(/\D/g, "");
  const base = { id: `sim_${newId()}`, from, timestamp: Math.floor(deps.now().getTime() / 1000) };
  let msg: InboundMessage;
  if (body.action === "open") {
    // Like WhatsApp's request_welcome: the chat was opened, nothing typed yet.
    msg = { ...base, kind: "welcome" };
  } else if (body.buttonId) {
    msg = { ...base, kind: "button", buttonId: body.buttonId, text: body.buttonTitle };
  } else if (body.voice) {
    const mediaId = `sim_media_${newId()}`;
    const audio = body.file?.dataUrl.match(/^data:([^;,]+)[^,]*;base64,(.*)$/);
    const mimeType = audio ? audio[1] : "audio/ogg";
    sim.wa.media.set(mediaId, { data: audio ? Buffer.from(audio[2], "base64") : Buffer.from("fake-ogg"), mimeType });
    msg = { ...base, kind: "audio", mediaId, mimeType };
    if (!serviceStatus().voice && body.transcript?.trim()) deps.transcriber = new MockTranscriber(body.transcript.trim());
  } else if (body.file) {
    const match = body.file.dataUrl.match(/^data:([^;]+);base64,(.*)$/);
    if (!match) return new Response("bad file", { status: 400 });
    const mediaId = `sim_media_${newId()}`;
    sim.wa.media.set(mediaId, { data: Buffer.from(match[2], "base64"), mimeType: match[1] });
    msg = { ...base, kind: match[1] === "application/pdf" ? "document" : "image", mediaId, mimeType: match[1], caption: body.text || undefined };
  } else {
    msg = { ...base, kind: "text", text: body.text ?? "" };
  }

  await handleInbound(deps, msg);
  return Response.json({ outbound: sim.wa.drain() });
}
