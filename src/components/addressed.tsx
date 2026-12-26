import { cloneElement, isValidElement, type ReactNode } from "react";
import { toJe, type AddressForm } from "@/lib/address";

/** Attributes people read or hear. Other attributes (names, links, values) stay as they are. */
const TEXT_PROPS = ["placeholder", "aria-label", "title", "alt"];

function walk(node: ReactNode): ReactNode {
  if (typeof node === "string") return toJe(node);
  if (Array.isArray(node)) return node.map(walk);
  if (!isValidElement<Record<string, unknown>>(node)) return node;
  const { props } = node;
  if (props["data-verbatim"]) return node;
  const next: Record<string, unknown> = {};
  for (const p of TEXT_PROPS) if (typeof props[p] === "string") next[p] = toJe(props[p]);
  const children = props.children as ReactNode;
  if (children === undefined || typeof children === "function") return cloneElement(node, next);
  // Spread, so React keeps treating fixed children as fixed (no missing-key warnings).
  return Array.isArray(children) ? cloneElement(node, next, ...children.map(walk)) : cloneElement(node, next, walk(children));
}

/**
 * A page written with "u", the way this person wants to be addressed. Components used inside have
 * their own text and call this themselves. Put `data-verbatim` on anything that isn't our own
 * sentence: answers, letters Lettie wrote, what people typed.
 */
export function addressed(form: AddressForm | null | undefined, page: ReactNode): ReactNode {
  return form === "je" ? walk(page) : page;
}
