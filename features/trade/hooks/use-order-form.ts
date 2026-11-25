"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { preferencesStore } from "@/features/preferences/preferences.store";
import { usePersistentStore } from "@/hooks/use-persistent-store";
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
  const form = useForm<OrderFormValues>({
    resolver: zodResolver(orderFormSchema),
    defaultValues: { ...defaultValues, ...initial },
    mode: "onTouched",
  });

  // Apply the Settings default network once the device preference is readable
  // (after hydration), unless the user has already picked one.
  const [{ defaultNetwork }] = usePersistentStore(preferencesStore);
  useEffect(() => {
    if (!form.getFieldState("network").isDirty) form.setValue("network", defaultNetwork);
  }, [defaultNetwork, form]);

  return form;
}
