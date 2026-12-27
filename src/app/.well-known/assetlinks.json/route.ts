import { connection } from "next/server";
import { config } from "@/lib/config";

/** Tells Android phones that family links may open in the Lettie app when it is installed. */
export async function GET() {
  await connection();
  const fingerprints = config.googleCertFingerprints;
  if (!fingerprints.length) return new Response("Not found", { status: 404 });
  return Response.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: config.googlePackage, sha256_cert_fingerprints: fingerprints },
    },
  ]);
}
