import { claimGooglePurchase } from "@/lib/google";
import { getGooglePlay } from "@/lib/google-play";
import { getDeps, getPaymentProvider } from "@/lib/deps";
import { withinLimit } from "@/lib/limits";
import { currentUser } from "@/lib/web/session";

/** The Android app passes on what was just bought. What it really is, Google tells us. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ ok: false, reason: "signed_out" }, { status: 401 });
  const play = getGooglePlay();
  if (!play) return Response.json({ ok: false, reason: "not_ready" }, { status: 503 });
  const deps = getDeps();
  if (!(await withinLimit(deps.store, `google-claim:${user.id}`, 3600, 60))) return Response.json({ ok: false, reason: "busy" }, { status: 429 });
  const raw = await request.text();
  let receipt: unknown;
  try {
    receipt = raw.length <= 5_000 ? (JSON.parse(raw) as { receipt?: unknown }).receipt : null;
  } catch {
    /* handled below */
  }
  // "google:<product>:<token>", as the app makes it (mobile/src/store.ts).
  const [, productId, token] = (typeof receipt === "string" && receipt.match(/^google:([\w.]{1,150}):([\w.~-]{10,2000})$/)) || [];
  if (!productId || !token) return Response.json({ ok: false, reason: "invalid" }, { status: 400 });
  return Response.json(await claimGooglePurchase(deps, play, getPaymentProvider("EUR"), user, productId, token));
}
