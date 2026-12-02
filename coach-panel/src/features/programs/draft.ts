/** Editable program draft (client-side) and its pure editing operations. */
import type { BlockItem, DayInput, ItemInput, ProgramDetail, ProgramInput } from '@contract';

export type DraftItem = ItemInput & { key: string };
export type DraftDay = Omit<DayInput, 'items'> & { key: string; items: DraftItem[] };
export interface Draft {
  title: string;
  kind: ProgramInput['kind'];
  notes: string | null;
  days: DraftDay[];
}

let seq = 0;
const newKey = () => `k${Date.now().toString(36)}${(seq++).toString(36)}`;

export function blankItem(): DraftItem {
  return { key: newKey(), exerciseName: '', alternativeName: null, sets: null, reps: null, notes: null, supersetGroup: null, badges: [] };
}

export function blankDay(position: number): DraftDay {
  return { key: newKey(), title: `${position}. Gün`, focus: null, dayType: 'training', notes: null, badges: [], items: [blankItem()] };
}

export function fromBlockItems(items: BlockItem[]): DraftItem[] {
  return items.map((i) => ({ ...blankItem(), ...i, key: newKey() }));
}

export function fromInput(p: ProgramInput): Draft {
  return {
    title: p.title,
    kind: p.kind,
    notes: p.notes ?? null,
    days: p.days.map((d) => ({ ...d, key: newKey(), items: d.items.map((i) => ({ ...blankItem(), ...i, key: newKey() })) })),
  };
}

export function fromDetail(p: ProgramDetail): Draft {
  return {
    title: p.title,
    kind: p.kind,
    notes: p.notes,
    days: p.days.map((d) => ({
      key: d.id,
      id: d.id,
      title: d.title,
      focus: d.focus,
      dayType: d.dayType,
      notes: d.notes,
      badges: d.badges,
      items: d.items.map(({ position: _p, ...i }) => ({ ...i, key: i.id })),
    })),
  };
}

const clean = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

/** Strips client keys and empty rows (a trailing blank row must not fail validation). */
export function toInput(d: Draft): ProgramInput {
  return {
    title: d.title.trim(),
    kind: d.kind,
    notes: clean(d.notes),
    days: d.days.map(({ key: _k, items, ...day }) => ({
      ...day,
      focus: clean(day.focus),
      notes: clean(day.notes),
      items: items
        .filter((i) => i.exerciseName.trim())
        .map(({ key: _key, ...i }) => ({
          ...i,
          exerciseName: i.exerciseName.trim(),
          alternativeName: clean(i.alternativeName),
          reps: clean(i.reps),
          notes: clean(i.notes),
        })),
    })),
  };
}

export function toBlockItems(items: DraftItem[]): BlockItem[] {
  return items.filter((i) => i.exerciseName.trim()).map(({ key: _k, id: _id, ...i }) => i);
}

function nextFreeLetter(items: ItemInput[]): string {
  const used = new Set(items.map((i) => i.supersetGroup).filter(Boolean));
  for (let c = 65; c < 91; c++) if (!used.has(String.fromCharCode(c))) return String.fromCharCode(c);
  return 'Z';
}

/** Puts row `index` into a superset with the row above it. */
export function linkWithPrevious<T extends ItemInput>(items: T[], index: number): T[] {
  if (index <= 0 || index >= items.length) return items;
  const prev = items[index - 1];
  const group = prev.supersetGroup ?? nextFreeLetter(items);
  return items.map((it, i) => {
    if (i === index - 1) return { ...it, supersetGroup: group };
    if (i === index) return { ...it, supersetGroup: group, sets: prev.sets ?? it.sets };
    return it;
  });
}

/** Takes row `index` out of its superset; a group left with one row is dissolved. */
export function unlinkSuperset<T extends ItemInput>(items: T[], index: number): T[] {
  const group = items[index]?.supersetGroup;
  if (!group) return items;
  const next = items.map((it, i) => (i === index ? { ...it, supersetGroup: null } : it));
  const remaining = next.filter((it) => it.supersetGroup === group).length;
  return remaining < 2 ? next.map((it) => (it.supersetGroup === group ? { ...it, supersetGroup: null } : it)) : next;
}

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length || from === to) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
