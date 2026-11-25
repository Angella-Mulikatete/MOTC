const registry = globalThis as typeof globalThis & { __motc?: Map<string, unknown> };

/**
 * One instance per server process. Survives dev hot reloads and is shared by
 * every route handler, so in-memory stores and the event bus stay consistent.
 */
export function singleton<T>(key: string, create: () => T): T {
  registry.__motc ??= new Map();
  if (!registry.__motc.has(key)) registry.__motc.set(key, create());
  return registry.__motc.get(key) as T;
}
