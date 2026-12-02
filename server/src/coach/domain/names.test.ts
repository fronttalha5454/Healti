import { describe, expect, it } from 'vitest';
import { exerciseKey } from './names.js';

describe('exerciseKey', () => {
  it('treats Turkish casing and dotted I as the same exercise', () => {
    expect(exerciseKey('İncline Dumbell Press')).toBe(exerciseKey('incline dumbbell press'));
    expect(exerciseKey('INCLINE DUMBBELL PRESS')).toBe(exerciseKey('incline dumbbell press'));
  });

  it('maps common notebook spellings to one key', () => {
    expect(exerciseKey('Tripseps Push down')).toBe(exerciseKey('triceps pushdown'));
    expect(exerciseKey('Barbel Bench press')).toBe(exerciseKey('barbell bench press'));
    expect(exerciseKey('Barbell Bisep curl')).toBe(exerciseKey('barbell biceps curl'));
    expect(exerciseKey('LAT Pull down')).toBe(exerciseKey('lat pulldown'));
    expect(exerciseKey('Romanian dealift')).toBe(exerciseKey('romanian deadlift'));
  });

  it('ignores punctuation and extra spaces', () => {
    expect(exerciseKey('  Leg ext. ')).toBe(exerciseKey('leg ext'));
    expect(exerciseKey('Pec-deck')).toBe(exerciseKey('pec deck'));
  });

  it('keeps different exercises apart', () => {
    expect(exerciseKey('Leg press')).not.toBe(exerciseKey('Leg curl'));
  });
});
