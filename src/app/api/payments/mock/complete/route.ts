import { connection } from "next/server";
import { config } from "@/lib/config";
import { getDeps, getSimulator } from "@/lib/deps";
import { applyPaymentEvent } from "@/lib/engine";

/** Fake checkout for local demos: marks the family paid and goes to the thank-you page. */
export async function GET(request: Request) {
  await connection();
  if (!config.simulatorEnabled) return new Response("Not found", { status: 404 });
  const url = new URL(request.url);
  const familyId = url.searchParams.get("family") ?? "";
  const next = url.searchParams.get("next") ?? "/";
  const event = { type: "activated" as const, familyId, customerId: `mock_cus_${familyId}`, subscriptionId: `mock_sub_${familyId}` };
  // Use the simulator's WhatsApp so the "payment done" message shows up in the simulator chat.
  const sim = getSimulator();
  await applyPaymentEvent({ ...getDeps(), wa: sim.wa }, event, "mock");
  return Response.redirect(new URL(next, url).toString(), 303);
}
