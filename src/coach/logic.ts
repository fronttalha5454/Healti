/** Pure helpers for the student "Koçum" screens. */
import type { Badge, LastPerformance, OverloadHint, StudentHome, StudentItem } from '@contract';

export const BADGE_LABELS: Record<Badge, string> = {
  heavy: 'Ağır gir',
  cardio: 'Kardiyo unutma',
  form: 'Tekniğe dikkat',
  assisted: 'Yardımlı olabilir',
  slow: 'Yavaş tempo',
  warmup: 'Isınmayı atlama',
  nutrition: 'Beslenmeye dikkat',
};

export const DEFAULT_SET_COUNT = 3;

export interface ItemGroup {
  group: string | null;
  items: StudentItem[];
}

/** Consecutive rows with the same superset letter form one group; others stand alone. */
export function groupSupersets(items: StudentItem[]): ItemGroup[] {
  const groups: ItemGroup[] = [];
  for (const it of items) {
    const prev = groups.at(-1);
    if (it.supersetGroup && prev?.group === it.supersetGroup) prev.items.push(it);
    else groups.push({ group: it.supersetGroup, items: [it] });
  }
  return groups;
}

/** Rows to show: the coach's set count (3 if unspecified), or more if extra sets were logged. */
export function plannedSetCount(item: StudentItem, loggedSetNumbers: number[]): number {
  return Math.max(item.sets ?? DEFAULT_SET_COUNT, ...loggedSetNumbers, 1);
}

const kg = (n: number) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(n);

/** Last time's numbers for this set (or the last known set), so the student only confirms. */
export function initialSetValues(item: StudentItem, setNumber: number): { weight: string; reps: string } {
  const sets = item.last?.sets ?? [];
  const match = sets.find((s) => s.setNumber === setNumber) ?? sets.at(-1);
  return {
    weight: match?.weightKg != null ? String(match.weightKg) : '',
    reps: match?.reps != null ? String(match.reps) : '',
  };
}

export function formatLast(last: LastPerformance): string {
  return last.sets
    .map((s, i) => {
      if (s.weightKg == null) return `${s.reps ?? '–'} tekrar`;
      return i === 0 ? `${kg(s.weightKg)} kg × ${s.reps ?? '–'}` : `${kg(s.weightKg)} × ${s.reps ?? '–'}`;
    })
    .join(', ');
}

export function hintText(hint: OverloadHint | null): string | null {
  if (hint === 'increase') return 'Geçen sefer tüm setleri tamamladın. Ağırlığı biraz artır.';
  if (hint === 'repeat') return 'Aynı ağırlıkla tekrarlarını artırmaya çalış.';
  return null;
}

export function packageNotice(pkg: StudentHome['package']): string | null {
  if (!pkg) return null;
  if (pkg.status === 'expired') return 'Paketin bitti. Devam etmek için koçunla konuş.';
  if (pkg.status !== 'expiring') return null;
  if (pkg.remainingDays === 1) return 'Paketinin bugün son günü. Yenilemek için koçunla konuş.';
  return `Paketinin bitmesine ${pkg.remainingDays} gün kaldı. Yenilemek için koçunla konuş.`;
}

/** "3×8-10" like the notebook. */
export function target(item: Pick<StudentItem, 'sets' | 'reps'>): string {
  if (item.sets && item.reps) return `${item.sets}×${item.reps}`;
  if (item.sets) return `${item.sets} set`;
  return item.reps ?? '';
}

/** Parses "62,5" / "62.5" → 62.5; empty → null; invalid → NaN. */
export function parseNumber(input: string): number | null {
  const s = input.trim().replace(',', '.');
  if (!s) return null;
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : Number.NaN;
}
