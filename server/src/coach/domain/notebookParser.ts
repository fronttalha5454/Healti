/**
 * Notebook page text → editable draft program.
 *
 * The grammar comes from the coach's real notebook pages (see
 * __fixtures__/notebook-pages.ts). The parser is deterministic and never drops
 * a line silently: every line with content ends up in the draft structure, in
 * `meta.rawHeader`, in `coachNoteSuggestions`, or in `warnings`.
 *
 * Privacy default: free text that is not an exercise or a known cue is
 * suggested as a PRIVATE coach note — the coach can choose to show it later.
 */
import { normalizeBadges, type Badge } from './badges.js';
import { parseTrDate, type IsoDate } from './dates.js';

export interface DraftItem {
  exerciseName: string;
  alternativeName: string | null;
  sets: number | null;
  reps: string | null;
  notes: string | null;
  supersetGroup: string | null;
  badges: Badge[];
}

export interface DraftDay {
  title: string;
  focus: string | null;
  dayType: 'training' | 'rest';
  notes: string | null;
  badges: Badge[];
  items: DraftItem[];
}

export interface NotebookMeta {
  studentName?: string;
  date?: IsoDate;
  priceKurus?: number;
  paidKurus?: number;
  rawHeader?: string;
}

export interface ParseWarning {
  line: number;
  text: string;
  reason: string;
}

export interface NotebookDraft {
  meta: NotebookMeta;
  title: string;
  kind: 'full_body' | 'split';
  coachNoteSuggestions: string[];
  days: DraftDay[];
  warnings: ParseWarning[];
}

// ─── Patterns ───

