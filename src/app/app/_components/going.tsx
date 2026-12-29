"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useSay } from "@/components/address-context";

/** Quick screens show nothing. Only a screen that takes longer than this gets the line. */
const QUICK_MS = 350;
const GIVE_UP_MS = 15_000;

/**
 * The next screen takes its place in one go: until it is there, the current one stays (so no empty
 * page in between). When that takes a moment, a thin line under the top bar shows it is on its way.
 */
export function Going() {
  const say = useSay();
  const here = `${usePathname()}?${useSearchParams()}`;
  /** The screen they left when the line appeared; once `here` is another one, it is gone. */
  const [from, setFrom] = useState<string | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      // A link that Next handles has its own click cancelled. All others open by themselves.
      if (!a || !e.defaultPrevented) return;
      const to = new URL(a.href);
      if (to.origin !== location.origin || `${to.pathname}?${to.searchParams}` === here) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        setFrom(here);
        timer = setTimeout(() => setFrom(null), GIVE_UP_MS);
      }, QUICK_MS);
    };
    document.addEventListener("click", onClick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", onClick);
    };
  }, [here]);

  return from === here ? (
    <div className="lapp-going" role="status">
      <span className="sr-only">{say("Even laden…", "Loading…")}</span>
    </div>
  ) : null;
}
