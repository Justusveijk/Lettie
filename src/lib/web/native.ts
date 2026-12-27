import { headers } from "next/headers";
import type { AppStore } from "../app-stores";

/** The phone app opens these same pages and says so in its browser name (mobile/src/config.ts). */
export const APP_AGENT = "LettieApp/";

/** Whose store the app around this page came from. Null in a normal browser. */
export async function inPhoneApp(): Promise<AppStore | null> {
  const agent = (await headers()).get("user-agent") ?? "";
  if (!agent.includes(APP_AGENT)) return null;
  return agent.includes("Android") ? "google" : "apple";
}
