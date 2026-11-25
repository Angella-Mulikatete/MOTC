import { paymentWorkflow } from "@/server/orders";
import { createMtnCallbackHandler } from "@/server/payments/mtn-callback";

const handler = createMtnCallbackHandler(paymentWorkflow);

export const PUT = handler;
export const POST = handler;
