"use client";

import { useEffect, useRef } from "react";

/** Sends the phone's time zone along with a form, so a reminder comes in the morning where someone lives. */
export function TimeZoneField() {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (field.current) field.current.value = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  }, []);
  return <input ref={field} type="hidden" name="timezone" defaultValue="" />;
}
