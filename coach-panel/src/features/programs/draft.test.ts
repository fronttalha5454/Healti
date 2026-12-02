import { describe, expect, it } from 'vitest';
import type { ProgramDetail } from '@contract';
import { blankItem, fromDetail, linkWithPrevious, moveItem, toInput, unlinkSuperset } from './draft';

const item = (name: string, group: string | null = null) => ({ ...blankItem(), exerciseName: name, sets: 3, reps: '12', supersetGroup: group });

describe('süperset bağlama', () => {
  it('creates a new group for two plain rows', () => {
    const items = linkWithPrevious([item('Z curl'), item('Pushdown')], 1);
    expect(items.map((i) => i.supersetGroup)).toEqual(['A', 'A']);
  });

  it('joins the group of the row above', () => {
    const items = linkWithPrevious([item('Bench'), item('Curl', 'A'), item('Pushdown', 'A'), item('Dips')], 3);
    expect(items.map((i) => i.supersetGroup)).toEqual([null, 'A', 'A', 'A']);
  });

  it('uses the next free letter for a second superset', () => {
    const items = linkWithPrevious([item('a', 'A'), item('b', 'A'), item('c'), item('d')], 3);
    expect(items.map((i) => i.supersetGroup)).toEqual(['A', 'A', 'B', 'B']);
  });

  it('copies the sets of the row above so the superset stays valid', () => {
    const rows = [{ ...item('a'), sets: 4 }, { ...item('b'), sets: 3 }];
    expect(linkWithPrevious(rows, 1)[1].sets).toBe(4);
  });

  it('dissolves a group that would be left with one row', () => {
    const items = unlinkSuperset([item('a', 'A'), item('b', 'A')], 1);
    expect(items.map((i) => i.supersetGroup)).toEqual([null, null]);
  });

  it('keeps the rest of a larger group together', () => {
    const items = unlinkSuperset([item('a', 'A'), item('b', 'A'), item('c', 'A')], 2);
    expect(items.map((i) => i.supersetGroup)).toEqual(['A', 'A', null]);
  });
});

describe('taslak', () => {
  it('moves rows', () => {
    expect(moveItem([item('a'), item('b'), item('c')], 0, 2).map((i) => i.exerciseName)).toEqual(['b', 'c', 'a']);
  });

  it('round-trips a saved program and drops empty rows when saving', () => {
    const detail: ProgramDetail = {
      id: 'p', title: 'P', kind: 'split', status: 'draft', isTemplate: false, source: 'manual', studentId: 's', studentName: 'A',
      notes: null, templateId: null, activatedAt: null, updatedAt: '',
      days: [{ id: 'd1', position: 1, title: '1. Gün', focus: null, dayType: 'training', notes: null, badges: [], items: [
        { id: 'i1', position: 1, exerciseName: 'Bench', alternativeName: null, sets: 4, reps: '8', notes: null, supersetGroup: null, badges: ['heavy'] },
      ] }],
    };
    const draft = fromDetail(detail);
    draft.days[0].items.push(blankItem());
    const input = toInput(draft);
    expect(input.days[0].items).toEqual([
      { id: 'i1', exerciseName: 'Bench', alternativeName: null, sets: 4, reps: '8', notes: null, supersetGroup: null, badges: ['heavy'] },
    ]);
    expect(input.days[0]).toMatchObject({ id: 'd1', title: '1. Gün' });
    expect('key' in input.days[0]).toBe(false);
  });
});
