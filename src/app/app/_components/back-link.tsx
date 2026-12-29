import Link from "next/link";
import { IconBack } from "./icons";

/** The way back at the top of a screen, large enough for a thumb. */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link className="backlink" href={href}>
      <IconBack />
      {children}
    </Link>
  );
}
