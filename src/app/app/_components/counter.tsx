"use client";

import { useAddressForm, useSay } from "@/components/address-context";
import { forPerson } from "@/lib/address";
import type { Counter } from "@/lib/web/plan-view";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Top right on every screen: the questions left, or that there is no limit. A tap opens the plan. */
export function QuestionCounter({ start }: { start: Counter }) {
  const say = useSay();
  const form = useAddressForm();
  const path = usePathname();
  /** The number from after the page was made. A newer `start` (the page was refreshed) wins again. */
  const [later, setLater] = useState<{ start: Counter; now: Counter } | null>(null);
  const shown = later?.start === start ? later.now : start;

  const seen = useRef(path);
  useEffect(() => {
    if (seen.current === path) return;
    seen.current = path;
    let stopped = false;
    fetch("/api/app/left", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Counter>) : null))
      .then((now) => now && !stopped && setLater({ start, now }))
      .catch(() => {}); // no internet for a moment: the number stays as it was
    return () => {
      stopped = true;
    };
  }, [path, start]);

  if (path === "/app/begin") return null;
  const { unlimited, left } = shown;
  const text = unlimited ? say("Onbeperkt", "Unlimited") : left === 1 ? say("1 vraag", "1 question") : say(`${left} vragen`, `${left} questions`);
  const label = unlimited ? say("Onbeperkt vragen. Bekijk uw abonnement", "Unlimited questions. See your plan") : say(`${text} over. Bekijk het abonnement`, `${text} left. See the plan`);
  return (
    <Link href="/app/abonnement" className="lapp-count" data-empty={!unlimited && left === 0 ? "" : undefined} aria-label={forPerson(form, label)}>
      {text}
    </Link>
  );
}
