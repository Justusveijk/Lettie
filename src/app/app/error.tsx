"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm } from "@/components/address-context";
import Link from "next/link";
import { useEffect } from "react";

/**
 * When a page of the app fails to load (no internet for a moment, the server hiccups). Never a
 * blank or technical screen: say what happened in plain words, and offer one clear way back.
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  const form = useAddressForm();
  useEffect(() => {
    console.error(error);
  }, [error]);
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;

  return addressed(
    form,
    <div className="lcard" role="alert">
      <h1 style={{ marginTop: 0 }}>Dit scherm laadt niet</h1>
      <p>
        {offline
          ? "Uw telefoon heeft nu geen internet. Kijk of wifi of mobiele data aan staat, en probeer het dan opnieuw."
          : "Er ging iets mis bij het laden. Dat ligt niet aan u. Probeert u het nog eens?"}
      </p>
      <p>Uw vragen en antwoorden zijn niet weg.</p>
      <div className="row-actions">
        <button type="button" className="lbtn wide" onClick={() => retry()}>
          Opnieuw proberen
        </button>
        <Link className="lbtn quiet wide" href="/app">
          Naar het beginscherm
        </Link>
      </div>
    </div>,
  );
}
