import { createPersistentStore } from "@/lib/persistent-store";

export interface Preferences {
  hideAmounts: boolean;
}

/** Device-local preferences (the Settings screen will add to this). */
export const preferencesStore = createPersistentStore<Preferences>("motc-preferences", { hideAmounts: false });
