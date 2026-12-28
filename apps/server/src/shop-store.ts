import type { Db } from './db.ts';

/**
 * Data access for what a child bought with stars (specification section 8.4). A row never holds
 * anything the child wrote: only identifiers of shipped content, a price and a time.
 */

export type UnlockKind = 'thing' | 'backdrop';

export type Unlock = {
  kind: UnlockKind;
  /** The identifier in the shipped content. */
  ref: string;
  /** The stars paid, as the price stood on that day. */
  price: number;
  boughtAt: number;
  /** "room" for a decoration that is out, a character for an accessory that is worn, else null. */
  usedBy: string | null;
};

type Row = { kind: UnlockKind; ref: string; price: number; bought_at: number; used_by: string | null };

/** Everything a child bought, in the order it was bought. */
export function listUnlocks(db: Db, childId: string): Unlock[] {
  const rows = db
    .prepare('SELECT kind, ref, price, bought_at, used_by FROM unlocks WHERE child_id = ? ORDER BY bought_at, rowid')
    .all(childId) as Row[];
  return rows.map((row) => ({
    kind: row.kind,
    ref: row.ref,
    price: row.price,
    boughtAt: row.bought_at,
    usedBy: row.used_by,
  }));
}

export function spentStars(db: Db, childId: string): number {
  const row = db.prepare('SELECT COALESCE(SUM(price), 0) AS spent FROM unlocks WHERE child_id = ?').get(childId) as {
    spent: number;
  };
  return row.spent;
}

export function addUnlock(
  db: Db,
  input: { childId: string; kind: UnlockKind; ref: string; price: number; now: number; usedBy: string | null },
): void {
  db.prepare('INSERT INTO unlocks (child_id, kind, ref, price, bought_at, used_by) VALUES (?, ?, ?, ?, ?, ?)').run(
    input.childId,
    input.kind,
    input.ref,
    input.price,
    input.now,
    input.usedBy,
  );
}

/** Says where one thing of a child is, and takes each of the others out of use that is named. */
export function setUse(
  db: Db,
  childId: string,
  ref: string,
  usedBy: string | null,
  putAway: readonly string[] = [],
): void {
  const clear = db.prepare("UPDATE unlocks SET used_by = NULL WHERE child_id = ? AND kind = 'thing' AND ref = ?");
  for (const other of putAway) clear.run(childId, other);
  db.prepare("UPDATE unlocks SET used_by = ? WHERE child_id = ? AND kind = 'thing' AND ref = ?").run(
    usedBy,
    childId,
    ref,
  );
}
