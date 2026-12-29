import type { Shared } from './shared';
import { planReminders, type Reminder } from './reminders';
import { scanLetter } from './scan';
import * as store from './store';

/**
 * What Lettie's web pages may ask of the phone. The web side, with the same names, is
 * src/app/app/_components/native-bridge.ts. A phone keeps an old app for a long time while the
 * pages change at once, so never rename a call or change its answer; add a new one.
 */
export interface Handlers {
  takeShared(): Shared;
  open(url: string): void;
}

export interface Message {
  id: string;
  call: string;
  args: Record<string, unknown> | null;
}

export function parseMessage(data: string): Message | null {
  try {
    const m = JSON.parse(data) as Partial<Message>;
    return typeof m.id === 'string' && typeof m.call === 'string' ? { id: m.id, call: m.call, args: m.args ?? null } : null;
  } catch {
    return null;
  }
}

export async function answer({ call, args }: Message, on: Handlers): Promise<unknown> {
  const a = args ?? {};
  switch (call) {
    case 'scan':
      return scanLetter();
    case 'takeShared':
      return on.takeShared();
    case 'products':
      return store.products(a.ids as string[]);
    case 'buy':
      return store.buy(a.id as string, a.kind as 'subs' | 'in-app', a.account as string);
    case 'finish':
      await store.finish(a.receipt as string);
      return null;
    case 'pending':
      return store.pending();
    case 'restore':
      return store.restore();
    case 'manageSubscription':
      await store.manageSubscription();
      return null;
    case 'reminders':
      await planReminders(a.items as Reminder[]);
      return null;
    case 'open':
      on.open(a.url as string);
      return null;
    default:
      throw new Error(`unknown call ${call}`);
  }
}

/** Script that hands something to the page. JSON is valid JavaScript, so nothing in it can run. */
export const send = (event: string, detail: unknown = null) =>
  `window.dispatchEvent(new CustomEvent(${JSON.stringify(event)},{detail:${JSON.stringify(detail)}}));true;`;

/**
 * Links to anything but the app's own pages (terms, privacy, other sites, mail, phone numbers) open
 * outside. The pages move without loading, so the app would not notice those taps by itself.
 */
export const LINKS_OUTSIDE = `(function(){
  document.addEventListener('click',function(e){
    var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;
    if(!a)return;
    var u=new URL(a.href,location.href);
    if(u.origin===location.origin&&(u.pathname==='/app'||u.pathname.indexOf('/app/')===0))return;
    e.preventDefault();e.stopPropagation();
    window.ReactNativeWebView.postMessage(JSON.stringify({id:'open',call:'open',args:{url:u.href}}));
  },true);
})();true;`;

/**
 * Runs before every page. The app shows its own opening (src/Opening.tsx), so the page is told that
 * Lettie is already open and leaves out the one it has for older versions of the app.
 */
export const BEFORE_PAGE = `try{sessionStorage.setItem('lettie-opened','1')}catch(e){}
${LINKS_OUTSIDE}`;
