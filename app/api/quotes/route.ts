import { createQuoteRequest } from "@/features/orders/order.contract";
import { handle, parseBody } from "@/server/lib/http";
import { quoteService } from "@/server/orders";

export const POST = handle(async (request: Request) => {
  const input = await parseBody(request, createQuoteRequest);
  const quote = await quoteService.create(input);
  return Response.json({ id: quote.id, expiresAt: quote.expiresAt }, { status: 201 });
});
