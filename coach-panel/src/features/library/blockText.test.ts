import { describe, expect, it } from 'vitest';
import { blockToText, parseBlockText } from './blockText';

describe('blok metni', () => {
  it('reads notebook-style lines with sets, notes and supersets', () => {
    expect(parseBlockText('Z biceps curl 3x12\n+ Triceps pushdown 3x12 (halat)\nCable crunch 4x12-15')).toEqual([
      { exerciseName: 'Z biceps curl', alternativeName: null, sets: 3, reps: '12', notes: null, supersetGroup: 'A', badges: [] },
      { exerciseName: 'Triceps pushdown', alternativeName: null, sets: 3, reps: '12', notes: 'halat', supersetGroup: 'A', badges: [] },
      { exerciseName: 'Cable crunch', alternativeName: null, sets: 4, reps: '12-15', notes: null, supersetGroup: null, badges: [] },
    ]);
  });

  it('round-trips', () => {
    const text = 'Z biceps curl 3x12\n+ Triceps pushdown 3x12 (halat)\nPlank 3x40 sn';
    expect(blockToText(parseBlockText(text))).toBe(text);
  });
});
