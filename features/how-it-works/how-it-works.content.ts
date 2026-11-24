import type { Side } from "@/core/trade/types";

export interface HowStep {
  title: string;
  summary: string;
  detail: string;
  tip: string;
}

export const howTabs: { value: Side; label: string; listLabel: string }[] = [
  { value: "buy", label: "Buying Bitcoin", listLabel: "Steps to buy Bitcoin" },
  { value: "sell", label: "Selling Bitcoin", listLabel: "Steps to sell Bitcoin" },
];

export const howSteps: Record<Side, HowStep[]> = {
  buy: [
    {
      title: "Enter an amount",
      summary: "Type the UGX you want to spend, or switch to sats.",
      detail: "Choose Buy and enter your amount in UGX or sats. You see exactly how many sats you get, and the fee, before going any further.",
      tip: "The buy fee is 3.5% and is always shown before you confirm.",
    },
    {
      title: "Pick your network",
      summary: "Choose MTN MoMo or Airtel Money.",
      detail: "Select the mobile money network you will pay from, then enter that phone number.",
      tip: "Set a default network in Settings so it is pre-selected next time.",
    },
    {
      title: "Add your address",
      summary: "Paste the Lightning address from your wallet.",
      detail: "This is where your Bitcoin is sent over Lightning. Copy the Lightning address straight from your own wallet.",
      tip: "Check every character. Bitcoin transfers cannot be reversed.",
    },
    {
      title: "Confirm and pay",
      summary: "Lock your rate and pay by mobile money.",
      detail: "Confirming locks the live BTC/UGX rate into your order. Then approve the mobile money prompt on your phone.",
      tip: "We will never ask for your PIN, seed phrase or private keys.",
    },
    {
      title: "Receive Bitcoin",
      summary: "Sats land in your wallet in seconds.",
      detail: "Your order moves from Pending to Confirming to Completed. Follow it on the Transactions page.",
      tip: "Turn on order alerts in Settings to know the moment it completes.",
    },
  ],
  sell: [
    {
      title: "Enter an amount",
      summary: "Type the UGX value you want to cash out.",
      detail: "Choose Sell and enter the amount. You see the Bitcoin to send and the UGX you will receive before going further.",
      tip: "The sell fee is 4.5% and is always shown before you confirm.",
    },
    {
      title: "Add your payout number",
      summary: "Enter the MTN or Airtel number that gets paid.",
      detail: "Pick the network and enter the mobile money number that should receive the UGX.",
      tip: "Wrong number? Contact the desk with your reference straight away.",
    },
    {
      title: "Confirm the order",
      summary: "Lock your rate and get a Lightning invoice.",
      detail: "Confirming locks the live BTC/UGX rate into your order and shows a Lightning invoice for the exact amount.",
      tip: "We will never ask for your PIN, seed phrase or private keys.",
    },
    {
      title: "Pay the invoice",
      summary: "Scan the QR or open it in your wallet.",
      detail: "From your own Lightning wallet, pay the invoice before it expires. The amount is fixed in the invoice.",
      tip: "Pay only from a wallet you control, and before the countdown ends.",
    },
    {
      title: "Get paid in UGX",
      summary: "UGX arrives on your mobile money after confirmation.",
      detail: "Once your payment is confirmed, the UGX is paid to your number. Follow it on the Transactions page.",
      tip: "Any delay? Contact support with your order reference.",
    },
  ],
};
