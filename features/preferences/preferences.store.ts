import type { Network } from "@/core/trade/types";
import { createPersistentStore } from "@/lib/persistent-store";

export interface Preferences {
  hideAmounts: boolean;
  saveHistory: boolean;
  orderAlerts: boolean;
  defaultNetwork: Network;
}

export const DEFAULT_PREFERENCES: Preferences = {
  hideAmounts: false,
  saveHistory: true,
  orderAlerts: true,
  defaultNetwork: "mtn",
};

/** Device-local preferences; stored values are merged over defaults so new keys appear safely. */
export const preferencesStore = createPersistentStore<Preferences>(
  "motc-preferences",
  DEFAULT_PREFERENCES,
  (stored) => ({ ...DEFAULT_PREFERENCES, ...(stored as Partial<Preferences>) }),
);

export const setPreference = <K extends keyof Preferences>(key: K, value: Preferences[K]) =>
  preferencesStore.set((prefs) => ({ ...prefs, [key]: value }));
