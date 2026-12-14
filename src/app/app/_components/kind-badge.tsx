import type { Check } from "@/lib/types";
import { IconFile, IconQuestion, IconShield, IconWarn } from "./icons";

export function KindBadge({ check }: { check: Pick<Check, "kind" | "verdict"> }) {
  if (check.kind === "scam_check" || check.kind === "shop_check") {
    const v = check.verdict ?? "be_careful";
    return <span className={`badge ${v}`}>{v === "no_warning_signs" ? <IconShield /> : <IconWarn />}</span>;
  }
  return <span className="badge">{check.kind === "letter" ? <IconFile /> : <IconQuestion />}</span>;
}
