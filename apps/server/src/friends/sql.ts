/**
 * The few database calls the friends code needs, behind a small interface so the same code runs on
 * Cloudflare D1 in production and on Node's built-in SQLite in the tests (both are SQLite).
 *
 * Every query uses `?` placeholders with separate values. Never build SQL by pasting in text from a
 * request: that is how SQL injection happens.
 */
export type SqlValue = string | number | null;

export interface Statement {
  query: string;
  params: SqlValue[];
}

export interface Sql {
  all<T>(query: string, ...params: SqlValue[]): Promise<T[]>;
  first<T>(query: string, ...params: SqlValue[]): Promise<T | null>;
  /** Runs a write and returns how many rows it changed. */
  run(query: string, ...params: SqlValue[]): Promise<number>;
  /** Runs several statements in one trip, all or nothing. Returns each statement's rows. */
  batch(statements: Statement[]): Promise<unknown[][]>;
}

export const stmt = (query: string, ...params: SqlValue[]): Statement => ({ query, params });

/** The production database: a Cloudflare D1 binding. */
export function d1Sql(db: D1Database): Sql {
  const prepare = (q: string, p: SqlValue[]) => db.prepare(q).bind(...p);
  return {
    async all<T>(q: string, ...p: SqlValue[]) {
      return (await prepare(q, p).all<T>()).results;
    },
    first: <T>(q: string, ...p: SqlValue[]) => prepare(q, p).first<T>(),
    async run(q, ...p) {
      return (await prepare(q, p).run()).meta.changes;
    },
    async batch(list) {
      const results = await db.batch(list.map((s) => prepare(s.query, s.params)));
      return results.map((r) => r.results);
    },
  };
}

/** True when a write failed because a UNIQUE or PRIMARY KEY value already exists. */
export function isUniqueViolation(e: unknown): boolean {
  return /UNIQUE constraint failed|PRIMARY KEY/i.test(String((e as Error)?.message ?? e));
}
