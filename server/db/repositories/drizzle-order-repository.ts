import { and, asc, desc, eq, gte, ilike, inArray, lt, type SQL } from "drizzle-orm";
import type { Order, StatusChange } from "@/core/orders";
import type { MsisdnCipher } from "@/server/lib/msisdn-cipher";
import {
  ConcurrencyError,
  IdempotencyConflictError,
  type OrderQuery,
  type OrderRepository,
  type OrderSummary,
} from "@/server/orders/order-repository";
import type { Db } from "../client";
import { orderFromRows } from "../mappers";
import { isUniqueViolation } from "../pg-errors";
import { lnInvoices, orderEvents, orders, quotes } from "../schema";

const eventRow = (orderId: string, c: StatusChange) => ({
  orderId,
  fromStatus: c.from,
  toStatus: c.to,
  reason: c.reason,
  actor: c.actor ?? "system",
  at: new Date(c.at),
});

export class DrizzleOrderRepository implements OrderRepository {
  constructor(
    private readonly db: Db,
    private readonly cipher: MsisdnCipher,
  ) {}

  /** Order, its invoice and initial history in one transaction. */
  async insert(order: Order, idempotencyKey?: string) {
    try {
      await this.db.transaction(async (tx) => {
        const [{ id }] = await tx
          .insert(orders)
          .values({
            ref: order.ref,
            quoteId: order.quote.id,
            side: order.side,
            status: order.status,
            network: order.network,
            msisdnEnc: this.cipher.encrypt(order.msisdn),
            msisdnHash: this.cipher.hash(order.msisdn),
            lightningAddress: order.lightningAddress,
            preimage: order.preimage,
            idempotencyKey,
            version: order.version,
            createdAt: new Date(order.createdAt),
            updatedAt: new Date(order.updatedAt),
          })
          .returning({ id: orders.id });

        if (order.invoice) {
          await tx.insert(lnInvoices).values({
            orderId: id,
            bolt11: order.invoice.bolt11,
            paymentHash: order.invoice.paymentHash,
            amountSats: order.quote.sats,
            expiresAt: new Date(order.invoice.expiresAt),
          });
        }
        if (order.history.length) await tx.insert(orderEvents).values(order.history.map((c) => eventRow(id, c)));
      });
    } catch (error) {
      if (idempotencyKey && isUniqueViolation(error, "idempotency")) throw new IdempotencyConflictError(idempotencyKey);
      throw error;
    }
  }

  /** Version-checked update + audit event, atomically. */
  async update(next: Order, change: StatusChange) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(orders)
        .set({
          status: next.status,
          preimage: next.preimage,
          updatedAt: new Date(next.updatedAt),
          version: next.version + 1,
        })
        .where(and(eq(orders.ref, next.ref), eq(orders.version, next.version)))
        .returning({ id: orders.id, version: orders.version });
      if (!row) throw new ConcurrencyError(next.ref);

      await tx.insert(orderEvents).values(eventRow(row.id, change));
      return { ...next, version: row.version };
    });
  }

  async findByRef(ref: string) {
    const [row] = await this.db
      .select()
      .from(orders)
      .innerJoin(quotes, eq(orders.quoteId, quotes.id))
      .leftJoin(lnInvoices, eq(lnInvoices.orderId, orders.id))
      .where(eq(orders.ref, ref))
      .limit(1);
    if (!row) return undefined;

    const events = await this.db
      .select()
      .from(orderEvents)
      .where(eq(orderEvents.orderId, row.orders.id))
      .orderBy(asc(orderEvents.at), asc(orderEvents.id));

    return orderFromRows({
      order: row.orders,
      quote: row.quotes,
      invoice: row.ln_invoices,
      events,
      msisdn: this.cipher.decrypt(row.orders.msisdnEnc),
    });
  }

  async findRefByInvoiceHash(paymentHash: string) {
    const [row] = await this.db
      .select({ ref: orders.ref })
      .from(lnInvoices)
      .innerJoin(orders, eq(orders.id, lnInvoices.orderId))
      .where(eq(lnInvoices.paymentHash, paymentHash))
      .limit(1);
    return row?.ref;
  }

  async list({ statuses, updatedBefore, updatedAfter, search, limit = 100 }: OrderQuery): Promise<OrderSummary[]> {
    const where: SQL[] = [];
    if (statuses?.length) where.push(inArray(orders.status, statuses));
    if (updatedBefore) where.push(lt(orders.updatedAt, updatedBefore));
    if (updatedAfter) where.push(gte(orders.updatedAt, updatedAfter));
    // Strip LIKE wildcards so user input only ever matches literally.
    if (search) where.push(ilike(orders.ref, `%${search.replace(/[%_\\]/g, "")}%`));

    const rows = await this.db
      .select({ o: orders, q: quotes })
      .from(orders)
      .innerJoin(quotes, eq(quotes.id, orders.quoteId))
      .where(and(...where))
      .orderBy(desc(orders.updatedAt))
      .limit(limit);

    return rows.map(({ o, q }) => ({
      ref: o.ref,
      side: o.side,
      status: o.status,
      network: o.network,
      valueUgx: q.amountUgx,
      sats: q.amountSats,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
    }));
  }

  async findRefByIdempotencyKey(key: string) {
    const [row] = await this.db.select({ ref: orders.ref }).from(orders).where(eq(orders.idempotencyKey, key)).limit(1);
    return row?.ref;
  }
}
