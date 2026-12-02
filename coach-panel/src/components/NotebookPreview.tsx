import type { Badge, DayType } from '@contract';
import { formatSetsReps } from '@/lib/format';
import { BADGE_LABELS } from '@/lib/labels';

interface PreviewItem {
  exerciseName: string;
  alternativeName?: string | null;
  sets?: number | null;
  reps?: string | null;
  notes?: string | null;
  supersetGroup?: string | null;
  badges?: Badge[];
}
interface PreviewDay {
  title: string;
  focus?: string | null;
  dayType: DayType;
  notes?: string | null;
  badges?: Badge[];
  items: PreviewItem[];
}

/** Read-only notebook page: the program the way the coach used to write it. */
export function NotebookPreview({ days, emptyText = 'Bu programda gün yok.' }: { days: PreviewDay[]; emptyText?: string }) {
  if (days.length === 0) return <p className="text-muted">{emptyText}</p>;
  return (
    <div className="sheet ruled overflow-hidden" style={{ ['--ruled-offset' as string]: '0px' }}>
      {days.map((day, di) => (
        <section key={di} aria-label={day.title} className="pl-[76px] pr-5">
          <h3 className="flex h-12 items-end gap-3 pb-2 text-[22px] text-ink">
            {day.title}
            {day.focus ? <span className="font-sans text-[16px] font-medium text-graphite">{day.focus}</span> : null}
            {day.dayType === 'rest' ? <span className="font-sans text-[15px] font-medium text-moss">Dinlenme</span> : null}
          </h3>
          {day.items.map((it, ii) => {
            const prev = day.items[ii - 1];
            const next = day.items[ii + 1];
            const inGroup = !!it.supersetGroup;
            const first = inGroup && prev?.supersetGroup !== it.supersetGroup;
            const last = inGroup && next?.supersetGroup !== it.supersetGroup;
            return (
              <div key={ii} className="relative flex h-12 items-center gap-4">
                {inGroup ? (
                  <span
                    aria-hidden
                    className={`absolute -left-[30px] w-2 border-l-2 border-ink ${first ? 'top-3 rounded-tl border-t-2' : 'top-0'} ${last ? 'bottom-3 rounded-bl border-b-2' : 'bottom-0'}`}
                  />
                ) : null}
                {first ? <span className="absolute -left-[52px] font-display text-[15px] font-bold text-ink">SS</span> : null}
                <span className="min-w-0 flex-1 truncate text-[16px]">
                  {it.exerciseName}
                  {it.alternativeName ? <span className="text-muted"> veya {it.alternativeName}</span> : null}
                  {it.notes ? <span className="text-muted"> ({it.notes})</span> : null}
                </span>
                {it.badges?.length ? (
                  <span className="hidden gap-1 md:flex">
                    {it.badges.map((b) => (
                      <span key={b} className="rounded-full bg-margin-soft px-2 py-0.5 text-[12px] font-medium text-margin">
                        {BADGE_LABELS[b]}
                      </span>
                    ))}
                  </span>
                ) : null}
                <span className="num w-24 shrink-0 text-right text-[22px] font-semibold text-ink">{formatSetsReps(it.sets ?? null, it.reps ?? null)}</span>
              </div>
            );
          })}
          {day.notes || day.badges?.length ? (
            <div className="flex min-h-12 items-center gap-2 text-[15px] text-margin">
              {day.badges?.map((b) => (
                <span key={b} className="font-semibold">
                  {BADGE_LABELS[b]}
                </span>
              ))}
              {day.notes ? <span className="text-graphite">{day.notes}</span> : null}
            </div>
          ) : null}
        </section>
      ))}
      <div className="h-6" />
    </div>
  );
}
