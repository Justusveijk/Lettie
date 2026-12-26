"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { AddressForm } from "@/lib/address";

const Context = createContext<AddressForm>("u");

/** Tells the app's client components whether this person chose "u" or "je". Without it: "u". */
export function AddressProvider({ form, children }: { form: AddressForm | null | undefined; children: ReactNode }) {
  return <Context value={form ?? "u"}>{children}</Context>;
}

export function useAddressForm(): AddressForm {
  return useContext(Context);
}
