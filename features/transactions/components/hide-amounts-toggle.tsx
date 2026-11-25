"use client";

import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { preferencesStore } from "@/features/preferences/preferences.store";
import { usePersistentStore } from "@/hooks/use-persistent-store";

export function HideAmountsToggle() {
  const [prefs, setPrefs] = usePersistentStore(preferencesStore);
  const hidden = prefs.hideAmounts;

  return (
    <Button
      variant="outline"
      size="icon"
      aria-label="Hide amounts"
      aria-pressed={hidden}
      onClick={() => setPrefs((p) => ({ ...p, hideAmounts: !p.hideAmounts }))}
      className="size-11 rounded-xl border-border bg-card text-fg-3 dark:bg-card"
    >
      {hidden ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
    </Button>
  );
}
