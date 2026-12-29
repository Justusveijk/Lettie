"use client";

import { native } from "./native-bridge";

/** Lettie checks the receipt with Apple or Google. Only then (or when it is over) may the phone forget the purchase, so a lost connection loses nothing. */
export async function registerReceipt(receipt: string): Promise<{ ok: boolean; reason?: string }> {
  const res = await fetch(receipt.startsWith("google:") ? "/api/app/google" : "/api/app/apple", { method: "POST", body: JSON.stringify({ receipt }) });
  const json = (await res.json()) as { ok: boolean; reason?: string };
  if (json.ok || json.reason === "ended") await native("finish", { receipt });
  return json;
}

/** Purchases that were paid but never reached Lettie, now registered. */
export async function settlePending(): Promise<{ ok: boolean; reason?: string }[]> {
  const results = [];
  for (const receipt of await native("pending")) results.push(await registerReceipt(receipt));
  return results;
}
