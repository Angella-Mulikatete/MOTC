import { connection } from "next/server";
import { handle } from "@/server/lib/http";
import { getRates } from "@/server/rates";

export const GET = handle(async () => {
  await connection(); // always request-time: rates are live
  return Response.json(await getRates());
});
