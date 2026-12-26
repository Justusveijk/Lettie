"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { registerReceipt } from "./apple-receipt";
import { hasNative, native } from "./native-bridge";

/** Paid, but Lettie didn't hear of it yet (no internet, or a parent approved it later): settled at the next start. */
export function PendingPurchases() {
  const router = useRouter();
  useEffect(() => {
    if (!hasNative()) return;
    (async () => {
      let any = false;
      for (const receipt of await native("pending")) any = (await registerReceipt(receipt)).ok || any;
      if (any) router.refresh();
    })().catch(() => {});
  }, [router]);
  return null;
}
