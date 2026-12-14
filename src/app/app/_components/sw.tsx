"use client";

import { useEffect } from "react";

/** Registers the small service worker that makes Lettie installable and shows a page when offline. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/app" }).catch(() => {});
    }
  }, []);
  return null;
}
