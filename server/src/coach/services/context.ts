import type { Db } from '../db/client.js';
import { todayInIstanbul, type IsoDate } from '../domain/dates.js';

/** Everything a service needs besides its arguments. `now` is injectable for tests. */
export interface ServiceCtx {
  db: Db;
  now: () => Date;
  today: () => IsoDate;
}

export function createCtx(db: Db, now: () => Date = () => new Date()): ServiceCtx {
  return { db, now, today: () => todayInIstanbul(now()) };
}

/** Transaction or root db — both expose the same query API. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0] | Db;
