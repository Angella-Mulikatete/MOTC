import { cn } from "@/lib/utils";

export type OptionState = "idle" | "right" | "wrong" | "dimmed";

interface AnswerOptionProps {
  letter: string;
  text: string;
  state: OptionState;
  struck: boolean;
  picked: boolean;
  disabled: boolean;
  onPick: () => void;
}

const frame: Record<OptionState, string> = {
  idle: "border-input bg-background text-foreground hover:border-brand",
  right: "border-live bg-success-bg text-strong",
  wrong: "border-destructive bg-danger-bg text-strong",
  dimmed: "border-line bg-background text-muted-foreground opacity-55",
};

const badge: Record<OptionState, string> = {
  idle: "bg-muted text-foreground",
  right: "bg-live text-brand-foreground",
  wrong: "bg-destructive text-white",
  dimmed: "bg-muted text-muted-foreground",
};

export function AnswerOption({ letter, text, state, struck, picked, disabled, onPick }: AnswerOptionProps) {
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      aria-pressed={picked}
      className={cn(
        "flex min-h-16 w-full items-center gap-3.5 rounded-[14px] border-2 px-4 py-3 text-left text-base font-medium transition-all disabled:cursor-default",
        frame[state],
      )}
    >
      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-[10px] text-sm font-bold", badge[state])}>{letter}</span>
      <span className={cn("flex-1", struck && "line-through")}>{text}</span>
      {state === "right" && <span className="text-lg font-bold">✓<span className="sr-only"> correct answer</span></span>}
      {state === "wrong" && <span className="text-lg font-bold">✗<span className="sr-only"> your answer, incorrect</span></span>}
    </button>
  );
}
