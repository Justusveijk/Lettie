import { connection } from "next/server";
import { config } from "@/lib/config";

/** Tells iPhones that family links may open in the Lettie app when it is installed. */
export async function GET() {
  await connection();
  if (!config.appleTeamId) return new Response("Not found", { status: 404 });
  return Response.json({
    applinks: {
      details: [{ appIDs: [`${config.appleTeamId}.${config.appleBundleId}`], components: [{ "/": "/app/welkom" }, { "/": "/app/link" }] }],
    },
  });
}
