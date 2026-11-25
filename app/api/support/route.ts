import { supportMessageSchema } from "@/features/support/support.contract";
import { handle, parseBody } from "@/server/lib/http";
import { supportService } from "@/server/support";

export const POST = handle(async (request: Request) => {
  const input = await parseBody(request, supportMessageSchema);
  const { id } = await supportService.submit(input);
  return Response.json({ id }, { status: 201 });
});
