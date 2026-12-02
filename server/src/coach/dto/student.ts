/**
 * Öğrenciye giden her yanıt burada, alan alan (whitelist) oluşturulur.
 * Kural: veritabanı satırını asla `...row` ile yaymayın; gizli koç notları
 * (coach_notes) bu dosyaya hiçbir şekilde girmez.
 */
import type { Badge, LastPerformance, OverloadHint, StudentDay, StudentItem } from '../contract.js';
import type { programDays, programItems } from '../db/schema.js';

type DayRow = typeof programDays.$inferSelect;
type ItemRow = typeof programItems.$inferSelect;

export function toStudentItem(item: ItemRow, last: LastPerformance | null, hint: OverloadHint | null): StudentItem {
  return {
    id: item.id,
    position: item.position,
    exerciseName: item.exerciseName,
    alternativeName: item.alternativeName,
    sets: item.sets,
    reps: item.reps,
    notes: item.notes,
    supersetGroup: item.supersetGroup,
    badges: item.badges as Badge[],
    last,
    hint,
  };
}

export function toStudentDay(day: DayRow, items: StudentItem[]): StudentDay {
  return {
    id: day.id,
    position: day.position,
    title: day.title,
    focus: day.focus,
    dayType: day.dayType,
    notes: day.notes,
    badges: day.badges as Badge[],
    items,
  };
}
