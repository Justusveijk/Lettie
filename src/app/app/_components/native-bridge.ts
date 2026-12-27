"use client";

/**
 * Talking to the phone app around these pages (mobile/src/bridge.ts has the other side).
 * In a normal browser there is nothing to talk to and every call says so.
 */

export interface NativeFile {
  name: string;
  type: string;
  base64: string;
}
export interface NativeProduct {
  id: string;
  price: string;
}
export interface NativeReminder {
  id: string;
  what: string;
  title?: string;
  body?: string;
  at: string;
}

interface Calls {
  /** The letter scanner. Empty when they closed it. */
  scan: { in: undefined; out: NativeFile[] };
  /** What someone sent to Lettie from another app, once. */
  takeShared: { in: undefined; out: { text: string; files: NativeFile[] } };
  products: { in: { ids: string[] }; out: NativeProduct[] };
  /** Resolves with the store's receipt, or null when they changed their mind. */
  buy: { in: { id: string; kind: "subs" | "in-app"; account: string }; out: string | null };
  /** The app may forget the purchase: Lettie has registered it. */
  finish: { in: { receipt: string }; out: null };
  /** Paid but not registered yet. Asks nothing of the person. */
  pending: { in: undefined; out: string[] };
  restore: { in: undefined; out: string[] };
  manageSubscription: { in: undefined; out: null };
  reminders: { in: { items: NativeReminder[] }; out: null };
}

type Bridge = { postMessage(message: string): void };
const bridge = () => (globalThis as { ReactNativeWebView?: Bridge }).ReactNativeWebView;

export const hasNative = () => !!bridge();

let count = 0;

export function native<K extends keyof Calls>(call: K, ...args: Calls[K]["in"] extends undefined ? [] : [Calls[K]["in"]]): Promise<Calls[K]["out"]> {
  const to = bridge();
  if (!to) return Promise.reject(new Error("not in the app"));
  const id = `${Date.now()}-${++count}`;
  return new Promise((resolve, reject) => {
    const onAnswer = (e: Event) => {
      const d = (e as CustomEvent<{ id: string; result?: unknown; error?: string }>).detail;
      if (d?.id !== id) return;
      window.removeEventListener("lettie:answer", onAnswer);
      if (d.error) reject(new Error(d.error));
      else resolve(d.result as Calls[K]["out"]);
    };
    window.addEventListener("lettie:answer", onAnswer);
    to.postMessage(JSON.stringify({ id, call, args: args[0] ?? null }));
  });
}

export function toFile(f: NativeFile): File {
  const raw = atob(f.base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new File([bytes], f.name, { type: f.type });
}
