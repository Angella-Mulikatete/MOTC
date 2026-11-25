import type { Metadata } from "next";
import { TransactionsView } from "@/features/transactions/components/transactions-view";

export const metadata: Metadata = { title: "My orders" };

export default function TransactionsPage() {
  return (
    <div className="mx-auto w-full max-w-[920px] px-4 pt-8 pb-24 md:px-8 md:pt-14">
      <TransactionsView />
    </div>
  );
}
