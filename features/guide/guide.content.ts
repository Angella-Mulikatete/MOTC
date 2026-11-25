import type { LucideIcon } from "lucide-react";
import { CircleDollarSign, TrendingUp, TriangleAlert } from "lucide-react";
import type { Side } from "@/core/trade/types";

export interface GuideStep {
  title: string;
  text: string;
}

export const guideFlows: { side: Side; title: string; badge: string; steps: GuideStep[] }[] = [
  {
    side: "buy",
    title: "How to buy Bitcoin",
    badge: "Buy",
    steps: [
      { title: "Choose Buy and enter an amount", text: "Open an order, choose Buy and enter the UGX amount." },
      { title: "Add your details", text: "Pick MTN or Airtel Money, then enter your number and Lightning address." },
      { title: "Pay and receive", text: "Confirm the order, approve the mobile money prompt, and receive sats in seconds." },
    ],
  },
  {
    side: "sell",
    title: "How to sell Bitcoin",
    badge: "Sell",
    steps: [
      { title: "Choose Sell and enter an amount", text: "Open an order, choose Sell and enter the UGX amount." },
      { title: "Add your payout number", text: "Enter the mobile money number that should receive the UGX." },
      { title: "Pay the invoice and get paid", text: "Pay the Lightning invoice shown, then receive UGX after confirmation." },
    ],
  },
];

export const goodToKnow: { title: string; text: string; icon: LucideIcon; warning?: boolean }[] = [
  {
    title: "What are the fees?",
    text: "Buying costs 3.5% and selling costs 4.5% of the UGX amount. The fee is shown before you confirm.",
    icon: CircleDollarSign,
  },
  {
    title: "How is the rate set?",
    text: "The BTC/UGX rate updates live. It is locked into your order the moment you confirm it.",
    icon: TrendingUp,
  },
  {
    title: "Check your address",
    text: "Bitcoin transfers cannot be reversed. Check every character of your Lightning address before you confirm.",
    icon: TriangleAlert,
    warning: true,
  },
];
