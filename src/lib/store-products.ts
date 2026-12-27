import type { AppStore } from "./app-stores";
import { config } from "./config";

export interface ProductIds {
  month: string;
  year: string;
  pack: string;
}

/** The product ids to make in App Store Connect and in the Play Console. */
export function productIds(store: AppStore): ProductIds {
  const app = store === "apple" ? config.appleBundleId : config.googlePackage;
  return { month: `${app}.family.month`, year: `${app}.family.year`, pack: `${app}.questions.pack` };
}
