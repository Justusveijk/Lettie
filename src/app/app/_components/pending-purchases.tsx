"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { settlePending } from "./receipt";
import { hasNative } from "./native-bridge";

/** Paid, but Lettie didn't hear of it yet (no internet, or a parent approved it later): settled at the next start, or when they come back to the app. */
export function PendingPurchases() {
  const router = useRouter();
  useEffect(() => {
    if (!hasNative()) return;
    let busy = false;
    const settle = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        if ((await settlePending()).some((r) => r.ok)) router.refresh();
      } catch {
        /* the next time */
      }
      busy = false;
    };
    void settle();
    document.addEventListener("visibilitychange", settle);
    return () => document.removeEventListener("visibilitychange", settle);
  }, [router]);
  return null;
}
