import { z } from "zod";
import { isOrderRef } from "@/core/orders";

/** Shared by the support form and POST /api/support. */
export const supportMessageSchema = z.object({
  name: z.string().trim().min(2, { error: "Enter your name" }).max(80),
  orderRef: z
    .string()
    .trim()
    .toUpperCase()
    .refine((ref) => ref === "" || isOrderRef(ref), { error: "References look like MOTC-7KQ2X9" }),
  message: z
    .string()
    .trim()
    .min(10, { error: "Tell us a little more (at least 10 characters)" })
    .max(2000, { error: "Keep it under 2,000 characters" }),
});

export type SupportMessageInput = z.input<typeof supportMessageSchema>;
export type SupportMessage = z.output<typeof supportMessageSchema>;

export const supportMessageResponse = z.object({ id: z.string() });
