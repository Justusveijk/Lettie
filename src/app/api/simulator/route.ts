import { config } from "@/lib/config";
import { getSimulator, resetSimulator } from "@/lib/deps";
import { handleInbound, sendDueReminders } from "@/lib/engine";
import { newId } from "@/lib/privacy";
import type { InboundMessage } from "@/lib/types";

export const maxDuration = 60;

type Global = typeof globalThis & { __lettieSimOffsetDays?: number };
const g = globalThis as Global;

/**
 * Local stand-in for WhatsApp. The simulator page posts here as if it were Meta, and gets
 * back exactly what Lettie would have sent. Off in production unless LETTIE_SIMULATOR=true.
 */
export async function POST(request: Request) {
  if (!config.simulatorEnabled) return new Response("Not found", { status: 404 });
  const body = (await request.json()) as {
    action: "message" | "reset" | "advance" | "state" | "poll";
    from?: string;
    text?: string;
    buttonId?: string;
    buttonTitle?: string;
    file?: { dataUrl: string; name: string };
    voice?: boolean;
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
  if (body.buttonId) {
    msg = { ...base, kind: "button", buttonId: body.buttonId, text: body.buttonTitle };
  } else if (body.voice) {
    const mediaId = `sim_media_${newId()}`;
    sim.wa.media.set(mediaId, { data: Buffer.from("fake-ogg"), mimeType: "audio/ogg" });
    msg = { ...base, kind: "audio", mediaId, mimeType: "audio/ogg" };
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
