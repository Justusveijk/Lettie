import { connection } from "next/server";
import { config } from "@/lib/config";
import { getDeps, getSimulator, mockPaymentsAllowed } from "@/lib/deps";
import { clampExtra } from "@/lib/seats";
import { applyPaymentEvent } from "@/lib/engine";

/**
 * Fake checkout for local demos: marks the family paid and goes to the thank-you page.
 * Never available where a real database is connected in production, or anyone could make
 * any family "paid" by opening this URL.
 */
export async function GET(request: Request) {
  await connection();
  if (!config.simulatorEnabled || !mockPaymentsAllowed()) return new Response("Not found", { status: 404 });
  const url = new URL(request.url);
  const familyId = url.searchParams.get("family") ?? "";
  const next = url.searchParams.get("next") ?? "/";
  const event =
    url.searchParams.get("kind") === "pack"
      ? { type: "credits" as const, familyId, paymentId: `mock_pay_${crypto.randomUUID()}`, questions: config.packQuestions, amountCents: config.packEurCents }
      : { type: "activated" as const, familyId, customerId: `mock_cus_${familyId}`, subscriptionId: `mock_sub_${familyId}`, interval: url.searchParams.get("interval") === "year" ? ("year" as const) : ("month" as const), extraSeats: clampExtra(url.searchParams.get("extra")), payerEmail: url.searchParams.get("payer") ?? undefined };
  // Use the simulator's WhatsApp so the "payment done" message shows up in the simulator chat.
  const sim = getSimulator();
  await applyPaymentEvent({ ...getDeps(), wa: sim.wa }, event, "mock");
  return Response.redirect(safeRedirect(next, url), 303);
}

/** Only back to this site: an open redirect would let phishing mails borrow our domain. */
function safeRedirect(next: string, here: URL): string {
  try {
    const target = new URL(next, here);
    const allowed = [here.origin, new URL(config.baseUrl).origin];
    return allowed.includes(target.origin) ? target.toString() : new URL("/", here).toString();
  } catch {
    return new URL("/", here).toString();
  }
}
