interface PgError {
  code?: string;
  constraint_name?: string;
}

/** Drizzle wraps driver errors (`cause`); look through for the Postgres error. */
function pgError(error: unknown): PgError | undefined {
  for (let e = error as { cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (typeof (e as PgError).code === "string") return e as PgError;
  }
  return undefined;
}

/** True for a unique-constraint violation, optionally on a constraint whose name contains `constraint`. */
export function isUniqueViolation(error: unknown, constraint?: string) {
  const pg = pgError(error);
  return pg?.code === "23505" && (!constraint || !!pg.constraint_name?.includes(constraint));
}