const UNIT = String.raw`(?:\s*(?:saniye|sn|sec|s|dakika|dk))?(?=$|[\s.,;:)\-–=])`;
/** "4x8-10", "3 x 12", "3×max", "3*10", "3 x 40 Saniye" */
const SETS_RE = new RegExp(String.raw`(\d{1,2})\s*[x×X*]\s*(max|maks|\d{1,3}(?:\s*[-–]\s*\d{1,3})?${UNIT})`, 'i');
const SETS_ONLY_RE = new RegExp(String.raw`^\s*${SETS_RE.source}\s*[-–.]*\s*$`, 'i');
const DATE_RE = /(\d{1,2}[./-]\d{1,2}[./-]\d{4})/;
const MONEY_RE = /(\d{1,3}(?:[.,]\d{3})+|\d+)\s*(?:tl|₺|lira)/i;
const PAID_RE = /ödendi|odendi|ödedi|odedi|alındı|alindi|ödeme/i;
const WEEKDAYS = ['pazartesi', 'salı', 'sali', 'çarşamba', 'carsamba', 'perşembe', 'persembe', 'cumartesi', 'cuma', 'pazar'];
const GUN = String.raw`g[üu]n(?=$|[\s.:,\-–])`;
const DAY_NUM_FIRST = new RegExp(String.raw`^(\d{1,2})\s*[.,)]?\s*${GUN}\s*[.:\-–]?\s*(.*)$`, 'iu');
const DAY_NUM_LAST = new RegExp(String.raw`^(.+?)\s*[-–:]?\s*(\d{1,2})\s*[.,]?\s*${GUN}\s*[.]?$`, 'iu');
const DAY_WORD_FIRST = new RegExp(String.raw`^${GUN}\s*(\d{1,2})\s*[.:\-–]?\s*(.*)$`, 'iu');
const DAY_BARE_NUM = /^(\d{1,2})\s*[.)]?\s+([^\d]+)$/u;
const SUPERSET_MARKER = /^(?:süper\s*set|super\s*set|ss)\s*:?\s*/iu;
const REST_RE = /^(?:off|dinlenme|istirahat)(?=$|[\s.,:;/\-–])\s*[.,:;/\-–]*\s*(.*)$/iu;
const DITTO_RE = /["〃“”]|''/;

const MUSCLE_WORDS = [
  'göğüs', 'gogus', 'önkol', 'ön kol', 'onkol', 'sırt', 'sirt', 'arka kol', 'karın', 'karin', 'bacak',
  'omuz', 'trapez', 'kalça', 'kalca', 'kol', 'full body', 'tüm vücut', 'üst vücut', 'alt vücut', 'zayıf bölge', 'baldır',
];

const CUES: Array<[Badge, RegExp]> = [
  ['heavy', /ağır|agır|agir/],
  ['cardio', /kardiyo|kardio|cardio/],
  ['assisted', /yardımlı|yardimli/],
  ['form', /tekni[ğgk]|forma dikkat/],
  ['slow', /yavaş|yavas|tempo/],
  ['warmup', /(?:^|\s)(?:ısın|isin)/],
  ['nutrition', /beslen|protein/],
];

// ─── Small helpers ───

const lower = (s: string) => s.toLocaleLowerCase('tr-TR');
const hasContent = (s: string) => /[\p{L}\p{N}]/u.test(s);
const words = (s: string) => s.split(/\s+/).filter((w) => hasContent(w));
const collapse = (s: string) => s.replace(/\s+/g, ' ').trim();

function cuesIn(text: string): Badge[] {
  const l = lower(text);
  return CUES.filter(([, re]) => re.test(l)).map(([b]) => b);
}

function looksLikeFocus(text: string): boolean {
  const l = lower(text);
  return !/\d/.test(text) && words(text).length <= 5 && MUSCLE_WORDS.some((w) => l.includes(w));
}

function normalizeFocus(text: string): string | null {
  const s = collapse(text.replace(/\s*[-–/]\s*/g, ' - ').replace(/^[\s\-–:.]+|[\s\-–:.]+$/g, ''));
  return s || null;
}

function normalizeReps(raw: string): string {
  const s = lower(raw).trim();
  if (s.startsWith('max') || s.startsWith('maks')) return 'max';
  const time = /^(\d{1,3})\s*(saniye|sn|sec|s|dakika|dk)$/.exec(s);
  if (time) return `${time[1]} ${time[2].startsWith('d') ? 'dk' : 'sn'}`;
  return s.replace(/\s*[-–]\s*/, '-');
}

function stripBullet(line: string): string {
  return line.replace(/^[\s\-–—•·*>]+/, '').trim();
}

function appendText(current: string | null, extra: string): string {
  return current ? `${current} · ${extra}` : extra;
}

interface WorkItem extends DraftItem {
  sourceLine: number;
  sourceText: string;
}

interface WorkDay extends Omit<DraftDay, 'items'> {
  items: WorkItem[];
  number: number | null;
}

// ─── Header ───

function parseHeader(line: string): { meta: NotebookMeta; kindHint: 'split' | 'full_body' | null } | null {
  const meta: NotebookMeta = { rawHeader: line };
  let rest = line;
  let recognised = false;

  const date = DATE_RE.exec(rest);
  if (date) {
    const iso = parseTrDate(date[1]);
    if (iso) meta.date = iso;
    rest = rest.replace(date[0], ' ');
    recognised = true;
  }

  const money = MONEY_RE.exec(rest);
  if (money) {
    const kurus = Number(money[1].replace(/[.,]/g, '')) * 100;
    meta.priceKurus = kurus;
    if (PAID_RE.test(rest)) meta.paidKurus = kurus;
    rest = rest.replace(money[0], ' ');
    recognised = true;
  }

  const l = lower(rest);
  const kindHint = /bölgesel|bolgesel|split/.test(l) ? 'split' : /full ?body|tüm vücut|adaptasyon/.test(l) ? 'full_body' : null;
  if (kindHint || /antrenman|program/.test(l)) recognised = true;

  const nameWords = words(
    rest
      .replace(PAID_RE, ' ')
      .replace(/bölgesel|bolgesel|antrenman\p{L}*|program\p{L}*|full ?body|split|adaptasyon/giu, ' ')
      .replace(/[$₺*#:;,()]/g, ' '),
  ).filter((w) => !WEEKDAYS.includes(lower(w)) && !/\d/.test(w));

  if (nameWords.length >= 1 && nameWords.length <= 4) {
    const capitalised = nameWords.every((w) => /^\p{Lu}/u.test(w));
    if (recognised || (capitalised && nameWords.length >= 2)) {
      meta.studentName = nameWords.join(' ');
      recognised = true;
    }
  }

  return recognised ? { meta, kindHint } : null;
}

// ─── Day headers ───

function matchDayHeader(line: string, allowWeekday: boolean): { number: number | null; title: string; focus: string | null } | null {
  let m = DAY_NUM_FIRST.exec(line) ?? DAY_WORD_FIRST.exec(line);
  if (m) return { number: Number(m[1]), title: `${Number(m[1])}. Gün`, focus: normalizeFocus(m[2] ?? '') };

  m = DAY_NUM_LAST.exec(line);
  if (m && !SETS_RE.test(m[1])) return { number: Number(m[2]), title: `${Number(m[2])}. Gün`, focus: normalizeFocus(m[1]) };

  m = DAY_BARE_NUM.exec(line);
  if (m && looksLikeFocus(m[2])) return { number: Number(m[1]), title: `${Number(m[1])}. Gün`, focus: normalizeFocus(m[2]) };

  if (allowWeekday) {
    const l = lower(line);
    const wd = WEEKDAYS.find((w) => l === w || l.startsWith(`${w} `) || l.startsWith(`${w}:`) || l.startsWith(`${w}-`));
    if (wd && !SETS_RE.test(line)) {
      const title = line.slice(0, wd.length);
      return { number: null, title: title.charAt(0).toLocaleUpperCase('tr-TR') + title.slice(1), focus: normalizeFocus(line.slice(wd.length)) };
    }
  }
  return null;
}

// ─── Exercise names ───

function parseExerciseName(part: string): { name: string; alternative: string | null; notes: string[]; badges: Badge[] } {
  const notes: string[] = [];
  const badges: Badge[] = [];
  const withoutParens = part.replace(/\(([^)]*)\)?/g, (_, inner: string) => {
    const text = collapse(inner);
    if (text) {
      notes.push(text);
      badges.push(...cuesIn(text));
    }
    return ' ';
  });
  const [name, ...alts] = collapse(withoutParens).split(/\s+(?:veya|ya da|yada|or)\s+/i);
  return { name: collapse(name), alternative: alts.length ? collapse(alts.join(' / ')) : null, notes, badges };
}

// ─── Main ───

export function parseNotebook(text: string): NotebookDraft {
  const lines = text.split(/\r?\n/);
  const days: WorkDay[] = [];
  const warnings: ParseWarning[] = [];
  const coachNoteSuggestions: string[] = [];
  let meta: NotebookMeta = {};
  let kindHint: 'split' | 'full_body' | null = null;
  let seenContent = false;
  let lastKind: 'item' | 'note' | 'other' = 'other';
  let pendingSuperset: { group: string; count: number } | null = null;

  const currentDay = (): WorkDay | undefined => days[days.length - 1];
  const lastItem = (): WorkItem | undefined => currentDay()?.items.at(-1);
  const ensureDay = (): WorkDay => {
    let day = currentDay();
    if (!day) {
      day = { title: 'Full Body', focus: null, dayType: 'training', notes: null, badges: [], items: [], number: null };
      days.push(day);
    }
    return day;
  };
  const nextGroup = (day: WorkDay) =>
    String.fromCharCode(65 + new Set(day.items.map((i) => i.supersetGroup).filter(Boolean)).size);
  const newDayAfter = (): WorkDay => {
    const prev = currentDay();
    const number = prev?.number != null ? prev.number + 1 : days.length + 1;
    const day: WorkDay = { title: `${number}. Gün`, focus: null, dayType: 'training', notes: null, badges: [], items: [], number };
    days.push(day);
    return day;
  };

  lines.forEach((raw, index) => {
    const lineNo = index + 1;
    const line = collapse(raw);
    if (!hasContent(line)) return;
    const cleaned = stripBullet(line);
    const isFirst = !seenContent;
    seenContent = true;

    // 1. Header (first content line: name / date / payment)
    if (isFirst && !SETS_RE.test(cleaned) && !matchDayHeader(cleaned, false)) {
      const header = parseHeader(line);
      if (header) {
        meta = header.meta;
        kindHint = header.kindHint;
        lastKind = 'other';
        return;
      }
    }

    // 2. Free-text continuation ("…gelişmesi gereken / yerleri çalışmalıyız")
    if (lastKind === 'note' && !SETS_RE.test(cleaned) && !matchDayHeader(cleaned, true)) {
      coachNoteSuggestions[coachNoteSuggestions.length - 1] += ` ${cleaned}`;
      return;
    }

    // 3. Day header
    const header = matchDayHeader(cleaned, !isFirst);
    if (header) {
      const rest = header.focus ? REST_RE.exec(header.focus) : null;
      const day: WorkDay = {
        title: header.title,
        focus: rest ? null : header.focus,
        dayType: rest ? 'rest' : 'training',
        notes: rest?.[1] ? collapse(rest[1]) : null,
        badges: rest ? normalizeBadges(cuesIn(rest[1] ?? '')) : [],
        items: [],
        number: header.number,
      };
      days.push(day);
      pendingSuperset = null;
      lastKind = 'other';
      return;
    }

    // 4. Rest day line ("Off Beslenmeye proteine dikkat")
    const rest = REST_RE.exec(cleaned);
    if (rest) {
      let day = currentDay();
      if (!day || day.items.length > 0) day = newDayAfter();
      day.dayType = 'rest';
      if (rest[1]) day.notes = appendText(day.notes, collapse(rest[1]));
      day.badges = normalizeBadges([...day.badges, ...cuesIn(rest[1] ?? '')]);
      lastKind = 'other';
      return;
    }

    // 5. Bare superset marker ("* Süperset")
    let body = cleaned;
    let forceSuperset = false;
    if (SUPERSET_MARKER.test(body)) {
      body = body.replace(SUPERSET_MARKER, '').trim();
      if (!hasContent(body)) {
        pendingSuperset = { group: nextGroup(ensureDay()), count: 0 };
        lastKind = 'other';
        return;
      }
      forceSuperset = true;
    }

    // 6. Parenthesised line → note on the exercise above
    const paren = /^\((.*)\)?$/.exec(body);
    if (paren && body.startsWith('(')) {
      const inner = collapse(paren[1].replace(/\)$/, ''));
      const target = lastItem();
      if (target) {
        target.notes = appendText(target.notes, inner);
        target.badges = normalizeBadges([...target.badges, ...cuesIn(inner)]);
      } else {
        const day = ensureDay();
        day.notes = appendText(day.notes, inner);
      }
      lastKind = 'other';
      return;
    }

    // 7. Sets-only line ("3x12" under "Z biceps curl + Triceps Push down")
    if (SETS_ONLY_RE.test(body)) {
      const m = SETS_RE.exec(body)!;
      const day = currentDay();
      const targets: WorkItem[] = [];
      for (let i = (day?.items.length ?? 0) - 1; i >= 0 && day!.items[i].sets === null; i--) targets.unshift(day!.items[i]);
      if (targets.length === 0) {
        warnings.push({ line: lineNo, text: line, reason: 'Bu set/tekrar bir harekete bağlanamadı.' });
      } else {
        for (const t of targets) {
          t.sets = Number(m[1]);
          t.reps = normalizeReps(m[2]);
        }
      }
      pendingSuperset = null;
      lastKind = 'other';
      return;
    }

    const setsMatch = SETS_RE.exec(body);
    const plusParts = body.split(/\s+\+\s+|\s*\+\s*(?=\p{L})/u);
    const isMulti = plusParts.length > 1;

    if (!setsMatch && !isMulti && !pendingSuperset && !forceSuperset) {
      const cues = cuesIn(body);
      // 8. Cue-only line ("Kardio unutma", "* Kardiyo yaptır")
      if (cues.length > 0 && words(body).length <= 5) {
        const dayLevel = cues.some((c) => c === 'cardio' || c === 'nutrition');
        const target = lastItem();
        if (dayLevel || !target) {
          const day = ensureDay();
          day.badges = normalizeBadges([...day.badges, ...cues]);
          day.notes = appendText(day.notes, body);
        } else {
          target.badges = normalizeBadges([...target.badges, ...cues]);
          target.notes = appendText(target.notes, body);
        }
        lastKind = 'other';
        return;
      }
      // 9. Free text → private coach note suggestion
      if (words(body).length >= 5) {
        coachNoteSuggestions.push(body);
        lastKind = 'note';
        return;
      }
      // 10. Focus line right after a bare day header ("1. gün" / "Göğüs-Önkol")
      const day = currentDay();
      if (day && !day.focus && day.items.length === 0 && looksLikeFocus(body)) {
        day.focus = normalizeFocus(body);
        lastKind = 'other';
        return;
      }
    }

    // 11. Exercise line(s)
    const day = ensureDay();
    let namePart = setsMatch ? body.slice(0, setsMatch.index) : body;
    const trailing = setsMatch ? collapse(body.slice(setsMatch.index + setsMatch[0].length).replace(/^[\s\-–=.]+/, '')) : '';
    namePart = namePart.replace(/[\s=:\-–]+$/, '').trim();

    if (DITTO_RE.test(namePart)) {
      const prev = lastItem() ?? days.flatMap((d) => d.items).at(-1);
      const prevWord = prev?.exerciseName.split(' ').at(-1);
      if (prevWord) {
        namePart = collapse(namePart.replace(DITTO_RE, prevWord));
        warnings.push({ line: lineNo, text: line, reason: `Tırnak (") işareti üst satırdaki "${prevWord}" olarak okundu, kontrol et.` });
      } else {
        namePart = collapse(namePart.replace(DITTO_RE, ''));
      }
    }

    const parts = namePart.split(/\s*\+\s*/).filter(hasContent);
    const trailingCues = cuesIn(trailing);
    const trailingNote = trailing && hasContent(trailing) && trailingCues.length === 0 ? trailing : null;

    let group: string | null = null;
    if (parts.length > 1) {
      group = pendingSuperset?.group ?? nextGroup(day);
      pendingSuperset = null;
    } else if (pendingSuperset) {
      group = pendingSuperset.group;
      pendingSuperset.count += 1;
      if (pendingSuperset.count >= 2) pendingSuperset = null;
    } else if (forceSuperset) {
      group = nextGroup(day);
    }

    for (const part of parts.length ? parts : [namePart]) {
      const parsed = parseExerciseName(part);
      const notes = [...parsed.notes, ...(trailingNote ? [trailingNote] : [])];
      day.items.push({
        exerciseName: parsed.name || part,
        alternativeName: parsed.alternative,
        sets: setsMatch ? Number(setsMatch[1]) : null,
        reps: setsMatch ? normalizeReps(setsMatch[2]) : null,
        notes: notes.length ? notes.join(' · ') : null,
        supersetGroup: group,
        badges: normalizeBadges([...parsed.badges, ...trailingCues]),
        sourceLine: lineNo,
        sourceText: line,
      });
    }
    lastKind = 'item';
  });

  // Exercises whose sets never arrived.
  for (const day of days) {
    for (const item of day.items) {
      if (item.sets === null && item.reps === null) {
        warnings.push({ line: item.sourceLine, text: item.sourceText, reason: 'Set x tekrar okunamadı, elle gir.' });
      }
    }
  }
  warnings.sort((a, b) => a.line - b.line);

  const kind = days.length > 1 || kindHint === 'split' || days.some((d) => (d.number ?? 1) > 1) ? 'split' : 'full_body';
  return {
    meta,
    title: kind === 'split' ? 'Bölgesel Program' : 'Full Body Program',
    kind,
    coachNoteSuggestions,
    days: days.map(({ number: _n, items, ...d }) => ({
      ...d,
      items: items.map(({ sourceLine: _l, sourceText: _t, ...item }) => item),
    })),
    warnings,
  };
}
