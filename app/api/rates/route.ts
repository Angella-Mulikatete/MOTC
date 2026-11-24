import { connection } from "next/server";
import { getRates } from "@/server/rates";

export async function GET() {
  await connection(); // always request-time: rates are live
  return Response.json(await getRates());
}
