import { z } from "zod";

/** Shared contract for GET /api/rates, validated on the client. */
export const ratesResponseSchema = z.object({
  ugxPerBtc: z.number().int().positive(),
  feeBps: z.object({ buy: z.number().int(), sell: z.number().int() }),
  fetchedAt: z.iso.datetime(),
});

export type RatesResponse = z.infer<typeof ratesResponseSchema>;
