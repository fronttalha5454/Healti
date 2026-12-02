import { describe, expect, it } from 'vitest';
import { normalizeSupersets } from './superset.js';

const row = (sets: number | null, supersetGroup: string | null) => ({ sets, supersetGroup });

describe('süperset kuralları', () => {
  it('renames groups to A, B, C in order of appearance', () => {
    const { items, errors } = normalizeSupersets([row(3, 'x'), row(3, 'x'), row(4, null), row(3, 'q'), row(3, 'q')]);
    expect(errors).toEqual([]);
    expect(items.map((i) => i.supersetGroup)).toEqual(['A', 'A', null, 'B', 'B']);
  });

  it('rejects a superset whose rows are not next to each other', () => {
    const { errors } = normalizeSupersets([row(3, 'A'), row(3, null), row(3, 'A')]);
    expect(errors).toContain('Süperset hareketleri art arda olmalı.');
  });

  it('rejects a superset with a single exercise', () => {
    const { errors } = normalizeSupersets([row(3, 'A'), row(3, null)]);
    expect(errors).toContain('Süperset en az 2 hareketten oluşmalı.');
  });

  it('rejects more than 4 exercises in one superset', () => {
    const { errors } = normalizeSupersets([row(3, 'A'), row(3, 'A'), row(3, 'A'), row(3, 'A'), row(3, 'A')]);
    expect(errors).toContain('Bir süpersette en fazla 4 hareket olabilir.');
  });

  it('requires the same number of sets in a superset', () => {
    const { errors } = normalizeSupersets([row(3, 'A'), row(4, 'A')]);
    expect(errors).toContain('Süpersetteki hareketlerin set sayısı aynı olmalı.');
  });

  it('treats blank group names as no superset', () => {
    const { items, errors } = normalizeSupersets([row(3, '  '), row(3, '')]);
    expect(errors).toEqual([]);
    expect(items.map((i) => i.supersetGroup)).toEqual([null, null]);
  });
});
