"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { orderFormSchema, type OrderFormValues } from "../order-form.schema";

const defaultValues: OrderFormValues = {
  side: "buy",
  unit: "ugx",
  amount: 200_000,
  network: "mtn",
  phone: "",
  lightningAddress: "",
};

export function useOrderForm(initial?: Partial<OrderFormValues>) {
  return useForm<OrderFormValues>({
    resolver: zodResolver(orderFormSchema),
    defaultValues: { ...defaultValues, ...initial },
    mode: "onTouched",
  });
}
