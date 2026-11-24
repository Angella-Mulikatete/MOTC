import type { AmountUnit, Network, Side } from "@/core/trade/types";

interface SideCopy {
  tab: string;
  amountLabel: string;
  payLabel: string;
  phoneLabel: (network: string) => string;
  phoneHelp: string;
  flipLabel: string;
}

/** UI copy per order side, looked up instead of branching in components. */
export const sideCopy: Record<Side, SideCopy> = {
  buy: {
    tab: "Buy Bitcoin",
    amountLabel: "How much Bitcoin do you want?",
    payLabel: "Total to pay (UGX)",
    phoneLabel: (network) => `${network} number you’ll pay from`,
    phoneHelp: "You’ll approve the payment on this phone after you confirm.",
    flipLabel: "Want to sell Bitcoin instead?",
  },
  sell: {
    tab: "Sell Bitcoin",
    amountLabel: "How much Bitcoin are you selling?",
    payLabel: "Bitcoin to send",
    phoneLabel: (network) => `${network} number to receive UGX`,
    phoneHelp: "UGX is paid to this number once your Bitcoin is confirmed.",
    flipLabel: "Want to buy Bitcoin instead?",
  },
};

export const networkCopy: Record<Network, { label: string; short: string }> = {
  mtn: { label: "MTN MoMo", short: "MTN" },
  airtel: { label: "Airtel Money", short: "Airtel" },
};

export const unitCopy: Record<AmountUnit, string> = { ugx: "UGX", sats: "SATS" };

export const lightningCopy = {
  label: "Your Lightning address (where your Bitcoin goes)",
  placeholder: "you@wallet.com",
  help: "Copy the Lightning address from your own wallet. Check every character – Bitcoin transfers can’t be reversed.",
};
