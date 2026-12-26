import Constants from 'expo-constants';
import {
  deepLinkToSubscriptions,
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
import { Platform } from 'react-native';

/**
 * The App Store and Google Play. This side only sells and hands over the receipt; whether someone
 * has the plan is decided by Lettie's server. A purchase is finished only after the server has it, so
 * nothing that was paid can get lost: unfinished purchases are offered again at every start.
 */

const ANDROID = Platform.OS === 'android';

let connection: Promise<unknown> | null = null;
function connect() {
  connection ??= initConnection().catch((err) => {
    connection = null;
    throw err;
  });
  return connection;
}

const isPack = (p: Purchase) => p.productId.endsWith('.questions.pack');
const known = new Map<string, Purchase>();

/** Apple's receipt is signed and says it all. Google's is a token, which only works with the product's name. */
function receiptOf(p: Purchase): string | null {
  if (!p.purchaseToken || p.purchaseState === 'pending') return null;
  const receipt = ANDROID ? `google:${p.productId}:${p.purchaseToken}` : p.purchaseToken;
  known.set(receipt, p);
  return receipt;
}
const receipts = (list: Purchase[]) => list.map(receiptOf).filter((r): r is string => !!r);

/** Google wants to hear which of a subscription's offers was chosen. Lettie has one each. */
const offers = new Map<string, string>();

export async function products(ids: string[]): Promise<{ id: string; price: string }[]> {
  await connect();
  const list = (await fetchProducts({ skus: ids, type: 'all' })) ?? [];
  return list.map((p) => {
    const offer = 'subscriptionOffers' in p ? p.subscriptionOffers?.find((o) => o.offerTokenAndroid) : null;
    if (offer?.offerTokenAndroid) offers.set(p.id, offer.offerTokenAndroid);
    return { id: p.id, price: p.displayPrice };
  });
}

/** Null when they closed the payment sheet, or when it is not paid yet (cash, or someone else must approve it). */
export async function buy(id: string, kind: 'subs' | 'in-app', account: string): Promise<string | null> {
  await connect();
  try {
    const apple = { sku: id, appAccountToken: account };
    const google = { skus: [id], obfuscatedAccountId: account };
    if (ANDROID && kind === 'subs' && !offers.has(id)) await products([id]);
    const offerToken = offers.get(id);
    const result = await (kind === 'subs'
      ? requestPurchase({ request: { apple, google: { ...google, subscriptionOffers: offerToken ? [{ sku: id, offerToken }] : [] } }, type: 'subs' })
      : requestPurchase({ request: { apple, google }, type: 'in-app' }));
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
  // The server already told Google that a plan was received. Only a pack must be used up here, or it can't be bought again.
  if (!ANDROID || isPack(purchase)) await finishTransaction({ purchase, isConsumable: isPack(purchase) });
  known.delete(receipt);
}

/** Paid, but never confirmed by the server. */
export async function pending(): Promise<string[]> {
  await connect();
  if (!ANDROID) return receipts((await getPendingTransactionsIOS()) as Purchase[]);
  const all = await getAvailablePurchases();
  return receipts(all.filter((p) => isPack(p) || ('isAcknowledgedAndroid' in p && p.isAcknowledgedAndroid === false)));
}

export async function restore(): Promise<string[]> {
  await connect();
  if (ANDROID) return receipts(await getAvailablePurchases());
  await restorePurchases();
  return receipts(await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true }));
}

export async function manageSubscription(): Promise<void> {
  await connect();
  if (!ANDROID) {
    await showManageSubscriptionsIOS();
    return;
  }
  const mine = (await getAvailablePurchases()).find((p) => !isPack(p));
  await deepLinkToSubscriptions({ skuAndroid: mine?.productId, packageNameAndroid: Constants.expoConfig?.android?.package });
}
