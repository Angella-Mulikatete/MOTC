import { createQuoteRequest } from "@/features/orders/order.contract";
import { getRepositories } from "@/server/db/repositories";
import { handle, HttpError, parseBody } from "@/server/lib/http";
import { quoteService } from "@/server/orders";
import { enforceRateLimit } from "@/server/rate-limit";

const PAUSED_MESSAGE = { buy: "Buying is temporarily unavailable", sell: "Selling is temporarily unavailable" } as const;

export const POST = handle(async (request: Request) => {
  await enforceRateLimit(request, "quotes");
  const input = await parseBody(request, createQuoteRequest);
  // Circuit breaker set from the ops console: no new quotes for a paused side.
  if ((await getRepositories().settings.getTrading())[input.side].paused) {
    throw new HttpError(503, `${PAUSED_MESSAGE[input.side]}. Please try again later.`);
  }
  const quote = await quoteService.create(input);
  return Response.json({ id: quote.id, expiresAt: quote.expiresAt }, { status: 201 });
});
