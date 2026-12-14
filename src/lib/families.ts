import { newId, newStartCode } from "./privacy";
import type { Store } from "./store/types";
import type { Family } from "./types";

export async function createPendingFamily(store: Store, opts: { email: string | null; currency: "EUR" | "USD" }): Promise<Family> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newStartCode();
    if (await store.getFamilyByStartCode(code)) continue;
    return store.createFamily({
      id: newId(),
      startCode: code,
      status: "pending",
      provider: null,
      providerCustomerId: null,
      providerSubscriptionId: null,
      payerEmail: opts.email,
      currency: opts.currency,
      createdAt: new Date().toISOString(),
    });
  }
  throw new Error("could not create a unique start code");
}

/** wa.me link that pre-fills the START code, for the payer to forward to a parent. */
export function startLink(whatsappNumber: string, code: string): string {
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`START-${code}`)}`;
}
