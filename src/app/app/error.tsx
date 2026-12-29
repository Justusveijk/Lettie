"use client";

import { addressed } from "@/components/addressed";
import { useAddressForm, useSay } from "@/components/address-context";
import Link from "next/link";
import { useEffect } from "react";

/**
 * When a page of the app fails to load (no internet for a moment, the server hiccups). Never a
 * blank or technical screen: say what happened in plain words, and offer one clear way back.
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  const form = useAddressForm();
  const say = useSay();
  useEffect(() => {
    console.error(error);
  }, [error]);
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;

  return addressed(
    form,
    <div className="lcard" role="alert">
      <h1 style={{ marginTop: 0 }}>{say("Dit scherm laadt niet", "This screen won’t load")}</h1>
      <p>
        {offline
          ? say("Uw telefoon heeft nu geen internet. Kijk of wifi of mobiele data aan staat, en probeer het dan opnieuw.", "Your phone has no internet right now. Check that Wi-Fi or mobile data is on, then try again.")
          : say("Er ging iets mis bij het laden. Dat ligt niet aan u. Probeert u het nog eens?", "Something went wrong while loading. It’s not your fault. Please try again.")}
      </p>
      <p>{say("Uw vragen en antwoorden zijn niet weg.", "Your questions and answers are not lost.")}</p>
      <div className="row-actions">
        <button type="button" className="lbtn wide" onClick={() => retry()}>
          {say("Opnieuw proberen", "Try again")}
        </button>
        <Link className="lbtn quiet wide" href="/app">
          {say("Naar het beginscherm", "Go to the home screen")}
        </Link>
      </div>
    </div>,
  );
}
