"use client";

import { Surface } from "@/components/shared/page";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { preferencesStore, setPreference } from "@/features/preferences/preferences.store";
import { usePersistentStore } from "@/hooks/use-persistent-store";
import { useTheme } from "@/hooks/use-theme";
import { networkOptions, themeOptions } from "../settings.content";
import { ClearHistoryButton } from "./clear-history-button";
import { PreferenceSwitch } from "./preference-switch";
import { SettingRow } from "./setting-row";

export function PreferencesSection() {
  const { preference, setTheme } = useTheme();
  const [prefs] = usePersistentStore(preferencesStore);

  return (
    <Surface aria-labelledby="prefs-title" className="py-3">
      <h2 id="prefs-title" className="mt-5 mb-1 font-heading text-[22px] font-bold">
        Preferences
      </h2>
      <SettingRow id="theme" title="Appearance" description="Choose a theme">
        <SegmentedControl variant="options" aria-label="Theme" value={preference} onValueChange={setTheme} options={themeOptions} />
      </SettingRow>
      <PreferenceSwitch name="hideAmounts" title="Hide amounts" description="Hide amounts on the Transactions page" />
      <PreferenceSwitch name="saveHistory" title="Save transaction history" description="Keep records on this device" />
      <PreferenceSwitch name="orderAlerts" title="Order alerts" description="Show a message when an order completes" />
      <SettingRow id="network" title="Default payment method" description="Pre-selected for new orders">
        <SegmentedControl
          variant="options"
          aria-label="Default payment method"
          value={prefs.defaultNetwork}
          onValueChange={(network) => setPreference("defaultNetwork", network)}
          options={networkOptions}
        />
      </SettingRow>
      <SettingRow id="clear" title="Clear transaction history" description="Removes all records from this device">
        <ClearHistoryButton />
      </SettingRow>
    </Surface>
  );
}
