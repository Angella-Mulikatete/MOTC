import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderSkeleton } from "@/features/orders/components/order-states";
import { OrderView } from "@/features/orders/components/order-view";

export const metadata: Metadata = {
  title: "Your order",
  robots: { index: false },
};

// Params are runtime data under Cache Components, so they are read inside Suspense.
export default function OrderPage({ params }: PageProps<"/order/[ref]">) {
  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pt-10 pb-24 md:px-8 md:pt-14">
      <Suspense fallback={<OrderSkeleton />}>
        <OrderView params={params} />
      </Suspense>
    </div>
  );
}
