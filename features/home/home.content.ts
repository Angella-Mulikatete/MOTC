import type { LucideIcon } from "lucide-react";
import { Lock, ShieldCheck, Smartphone } from "lucide-react";

export const heroHighlights: { label: string; icon: LucideIcon }[] = [
  { label: "Rate locked", icon: Lock },
  { label: "Non-custodial", icon: ShieldCheck },
  { label: "MTN & Airtel", icon: Smartphone },
];

export const quizLevels = [
  // Levels follow lessons completed on the quiz trail (see core/quiz/scoring).
  { name: "Curious Pleb", range: "0–1 lessons" },
  { name: "Sat Stacker", range: "2–3 lessons" },
  { name: "Hodler", range: "4 lessons" },
  { name: "Satoshi Scholar", range: "5 lessons", top: true },
];

export const faqs = [
  {
    question: "How is the rate set?",
    answer:
      "The BTC/UGX rate updates live. It is locked into your order the moment you confirm it, so the amount you see is the amount you get.",
  },
  {
    question: "Do you hold my Bitcoin or mobile money?",
    answer: "No. We never hold your funds, and we will never ask for your seed phrase, private keys or PIN.",
  },
  {
    question: "My order is pending – what now?",
    answer: "Orders move from Pending to Confirming to Completed. Check the Transactions page for the latest status.",
  },
  {
    question: "I entered the wrong number or address",
    answer:
      "Contact the desk with your order reference as soon as possible. Bitcoin transfers are final and cannot be reversed, so always double-check before you confirm.",
  },
  {
    question: "What if I pay and nothing arrives?",
    answer: "Contact support with your order reference and we’ll look into any delay or failed payment.",
  },
];
