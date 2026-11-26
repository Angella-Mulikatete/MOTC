import { and, count, desc, eq, isNotNull, isNull } from "drizzle-orm";
import type { Side } from "@/core/trade/types";
import type { Finding, FindingKind, FindingRepository, NewFinding } from "@/server/reconciliation/finding-repository";
import type { Db } from "../client";
import { reconciliationFindings as findings } from "../schema";

const toFinding = (r: typeof findings.$inferSelect): Finding => ({
  id: r.id,
  orderRef: r.orderRef,
  side: r.side,
  kind: r.kind as FindingKind,
  detail: r.detail,
  foundAt: r.foundAt.toISOString(),
  lastSeenAt: r.lastSeenAt.toISOString(),
  ...(r.resolvedAt && { resolvedAt: r.resolvedAt.toISOString(), resolvedBy: r.resolvedBy ?? undefined, resolution: r.resolution ?? undefined }),
});

export class DrizzleFindingRepository implements FindingRepository {
  constructor(private readonly db: Db) {}

  /** Bump the open one if it exists; otherwise insert (the partial unique index stops duplicates). */
  async record(finding: NewFinding, at: Date) {
    const open = and(eq(findings.orderRef, finding.orderRef), eq(findings.kind, finding.kind), isNull(findings.resolvedAt));
    const bumped = await this.db.update(findings).set({ lastSeenAt: at, detail: finding.detail }).where(open).returning({ id: findings.id });
    if (bumped.length > 0) return false;
    const inserted = await this.db
      .insert(findings)
      .values({ ...finding, foundAt: at, lastSeenAt: at })
      .onConflictDoNothing()
      .returning({ id: findings.id });
    return inserted.length === 1;
  }

  async list({ open, limit = 100 }: { open: boolean; limit?: number }) {
    const rows = await this.db
      .select()
      .from(findings)
      .where(open ? isNull(findings.resolvedAt) : isNotNull(findings.resolvedAt))
      .orderBy(open ? desc(findings.foundAt) : desc(findings.resolvedAt))
      .limit(limit);
    return rows.map(toFinding);
  }

  async listForOrder(orderRef: string) {
    const rows = await this.db.select().from(findings).where(eq(findings.orderRef, orderRef)).orderBy(findings.foundAt);
    return rows.map(toFinding);
  }

  async resolve(id: string, by: string, resolution: string, at: Date) {
    const rows = await this.db
      .update(findings)
      .set({ resolvedAt: at, resolvedBy: by, resolution })
      .where(and(eq(findings.id, id), isNull(findings.resolvedAt)))
      .returning({ id: findings.id });
    return rows.length === 1;
  }

  async countOpen(side: Side) {
    const [row] = await this.db.select({ n: count() }).from(findings).where(and(eq(findings.side, side), isNull(findings.resolvedAt)));
    return row.n;
  }
}
