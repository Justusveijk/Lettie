"use client";

import { useEffect } from "react";
import { hasNative, native, type NativeReminder } from "./native-bridge";

export function SendReminders({ items }: { items: NativeReminder[] }) {
  const list = JSON.stringify(items);
  useEffect(() => {
    if (hasNative()) native("reminders", { items: JSON.parse(list) as NativeReminder[] }).catch(() => {});
  }, [list]);
  return null;
}
