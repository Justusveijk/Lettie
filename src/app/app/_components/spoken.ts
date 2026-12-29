import type { Lang } from "@/lib/config";
import { speechParts } from "@/lib/speech/text";
import type { Check } from "@/lib/types";
import { verdictFor } from "./format";

/** What "Voorlezen" reads: the verdict, the answer and the follow-up questions. Not the draft letter. */
export function spokenText(check: Pick<Check, "kind" | "verdict" | "reply" | "thread">, lang: Lang): string {
  const thread = (check.thread ?? []).filter((t) => t.role !== "draft");
  return [verdictFor(check, lang) ?? "", check.reply ?? "", ...thread.map((t) => t.text)].join("\n\n");
}

/** The same text in the pieces that Lettie's voice says one by one. That voice speaks Dutch only. */
export const spokenParts = (check: Parameters<typeof spokenText>[0]): string[] => speechParts(spokenText(check, "nl"));
