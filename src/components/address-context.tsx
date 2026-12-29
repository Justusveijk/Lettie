"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { AddressForm } from "@/lib/address";
import type { Lang } from "@/lib/config";
import { sayIn, type Say } from "@/lib/lang";

const Context = createContext<{ form: AddressForm; lang: Lang }>({ form: "u", lang: "nl" });

/** Tells the app's client components the language, and for Dutch "u" or "je". Without it: Dutch with "u". */
export function AddressProvider({ form, lang = "nl", children }: { form: AddressForm | null | undefined; lang?: Lang; children: ReactNode }) {
  const value = useMemo(() => ({ form: form ?? "u", lang }), [form, lang]);
  return <Context value={value}>{children}</Context>;
}

export function useAddressForm(): AddressForm {
  return useContext(Context).form;
}

export function useLang(): Lang {
  return useContext(Context).lang;
}

/** say("Familie", "Family"): the text in this person's language. */
export function useSay(): Say {
  return sayIn(useLang());
}
