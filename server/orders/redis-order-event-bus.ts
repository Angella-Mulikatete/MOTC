import type { Redis } from "ioredis";
import { publicOrder, type PublicOrder } from "@/features/orders/order.contract";
import { LocalListeners, type OrderEventBus, type OrderListener } from "./order-events";

export const ORDER_UPDATES_CHANNEL = "motc:order-updates";

/**
 * Cross-process bus: any process (web or worker) publishes to one Redis channel;
 * every web instance relays matching messages to its own open SSE streams.
 */
export class RedisOrderEventBus implements OrderEventBus {
  private readonly local = new LocalListeners();
  private subscribed?: Promise<unknown>;

  constructor(
    private readonly publisher: Redis,
    private readonly subscriber: Redis,
  ) {}

  async publish(order: PublicOrder) {
    await this.publisher.publish(ORDER_UPDATES_CHANNEL, JSON.stringify(order));
  }

  subscribe(ref: string, listener: OrderListener) {
    this.ensureSubscribed();
    return this.local.add(ref, listener);
  }

  async ready() {
    await this.ensureSubscribed();
  }

  /** Lazily opens the subscription, so processes that only publish (the worker) never subscribe. */
  private ensureSubscribed() {
    this.subscribed ??= this.subscriber.subscribe(ORDER_UPDATES_CHANNEL).then(() => {
      this.subscriber.on("message", (_channel, message) => {
        const parsed = publicOrder.safeParse(JSON.parse(message));
        if (parsed.success) this.local.emit(parsed.data);
      });
    });
    return this.subscribed;
  }
}
