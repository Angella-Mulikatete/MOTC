import {
  applyTheme,
  DEFAULT_THEME,
  isThemePreference,
  resolveTheme,
  THEME_STORAGE_KEY,
  type ThemePreference,
} from "./theme";

type Listener = () => void;

/**
 * Observer: a single source of truth for the theme preference that any
 * component can subscribe to (via useSyncExternalStore).
 */
const listeners = new Set<Listener>();

function read(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

function notify() {
  listeners.forEach((listener) => listener());
}

export const themeStore = {
  getSnapshot: read,
  getServerSnapshot: (): ThemePreference => DEFAULT_THEME,

  subscribe(listener: Listener) {
    listeners.add(listener);
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onSystemChange = () => {
      if (read() === "system") applyTheme(resolveTheme("system"));
      listener();
    };
    media.addEventListener("change", onSystemChange);
    return () => {
      listeners.delete(listener);
      media.removeEventListener("change", onSystemChange);
    };
  },

  set(preference: ThemePreference) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // Storage unavailable (private mode): theme still applies for this visit.
    }
    applyTheme(resolveTheme(preference));
    notify();
  },
};
