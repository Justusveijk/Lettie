import { connection } from "next/server";
import { config } from "@/lib/config";
import { mollieMode, serviceStatus } from "@/lib/deps";

/** Shows which services are live and which are stand-ins. No secrets, no data. */
export async function GET() {
  await connection();
  const services = serviceStatus();
  return Response.json({
    ok: true,
    freeChecks: config.freeChecks,
    model: config.model,
    services,
    mollieMode: mollieMode(),
    // The web app can go live without WhatsApp.
    readyForWebLaunch: mollieMode() === "live" && Object.entries(services).every(([k, v]) => v || k === "stripe" || k === "voice" || k === "whatsapp" || k === "apple" || k === "google"),
    readyForLaunch: mollieMode() === "live" && Object.entries(services).every(([k, v]) => v || k === "stripe" || k === "voice" || k === "apple" || k === "google"),
  });
}
