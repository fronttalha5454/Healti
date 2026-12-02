import type { BlockItem } from '@contract';

const LINE = /^(.*?)(?:\s+(\d{1,2})\s*[x×*]\s*([^()]+?))?\s*(?:\((.+)\))?\s*$/i;

/** One exercise per line: "Name 3x12 (note)"; a leading "+" joins the line above in a superset. */
export function parseBlockText(text: string): BlockItem[] {
  const items: BlockItem[] = [];
  let letter = 64;
  for (const raw of text.split('\n')) {
    const joins = /^\s*\+/.test(raw);
    const line = raw.replace(/^\s*\+\s*/, '').trim();
    if (!line) continue;
    const m = LINE.exec(line)!;
    const item: BlockItem = {
      exerciseName: m[1].trim(),
      alternativeName: null,
      sets: m[2] ? Number(m[2]) : null,
      reps: m[3]?.trim() || null,
      notes: m[4]?.trim() || null,
      supersetGroup: null,
      badges: [],
    };
    const prev = items.at(-1);
    if (joins && prev) {
      if (!prev.supersetGroup) prev.supersetGroup = String.fromCharCode(++letter);
      item.supersetGroup = prev.supersetGroup;
    }
    items.push(item);
  }
  return items;
}

export function blockToText(items: BlockItem[]): string {
  return items
    .map((i, k) => {
      const joins = !!i.supersetGroup && items[k - 1]?.supersetGroup === i.supersetGroup;
      const sets = i.sets ? ` ${i.sets}x${i.reps ?? ''}`.trimEnd() : '';
      return `${joins ? '+ ' : ''}${i.exerciseName}${sets}${i.notes ? ` (${i.notes})` : ''}`;
    })
    .join('\n');
}
