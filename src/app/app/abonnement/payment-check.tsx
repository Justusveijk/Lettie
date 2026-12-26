"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm } from "@/components/address-context";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { checkPaymentAction } from "../actions";

const TRIES = 8;

/** Back from the bank: looks every few seconds whether the payment came in, and shows the page again when it did. */
export function PaymentCheck({ kind }: { kind: "plan" | "pack" }) {
  const form = useAddressForm();
  const router = useRouter();
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function look(n: number) {
      const done = await checkPaymentAction(kind).catch(() => false);
      if (stopped) return;
      if (done) router.refresh();
      else if (n >= TRIES) setGaveUp(true);
      else timer = setTimeout(() => look(n + 1), 3000);
    }
    void look(1);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [kind, router]);

  return addressed(
    form,
    <p className="notice" role="status">
      {gaveUp
        ? "We zien nog geen betaling. Heeft u betaald? Dan komt het vanzelf goed, kijk hier later nog eens. Ging er iets mis? Dan kunt u hieronder opnieuw betalen."
        : "We kijken of uw betaling binnen is. Dat duurt meestal een paar seconden."}
    </p>,
  );
}
