import { handleGoogleMessage, type GoogleMessage } from "@/lib/google";
import { getGooglePlay } from "@/lib/google-play";
import { getDeps, getPaymentProvider } from "@/lib/deps";

/** Google reports that something changed about a purchase (through Pub/Sub). Non-200 makes Google try again. */
export async function POST(request: Request) {
  const play = getGooglePlay();
  if (!play) return new Response("Google Play not configured", { status: 503 });
  const deps = getDeps();
  const raw = await request.text();
  if (raw.length > 100_000) return new Response("Bad request", { status: 400 });
  if (!(await play.isFromGoogle(request.headers.get("authorization")))) {
    deps.log?.("security_google_bad_signature");
    return new Response("Invalid signature", { status: 401 });
  }
  let message: GoogleMessage;
  try {
    const data = (JSON.parse(raw) as { message?: { data?: string } }).message?.data ?? "";
    message = JSON.parse(Buffer.from(data, "base64").toString("utf8")) as GoogleMessage;
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  await handleGoogleMessage(deps, play, getPaymentProvider("EUR"), message);
  return new Response("OK");
}
