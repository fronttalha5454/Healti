export const SUPERSET_MIN = 2;
export const SUPERSET_MAX = 4;

interface SupersetRow {
  sets: number | null;
  supersetGroup: string | null;
}

/**
 * Validates the supersets of ONE day (rows in display order) and renames the
 * groups to A, B, C… so coaches can type anything ("x", "1", "ss").
 */
export function normalizeSupersets<T extends SupersetRow>(rows: T[]): { items: T[]; errors: string[] } {
  const errors = new Set<string>();
  const rename = new Map<string, string>();
  const positions = new Map<string, number[]>();

  rows.forEach((row, i) => {
    const raw = row.supersetGroup?.trim();
    if (!raw) return;
    if (!rename.has(raw)) rename.set(raw, String.fromCharCode(65 + rename.size));
    positions.set(raw, [...(positions.get(raw) ?? []), i]);
  });

  for (const idxs of positions.values()) {
    if (idxs.length < SUPERSET_MIN) errors.add('Süperset en az 2 hareketten oluşmalı.');
    if (idxs.length > SUPERSET_MAX) errors.add('Bir süpersette en fazla 4 hareket olabilir.');
    if (idxs.some((v, k) => k > 0 && v !== idxs[k - 1] + 1)) errors.add('Süperset hareketleri art arda olmalı.');
    const sets = new Set(idxs.map((i) => rows[i].sets));
    if (sets.size > 1) errors.add('Süpersetteki hareketlerin set sayısı aynı olmalı.');
  }

  const items = rows.map((row) => {
    const raw = row.supersetGroup?.trim();
    return { ...row, supersetGroup: raw ? (rename.get(raw) ?? null) : null };
  });
  return { items, errors: [...errors] };
}
