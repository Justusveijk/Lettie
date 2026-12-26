import {
  ErrorCode,
  fetchProducts,
  finishTransaction,
  getAvailablePurchases,
  getPendingTransactionsIOS,
  initConnection,
  requestPurchase,
  restorePurchases,
  showManageSubscriptionsIOS,
  type Purchase,
} from 'expo-iap';

/**
 * The App Store. This side only sells and hands over Apple's signed receipt; whether someone has
 * the plan is decided by Lettie's server. A purchase is finished only after the server has it, so
 * nothing that was paid can get lost: Apple offers unfinished purchases again at every start.
 */

let connection: Promise<unknown> | null = null;
function connect() {
  connection ??= initConnection().catch((err) => {
    connection = null;
    throw err;
  });
  return connection;
}

const known = new Map<string, Purchase>();
function receiptOf(p: Purchase): string | null {
  if (!p.purchaseToken) return null;
  known.set(p.purchaseToken, p);
  return p.purchaseToken;
}
const receipts = (list: Purchase[]) => list.map(receiptOf).filter((r): r is string => !!r);

export async function products(ids: string[]): Promise<{ id: string; price: string }[]> {
  await connect();
  const list = (await fetchProducts({ skus: ids, type: 'all' })) ?? [];
  return list.map((p) => ({ id: p.id, price: p.displayPrice }));
}

/** Null when they closed the payment sheet, or when someone else has to approve it first. */
export async function buy(id: string, kind: 'subs' | 'in-app', account: string): Promise<string | null> {
  await connect();
  try {
    const request = { apple: { sku: id, appAccountToken: account } };
    const result = await (kind === 'subs' ? requestPurchase({ request, type: 'subs' }) : requestPurchase({ request, type: 'in-app' }));
    const purchase = Array.isArray(result) ? result[0] : result;
    return purchase ? receiptOf(purchase) : null;
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === ErrorCode.UserCancelled || code === ErrorCode.DeferredPayment) return null;
    throw err;
  }
}

export async function finish(receipt: string): Promise<void> {
  const purchase = known.get(receipt);
  if (!purchase) return;
  await finishTransaction({ purchase, isConsumable: purchase.productId.endsWith('.questions.pack') });
  known.delete(receipt);
}

/** Paid, but never confirmed by the server. */
export async function pending(): Promise<string[]> {
  await connect();
  return receipts((await getPendingTransactionsIOS()) as Purchase[]);
}

export async function restore(): Promise<string[]> {
  await connect();
  await restorePurchases();
  return receipts(await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true }));
}

export async function manageSubscription(): Promise<void> {
  await connect();
  await showManageSubscriptionsIOS();
}
