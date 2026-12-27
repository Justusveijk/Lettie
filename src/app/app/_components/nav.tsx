"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconAsk, IconBell, IconFamily, IconHistory } from "./icons";

const tabs = [
  { href: "/app", label: "Vraag", Icon: IconAsk, match: (p: string) => p === "/app" || p.startsWith("/app/vraag") },
  { href: "/app/geschiedenis", label: "Eerder", Icon: IconHistory, match: (p: string) => p.startsWith("/app/geschiedenis") },
  { href: "/app/herinneringen", label: "Herinneringen", Icon: IconBell, match: (p: string) => p.startsWith("/app/herinneringen") },
  { href: "/app/familie", label: "Familie", Icon: IconFamily, match: (p: string) => p.startsWith("/app/familie") },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="lapp-nav" aria-label="Menu">
      <ul>
        {tabs.map(({ href, label, Icon, match }) => (
          <li key={href}>
            <Link href={href} aria-current={match(path) ? "page" : undefined}>
              <Icon />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** One link: the subscription is the first line under Instellingen. */
export function TopLinks() {
  const path = usePathname();
  return (
    <div className="lapp-toplinks">
      <Link href="/app/instellingen" aria-current={path.startsWith("/app/instellingen") ? "page" : undefined}>
        Instellingen
      </Link>
    </div>
  );
}
