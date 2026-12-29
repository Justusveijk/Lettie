"use client";

import type { Lang } from "@/lib/config";
import { sayIn } from "@/lib/lang";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
  return (
    <nav className="lapp-nav" aria-label="Menu">
      <ul>
        {tabs.map(({ href, label, Icon, match }) => (
          <li key={href}>
            <Link href={href} aria-current={match(path) ? "page" : undefined}>
              <Icon />
              {say(...label)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
