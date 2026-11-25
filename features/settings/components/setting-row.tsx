import type { ReactNode } from "react";

interface SettingRowProps {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}

/** One preference: label + description on the left, control on the right. */
export function SettingRow({ id, title, description, children }: SettingRowProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-5 last:border-0">
      <div className="flex flex-col gap-1">
        <span id={`${id}-label`} className="text-base font-semibold">
          {title}
        </span>
        <span id={`${id}-desc`} className="text-sm text-muted-foreground">
          {description}
        </span>
      </div>
      {children}
    </div>
  );
}
