import { getAppleVerifier, handleAppleNotification } from "@/lib/apple";
import { getDeps, getPaymentProvider } from "@/lib/deps";
import { VerificationException } from "@apple/app-store-server-library";

/** Apple's server reports renewals, failed payments, cancelling and refunds. Non-200 makes Apple try again. */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 100_000) return new Response("Bad request", { status: 400 });
  let payload: unknown;
  try {
    payload = (JSON.parse(raw) as { signedPayload?: unknown }).signedPayload;
  } catch {
    /* handled below */
  }
  if (typeof payload !== "string") return new Response("Bad request", { status: 400 });
  const deps = getDeps();
  try {
    await handleAppleNotification(deps, getAppleVerifier(), getPaymentProvider("EUR"), payload);
  } catch (err) {
    if (!(err instanceof VerificationException)) throw err;
    deps.log?.("security_apple_bad_signature");
    return new Response("Invalid signature", { status: 401 });
  }
  return new Response("OK");
}
