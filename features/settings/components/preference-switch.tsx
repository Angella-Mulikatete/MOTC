"use client";

import { Switch } from "@/components/ui/switch";
import { preferencesStore, setPreference, type Preferences } from "@/features/preferences/preferences.store";
import { usePersistentStore } from "@/hooks/use-persistent-store";
import { SettingRow } from "./setting-row";

type BooleanKey = { [K in keyof Preferences]: Preferences[K] extends boolean ? K : never }[keyof Preferences];

interface PreferenceSwitchProps {
  name: BooleanKey;
  title: string;
  description: string;
}

/** A boolean preference bound to the device store. */
export function PreferenceSwitch({ name, title, description }: PreferenceSwitchProps) {
  const [prefs] = usePersistentStore(preferencesStore);

  return (
    <SettingRow id={name} title={title} description={description}>
      <Switch
        size="lg"
        checked={prefs[name]}
        onCheckedChange={(checked) => setPreference(name, checked)}
        aria-labelledby={`${name}-label`}
        aria-describedby={`${name}-desc`}
        className="data-checked:bg-brand data-unchecked:bg-input dark:data-unchecked:bg-input"
      />
    </SettingRow>
  );
}
