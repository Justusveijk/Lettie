import { headers } from "next/headers";

/** The iPhone app opens these same pages and says so in its browser name (mobile/src/config.ts). */
export const APP_AGENT = "LettieApp/";

export async function inIphoneApp(): Promise<boolean> {
  return ((await headers()).get("user-agent") ?? "").includes(APP_AGENT);
}
