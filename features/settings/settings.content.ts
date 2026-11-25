import type { QaItem } from "@/components/shared/qa-accordion";
import type { Network } from "@/core/trade/types";
import { networkCopy } from "@/features/trade/trade.content";
import type { ThemePreference } from "@/lib/theme/theme";

export const themeOptions: { value: ThemePreference; label: string }[] = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
  { value: "system", label: "System" },
];

export const networkOptions: { value: Network; label: string }[] = (["mtn", "airtel"] as const).map((n) => ({
  value: n,
  label: networkCopy[n].short,
}));

export const legalItems: QaItem[] = [
  {
    question: "Privacy policy",
    answer:
      "We collect only what is needed to process an order: amount, mobile money number and Lightning address. Transaction history is stored on your device and you can clear it at any time here in Settings. We do not sell your data and we do not hold any of our clients’ information.",
  },
  {
    question: "Terms of service",
    answer:
      "Bitcoin transfers are final. You are responsible for entering the correct address and number when you confirm an order. We do not issue reversals for any transaction.",
  },
  {
    question: "Fees and refunds",
    answer:
      "The buy fee is 3.5% and the sell fee is 4.5%. In case of delays or if you don’t receive your money, contact support with your order reference.",
  },
  {
    question: "Risk notice",
    answer:
      "We never hold your Bitcoin or mobile money, and we will never ask for your seed phrase, private keys or PIN. You are responsible for your own funds. We are not responsible for any loss caused by sharing your private keys or PIN.",
  },
];
