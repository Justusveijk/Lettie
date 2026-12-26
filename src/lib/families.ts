import { newId, newStartCode } from "./privacy";
import type { Store } from "./store/types";
import type { Family, User } from "./types";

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

/**
 * Moves someone to another family, or out of one (null). What they allowed was for the people in the
 * old family, so it never comes along: the new family sees nothing and can't sign in for them until
 * they say so again, and sign-in links already made stop working.
 */
export async function moveToFamily(
  store: Store,
  user: User,
  familyId: string | null,
  allow: { shareWithFamily?: boolean; familyLinkBy?: string | null } = {},
): Promise<User> {
  if (user.familyId === familyId) return user;
  await store.revokeMemberLinks(user.id);
  return store.updateUser(user.id, { familyId, shareWithFamily: allow.shareWithFamily ?? false, familyLinkBy: allow.familyLinkBy ?? null });
}

/** wa.me link that pre-fills the START code, for the payer to forward to a parent. */
export function startLink(whatsappNumber: string, code: string): string {
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`START-${code}`)}`;
}
