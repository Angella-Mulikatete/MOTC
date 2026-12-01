import { z } from "zod";
import { AMOUNT_UNITS, NETWORKS, SIDES } from "@/core/trade/types";
import { isLightningAddress, isLocalLightningAddress, isUgandanMsisdn } from "@/core/trade/validation";

/** Single source of truth for the order box; the orders API will reuse it. */
export const orderFormSchema = z
  .object({
    side: z.enum(SIDES),
    unit: z.enum(AMOUNT_UNITS),
    amount: z.number().int().positive({ error: "Enter an amount" }),
    network: z.enum(NETWORKS),
    phone: z.string().refine(isUgandanMsisdn, { error: "Enter a valid Ugandan mobile number" }),
    lightningAddress: z.string().trim(),
  })
  .superRefine((values, ctx) => {
    // name@localhost:port is for regtest testing; the server refuses it unless enabled.
    const address = values.lightningAddress;
    if (values.side === "buy" && !isLightningAddress(address) && !isLocalLightningAddress(address)) {
      ctx.addIssue({
        code: "custom",
        path: ["lightningAddress"],
        message: "Enter a Lightning address like you@wallet.com",
      });
    }
  });

export type OrderFormValues = z.infer<typeof orderFormSchema>;
