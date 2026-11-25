import { handle, HttpError } from "@/server/lib/http";
import { orderService } from "@/server/orders";
import { toPublicOrder } from "@/server/orders/to-public-order";

export const GET = handle(async (_request: Request, ctx: RouteContext<"/api/orders/[ref]">) => {
  const { ref } = await ctx.params;
  const order = await orderService.get(ref);
  if (!order) throw new HttpError(404, "Order not found");
  return Response.json(toPublicOrder(order));
});
