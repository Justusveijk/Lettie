"use server";

import { headers } from "next/headers";
import { ipKey } from "@/lib/limits";
import { getWebDeps } from "@/lib/web/deps";
import { joinWaitlist, type WaitlistResult } from "@/lib/web/waitlist";

export interface WaitlistState {
  result?: WaitlistResult;
  /** What was typed, so nobody has to type it again after a mistake. */
  email?: string;
  name?: string;
}

export async function joinWaitlistAction(_prev: WaitlistState, form: FormData): Promise<WaitlistState> {
  const str = (k: string) => String(form.get(k) ?? "");
  const email = str("email");
  const name = str("name");
  const lang = form.get("lang") === "en" ? "en" : "nl";
  const result = await joinWaitlist(getWebDeps(), { email, name, lang, trap: str("extra") }, ipKey(await headers()));
  return { result, email, name };
}
