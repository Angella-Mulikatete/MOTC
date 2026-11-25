"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { use } from "react";
import { ApiError } from "@/lib/api-client";
import { useOrder } from "../hooks/use-order";
import { OrderHeader } from "./order-header";
import { OrderMessage, OrderSkeleton } from "./order-states";
import { OrderSummary } from "./order-summary";
import { OrderTimeline } from "./order-timeline";
import { OrderActionPanel } from "./panels/order-action-panel";

export function OrderView({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = use(params);
  const { data: order, error, isPending } = useOrder(ref);

  if (isPending) return <OrderSkeleton />;
  if (error) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <OrderMessage
        title={notFound ? "We couldn’t find that order" : "We couldn’t load this order"}
        body={notFound ? `No order matches ${ref}. Check the reference and try again.` : error.message}
      />
    );
  }

  return (
    <div className="flex flex-col gap-10">
      <Link href="/" className="flex items-center gap-2 self-start text-sm text-fg-4 hover:text-strong">
        <ArrowLeft aria-hidden="true" className="size-4" /> Home
      </Link>
      <OrderHeader order={order} />
      <OrderTimeline order={order} />
      {/* minmax(0, …) lets long invoices truncate instead of widening the column. */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <OrderActionPanel order={order} />
        <OrderSummary order={order} />
      </div>
    </div>
  );
}
