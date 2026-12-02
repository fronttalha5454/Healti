import { describe, expect, it } from 'vitest';
import { parseNotebook, type NotebookDraft } from './notebookParser.js';
import {
  FULL_BODY_PAGE,
  SPLIT_PAGE_BULLETS,
  SPLIT_PAGE_DAYS_1_2,
  SPLIT_PAGE_DAYS_3_5,
  SPLIT_PAGE_DAY_6,
} from './__fixtures__/notebook-pages.js';

const names = (d: NotebookDraft, day = 0) => d.days[day].items.map((i) => i.exerciseName);

describe('defter: full body sayfası', () => {
  const draft = parseNotebook(FULL_BODY_PAGE);

  it('reads student name, date and the paid amount from the header', () => {
    expect(draft.meta).toMatchObject({ studentName: 'Ahmet Yılmaz', date: '2026-10-27', paidKurus: 120000 });
  });

  it('is a single full body day', () => {
    expect(draft.kind).toBe('full_body');
    expect(draft.days).toHaveLength(1);
    expect(draft.days[0]).toMatchObject({ title: 'Full Body', dayType: 'training' });
    expect(names(draft)).toEqual([
      'Goblet squat',
      'LAT Pull down',
      'Dumbell Bench',
      'Dumbell Shoulder Press',
      'Romanian dealift',
      'Biceps Curl',
      'Tripseps Push down',
      'Plank',
    ]);
  });

  it('splits "veya" into an alternative exercise', () => {
    expect(draft.days[0].items[0]).toMatchObject({ exerciseName: 'Goblet squat', alternativeName: 'Barbel Squat', sets: 3, reps: '12' });
  });

  it('attaches a parenthesised line to the exercise above it', () => {
    expect(draft.days[0].items[1]).toMatchObject({ notes: 'Barfiks yardımlı olabilir', badges: ['assisted'] });
  });

  it('turns "A + B 3x12" into a superset with equal sets', () => {
    const [curl, push] = draft.days[0].items.slice(5, 7);
    expect(curl).toMatchObject({ supersetGroup: 'A', sets: 3, reps: '12' });
    expect(push).toMatchObject({ supersetGroup: 'A', sets: 3, reps: '12' });
  });

  it('reads timed sets', () => {
    expect(draft.days[0].items[7]).toMatchObject({ exerciseName: 'Plank', sets: 3, reps: '40 sn' });
  });

  it('has no warnings for a clean page', () => {
    expect(draft.warnings).toEqual([]);
  });
});

describe('defter: bölgesel program (1–2. gün)', () => {
  const draft = parseNotebook(SPLIT_PAGE_DAYS_1_2);

  it('recognises "Göğüs-Önkol - 1.gün" style headers', () => {
    expect(draft.kind).toBe('split');
    expect(draft.meta.studentName).toBe('Ahmet Yılmaz');
    expect(draft.days.map((d) => [d.title, d.focus])).toEqual([
      ['1. Gün', 'Göğüs - Önkol'],
      ['2. Gün', 'Sırt - Arka kol'],
    ]);
    expect(draft.days[0].items).toHaveLength(6);
    expect(draft.days[1].items).toHaveLength(6);
  });

  it('keeps descending rep ranges as written and ignores trailing dashes', () => {
    expect(draft.days[0].items[3]).toMatchObject({ exerciseName: 'Pec deck', sets: 3, reps: '12' });
    expect(draft.days[0].items[4]).toMatchObject({ sets: 3, reps: '12-10' });
  });

  it('puts the cardio reminder on the day', () => {
    expect(draft.days[0].badges).toEqual(['cardio']);
    expect(draft.days[0].notes).toBe('Kardiyo yaptır');
    expect(draft.days[1].badges).toEqual(['cardio']);
  });

  it('moves "(halat)" into the exercise note', () => {
    expect(draft.days[1].items[4]).toMatchObject({ exerciseName: 'Tripseps Push down', notes: 'halat', sets: 3, reps: '12-15' });
  });
});

describe('defter: madde işaretli sayfa', () => {
  const draft = parseNotebook(SPLIT_PAGE_BULLETS);

  it('reads the date without a payment', () => {
    expect(draft.meta).toMatchObject({ studentName: 'Mert Kaya', date: '2026-11-02' });
    expect(draft.meta.paidKurus).toBeUndefined();
  });

  it('keeps free-text strategy notes private (coach note suggestion)', () => {
    expect(draft.coachNoteSuggestions).toEqual(['Haftada her kası 2 kez çalışmalı']);
  });

  it('uses a focus line right after a bare day header', () => {
    expect(draft.days[0]).toMatchObject({ title: '1. Gün', focus: 'Göğüs - Önkol' });
  });

  it('recognises "2 Sırt-Arka kol" as the second day', () => {
    expect(draft.days[1]).toMatchObject({ title: '2. Gün', focus: 'Sırt - Arka kol' });
    expect(draft.days[1].items).toHaveLength(6);
  });

  it('reads an inline "ağır gir" as a heavy badge', () => {
    expect(draft.days[0].items[0]).toMatchObject({ exerciseName: 'Barbell Bench Press', sets: 4, reps: '6-8', badges: ['heavy'] });
  });

  it('resolves a ditto mark from the line above and warns about it', () => {
    expect(draft.days[0].items[1].exerciseName).toBe('incline dumbell Press');
    expect(draft.warnings.some((w) => w.line === 6 && w.reason.includes('"'))).toBe(true);
  });

  it('skips empty bullets', () => {
    expect(draft.days[0].items).toHaveLength(5);
  });
});

