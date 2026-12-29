"use client";

import type { Lang } from "@/lib/config";
import { sayIn } from "@/lib/lang";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { IconAll, IconAsk, IconHistory } from "./icons";

/** Three at most: everything else has its place under "Alles". */
const tabs: { href: string; label: [nl: string, en: string]; Icon: typeof IconAll; match: (p: string) => boolean }[] = [
  { href: "/app", label: ["Vraag", "Ask"], Icon: IconAsk, match: (p: string) => p === "/app" || p.startsWith("/app/vraag") },
  { href: "/app/geschiedenis", label: ["Eerder", "Earlier"], Icon: IconHistory, match: (p: string) => p.startsWith("/app/geschiedenis") },
  {
    href: "/app/alles",
    label: ["Alles", "All"],
    Icon: IconAll,
    match: (p: string) => ["/app/alles", "/app/herinneringen", "/app/familie", "/app/bonnetjes", "/app/abonnement", "/app/instellingen"].some((x) => p.startsWith(x)),
  },
];

export function BottomNav({ lang }: { lang: Lang }) {
  const say = sayIn(lang);
  const path = usePathname();
  /** The button they just tapped: it lights up at once, also while its screen is still on its way. */
  const [tapped, setTapped] = useState<{ from: string; at: number } | null>(null);
  const at = tapped?.from === path ? tapped.at : tabs.findIndex((t) => t.match(path));
  return (
    <nav className="lapp-nav" aria-label="Menu">
      <div className="in">
        <span className="spot" style={{ "--at": Math.max(at, 0) } as CSSProperties} data-none={at < 0 ? "" : undefined} />
        <ul>
          {tabs.map(({ href, label, Icon }, i) => (
            <li key={href}>
              <Link href={href} aria-current={i === at ? "page" : undefined} onNavigate={() => setTapped(href === path ? null : { from: path, at: i })}>
                <Icon />
                {say(...label)}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
