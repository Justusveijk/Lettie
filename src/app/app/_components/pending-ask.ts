/**
 * The last question, kept in the browser for a short while. So the ask screen can start empty again
 * and still say where the answer is: also when the phone dropped the connection (screen locked,
 * app in the background, bad signal) or closed the page while Lettie was working.
 */
const KEY = "lettie-pending-ask";
/** The server gives up after 2 minutes; a little longer here before saying it didn't work. */
export const GIVE_UP_MS = 150_000;
/** How long a question counts as "just now". */
export const JUST_NOW_MS = 15 * 60_000;

export type LastAsk = { rid: string; at: number; done?: boolean };

export function readLastAsk(now = Date.now()): LastAsk | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "null") as LastAsk | null;
    if (!p?.rid || typeof p.at !== "number") return null;
    if (now - p.at > JUST_NOW_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return { rid: p.rid, at: p.at, done: p.done === true };
  } catch {
    return null;
  }
}

export function saveLastAsk(p: LastAsk | null) {
  try {
    if (p) localStorage.setItem(KEY, JSON.stringify(p));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: no reminder of the last question, asking still works */
  }
}