describe('defter: 3–5. gün', () => {
  const draft = parseNotebook(SPLIT_PAGE_DAYS_3_5);

  it('marks the "Off" day as rest with its nutrition note', () => {
    expect(draft.days.map((d) => d.dayType)).toEqual(['training', 'rest', 'training']);
    expect(draft.days[1]).toMatchObject({ title: '4. Gün', notes: 'Beslenmeye proteine dikkat', badges: ['nutrition'], items: [] });
  });

  it('reads abbreviations and "=" separators', () => {
    expect(names(draft, 0)).toEqual(['Leg press', 'RDL', 'Leg ext.', 'Seated leg Curl', 'Stand calf raise', 'Rus twist']);
    expect(draft.days[0].items[5]).toMatchObject({ sets: 3, reps: '20' });
    expect(draft.days[0].focus).toBe('Karın - Bacak');
  });
});

describe('defter: 6. gün', () => {
  const draft = parseNotebook(SPLIT_PAGE_DAY_6);

  it('builds a superset from "Süperset" / "A + B" / "3x12" lines', () => {
    const items = draft.days[0].items;
    expect(items.map((i) => i.exerciseName)).toEqual([
      'incline Bench Press',
      'Chest Destekli Row',
      'Dumbell Lateral',
      'Z biceps curl',
      'Triceps Push down',
      'Cable Crunch',
    ]);
    expect(items[3]).toMatchObject({ supersetGroup: 'A', sets: 3, reps: '12' });
    expect(items[4]).toMatchObject({ supersetGroup: 'A', sets: 3, reps: '12' });
    expect(items[5].supersetGroup).toBeNull();
  });

  it('is a split program even when only a later day is on the page', () => {
    expect(draft.kind).toBe('split');
    expect(draft.days[0].title).toBe('6. Gün');
  });

  it('collects the closing paragraph as one private coach note', () => {
    expect(draft.coachNoteSuggestions).toEqual([
      'Son 5 aylık sürede zaten gelişim kaydettik bazı bölgelerde baskın ve gelişmesi gereken yerleri çalışmalıyız',
    ]);
  });
});

describe('defter: birden çok sayfa birlikte', () => {
  it('parses consecutive photos into one 6-day program', () => {
    const draft = parseNotebook([SPLIT_PAGE_DAYS_1_2, SPLIT_PAGE_DAYS_3_5, SPLIT_PAGE_DAY_6].join('\n\n'));
    expect(draft.days.map((d) => d.title)).toEqual(['1. Gün', '2. Gün', '3. Gün', '4. Gün', '5. Gün', '6. Gün']);
    expect(draft.kind).toBe('split');
  });
});

describe('defter: kenar durumları', () => {
  it('parses empty text into an empty draft', () => {
    const draft = parseNotebook('   \n\n ');
    expect(draft.days).toEqual([]);
    expect(draft.warnings).toEqual([]);
  });

  it('keeps an exercise without sets and warns', () => {
    const draft = parseNotebook('1. gün\nFace pull\nLeg press 4x10');
    expect(draft.days[0].items[0]).toMatchObject({ exerciseName: 'Face pull', sets: null, reps: null });
    expect(draft.warnings).toEqual([{ line: 2, text: 'Face pull', reason: 'Set x tekrar okunamadı, elle gir.' }]);
  });

  it('accepts ×, X and * as the sets separator and "max" reps', () => {
    const draft = parseNotebook('Barfiks 3×max\nŞınav 4X15\nDips 3*10');
    expect(draft.days[0].items.map((i) => [i.sets, i.reps])).toEqual([[3, 'max'], [4, '15'], [3, '10']]);
  });

  it('does not accept more than 20 sets (misread digits) and warns instead', () => {
    const draft = parseNotebook('Leg press 25x10');
    expect(draft.days[0].items[0]).toMatchObject({ exerciseName: 'Leg press', sets: null, reps: '10' });
    expect(draft.warnings[0]).toMatchObject({ line: 1, reason: 'Set sayısı 20\'den fazla okundu, kontrol et.' });
  });

  it('warns about a sets line that belongs to nothing', () => {
    const draft = parseNotebook('1. gün\n3x12');
    expect(draft.warnings[0]).toMatchObject({ line: 2, reason: 'Bu set/tekrar bir harekete bağlanamadı.' });
  });

  it('leaves a trace of every non-empty line (nothing is dropped silently)', () => {
    for (const page of [FULL_BODY_PAGE, SPLIT_PAGE_DAYS_1_2, SPLIT_PAGE_BULLETS, SPLIT_PAGE_DAYS_3_5, SPLIT_PAGE_DAY_6]) {
      const json = JSON.stringify(parseNotebook(page)).toLocaleLowerCase('tr-TR');
      for (const line of page.split('\n')) {
        // The sets/reps token is normalised ("40 Saniye" → "40 sn"), so look at the rest of the line.
        if (/^\W*s[üu]per\s*set\W*$/iu.test(line)) continue; // represented by supersetGroup
        const words = line.replace(/\d+\s*[x×X*]\s*\S+(\s*(saniye|sn|dk|dakika))?/i, '').match(/[\p{L}]{3,}/gu);
        if (!words) continue;
        const longest = words.reduce((a, b) => (b.length > a.length ? b : a));
        expect(json, `satır kayboldu: "${line}"`).toContain(longest.toLocaleLowerCase('tr-TR'));
      }
    }
  });
});
