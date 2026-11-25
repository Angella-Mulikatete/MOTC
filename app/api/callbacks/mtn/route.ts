import { callbackRoute } from "@/server/callbacks";

// MTN calls back with PUT (some flows use POST) to the X-Callback-Url.
const handler = callbackRoute("mtn");
export const PUT = handler;
export const POST = handler;
