import { describe, expect, it } from 'vitest';
import type { StudentItem } from '@contract';
import { formatLast, groupSupersets, hintText, initialSetValues, packageNotice, plannedSetCount } from './logic';

const item = (over: Partial<StudentItem> = {}): StudentItem => ({
  id: 'i1', position: 1, exerciseName: 'Leg press', alternativeName: null, sets: 3, reps: '8-10', notes: null,
  supersetGroup: null, badges: [], last: null, hint: null, ...over,
});

describe('süperset grupları', () => {
  it('keeps plain rows alone and groups superset rows together in order', () => {
    const groups = groupSupersets([item({ id: 'a' }), item({ id: 'b', supersetGroup: 'A' }), item({ id: 'c', supersetGroup: 'A' }), item({ id: 'd' })]);
    expect(groups.map((g) => [g.group, g.items.map((i) => i.id)])).toEqual([
      [null, ['a']],
      ['A', ['b', 'c']],
      [null, ['d']],
    ]);
  });
});

describe('set satırları', () => {
  it('plans the coach\'s set count, or 3 when not given, and grows with extra sets', () => {
    expect(plannedSetCount(item({ sets: 4 }), [])).toBe(4);
    expect(plannedSetCount(item({ sets: null }), [])).toBe(3);
    expect(plannedSetCount(item({ sets: 3 }), [5])).toBe(5);
  });

  it('pre-fills last time\'s numbers for the same set', () => {
    const last = { performedOn: '2026-11-25', exerciseName: 'Leg press', sets: [
      { setNumber: 1, weightKg: 80, reps: 10, completed: true },
      { setNumber: 2, weightKg: 85, reps: 9, completed: true },
    ] };
    expect(initialSetValues(item({ last }), 2)).toEqual({ weight: '85', reps: '9' });
    // A set that did not exist last time uses the last known set.
    expect(initialSetValues(item({ last }), 3)).toEqual({ weight: '85', reps: '9' });
    expect(initialSetValues(item(), 1)).toEqual({ weight: '', reps: '' });
  });

  it('writes last time compactly', () => {
    expect(formatLast({ performedOn: '2026-11-25', exerciseName: 'Leg press', sets: [
      { setNumber: 1, weightKg: 80, reps: 10, completed: true },
      { setNumber: 2, weightKg: 80, reps: 10, completed: true },
      { setNumber: 3, weightKg: 82.5, reps: 8, completed: true },
    ] })).toBe('80 kg × 10, 80 × 10, 82,5 × 8');
    expect(formatLast({ performedOn: '2026-11-25', exerciseName: 'Plank', sets: [{ setNumber: 1, weightKg: null, reps: 40, completed: true }] })).toBe('40 tekrar');
  });

  it('turns the overload hint into plain advice', () => {
    expect(hintText('increase')).toBe('Geçen sefer tüm setleri tamamladın. Ağırlığı biraz artır.');
    expect(hintText('repeat')).toBe('Aynı ağırlıkla tekrarlarını artırmaya çalış.');
    expect(hintText(null)).toBeNull();
  });
});

describe('paket uyarısı', () => {
  it('only speaks up when the package is ending or over', () => {
    expect(packageNotice({ remainingDays: 20, status: 'active', endDate: '2026-12-30' })).toBeNull();
    expect(packageNotice({ remainingDays: 3, status: 'expiring', endDate: '2026-12-05' })).toBe('Paketinin bitmesine 3 gün kaldı. Yenilemek için koçunla konuş.');
    expect(packageNotice({ remainingDays: 1, status: 'expiring', endDate: '2026-12-03' })).toBe('Paketinin bugün son günü. Yenilemek için koçunla konuş.');
    expect(packageNotice({ remainingDays: 0, status: 'expired', endDate: '2026-12-01' })).toBe('Paketin bitti. Devam etmek için koçunla konuş.');
  });
});
