"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { orderHistory } from "@/features/orders/order-history";
import { createOrder, createQuote } from "@/features/orders/orders.api";
import type { OrderFormValues } from "../order-form.schema";

/** Quote → order → redirect. One idempotency key per form submission attempt. */
export function useStartOrder() {
  const router = useRouter();
  const idempotencyKey = useRef<string | null>(null);

  return useMutation({
    mutationFn: async (values: OrderFormValues) => {
      idempotencyKey.current ??= crypto.randomUUID();
      const quote = await createQuote({ side: values.side, amount: values.amount, unit: values.unit });
      return createOrder(
        {
          quoteId: quote.id,
          network: values.network,
          phone: values.phone,
          lightningAddress: values.side === "buy" ? values.lightningAddress : undefined,
        },
        idempotencyKey.current,
      );
    },
    onSuccess: ({ ref }, values) => {
      idempotencyKey.current = null;
      orderHistory.add({ ref, side: values.side, createdAt: new Date().toISOString() });
      router.push(`/order/${ref}`);
    },
  });
}
