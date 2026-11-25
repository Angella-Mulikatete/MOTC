"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { apiRequest } from "@/lib/api-client";
import {
  supportMessageResponse,
  supportMessageSchema,
  type SupportMessage,
  type SupportMessageInput,
} from "../support.contract";

/** Form state + submission for the contact form. */
export function useSupportForm(initialRef = "") {
  const form = useForm<SupportMessageInput, unknown, SupportMessage>({
    resolver: zodResolver(supportMessageSchema),
    defaultValues: { name: "", orderRef: initialRef, message: "" },
    mode: "onTouched",
  });

  const send = useMutation({
    mutationFn: (values: SupportMessage) =>
      apiRequest("/api/support", supportMessageResponse, { method: "POST", json: values }),
  });

  const onSubmit = form.handleSubmit((values) => send.mutate(values));
  return { form, send, onSubmit };
}
