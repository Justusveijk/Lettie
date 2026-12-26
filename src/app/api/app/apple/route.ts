import { claimApplePurchase, getAppleVerifier } from "@/lib/apple";
import { getDeps, getPaymentProvider } from "@/lib/deps";
import { withinLimit } from "@/lib/limits";
import { currentUser } from "@/lib/web/session";

/** The iPhone app passes on what was just bought. The receipt is signed by Apple and checked here. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ ok: false, reason: "signed_out" }, { status: 401 });
  const deps = getDeps();
  if (!(await withinLimit(deps.store, `apple-claim:${user.id}`, 3600, 60))) return Response.json({ ok: false, reason: "busy" }, { status: 429 });
  const raw = await request.text();
  if (raw.length > 20_000) return Response.json({ ok: false, reason: "invalid" }, { status: 400 });
  let receipt: unknown;
  try {
    receipt = (JSON.parse(raw) as { receipt?: unknown }).receipt;
  } catch {
    /* handled below */
  }
  if (typeof receipt !== "string") return Response.json({ ok: false, reason: "invalid" }, { status: 400 });
  return Response.json(await claimApplePurchase(deps, getAppleVerifier(), getPaymentProvider("EUR"), user, receipt));
}
