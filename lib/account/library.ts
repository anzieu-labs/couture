"use client";

import { useSyncExternalStore } from "react";

/** Whether Ma bibliothèque is open: asked from the account's menu (components/AccountButton.tsx), shown by the workshop (Studio.tsx). */
let open = false;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export function setLibraryOpen(next: boolean) {
  open = next;
  for (const l of listeners) l();
}
export const useLibraryOpen = () => useSyncExternalStore(subscribe, () => open, () => false);
