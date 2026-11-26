import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatNumber } from "@/lib/format";

interface AmountInputProps {
  id: string;
  name: string;
  label: string;
  defaultValue?: number;
  placeholder?: string;
  required?: boolean;
}

/** A UGX amount field; accepts "2,000,000" (the server strips non-digits). */
export function AmountInput({ id, name, label, defaultValue, placeholder, required }: AmountInputProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs font-medium text-fg-3">
        {label}
      </Label>
      <Input
        id={id}
        name={name}
        inputMode="numeric"
        required={required}
        defaultValue={defaultValue === undefined ? undefined : formatNumber(defaultValue)}
        placeholder={placeholder}
        className="h-10 rounded-xl border-input bg-background font-mono dark:bg-background"
      />
    </div>
  );
}
