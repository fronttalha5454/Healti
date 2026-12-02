import type { ExerciseTrend, SessionView } from '@contract';
import { EmptyState, ErrorNote, Spinner } from '@/components/ui/Feedback';
import { formatDateShort, formatDateTr, formatKg } from '@/lib/format';
import { useProgress } from '@/lib/queries';

export default function ProgressTab({ studentId }: { studentId: string }) {
  const q = useProgress(studentId);
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorNote error={q.error} onRetry={() => q.refetch()} />;
  const p = q.data;
  if (!p.lastSessionOn) {
    return (
      <EmptyState title="Henüz antrenman kaydı yok">
        Öğrenci uygulamadan setlerini işaretledikçe ağırlık ve tekrar gelişimi burada görünür. Bağlı değilse "Uygulama" sekmesinden davet kodu oluştur.
      </EmptyState>
    );
  }
  const max = Math.max(1, ...p.weeks.map((w) => w.sessions));
  return (
    <div className="grid gap-8 xl:grid-cols-[1fr_380px]">
      <div className="space-y-8">
        <section aria-labelledby="weeks">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="weeks">Haftalık antrenman</h2>
            <span className="text-muted">Son 28 günde {p.sessionsLast28Days} antrenman</span>
          </div>
          <div className="sheet flex h-44 items-end gap-3 px-5 pt-5 pb-3">
            {p.weeks.map((w) => (
              <div key={w.weekStart} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="num text-[15px]">{w.sessions || ''}</span>
                <div className="w-full max-w-10 rounded-t bg-ink" style={{ height: `${(w.sessions / max) * 96}px`, minHeight: w.sessions ? 4 : 0 }} />
                <span className="text-[12px] text-muted">{formatDateShort(w.weekStart)}</span>
              </div>
            ))}
          </div>
        </section>
        <section aria-labelledby="lifts">
          <h2 id="lifts" className="mb-3">
            Hareketlerde ağırlık
          </h2>
          {p.exercises.length === 0 ? (
            <p className="text-muted">Ağırlık girilmiş set yok.</p>
          ) : (
            <div className="sheet overflow-x-auto">
              <table className="w-full min-w-[560px] text-left">
                <thead className="border-b border-line text-[13px] text-muted">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Hareket</th>
                    <th className="px-3 py-2.5 font-medium">İlk</th>
                    <th className="px-3 py-2.5 font-medium">Son</th>
                    <th className="px-3 py-2.5 font-medium">Değişim</th>
                    <th className="px-5 py-2.5 font-medium">Seyir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {p.exercises.map((e) => (
                    <TrendRow key={e.key} e={e} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      <section aria-labelledby="sessions">
        <h2 id="sessions" className="mb-3">
          Son antrenmanlar
        </h2>
        <ul className="space-y-3">
          {p.recentSessions.map((s) => (
            <SessionCard key={s.id} s={s} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function TrendRow({ e }: { e: ExerciseTrend }) {
  const change = e.firstWeightKg != null && e.lastWeightKg != null ? e.lastWeightKg - e.firstWeightKg : null;
  return (
    <tr>
      <td className="px-5 py-2.5 font-medium">{e.exerciseName}</td>
      <td className="num px-3 py-2.5 text-[17px]">{e.firstWeightKg != null ? `${formatKg(e.firstWeightKg)} kg` : '—'}</td>
      <td className="num px-3 py-2.5 text-[17px]">{e.lastWeightKg != null ? `${formatKg(e.lastWeightKg)} kg` : '—'}</td>
      <td className={`num px-3 py-2.5 text-[17px] ${change && change > 0 ? 'text-moss' : change && change < 0 ? 'text-margin' : 'text-muted'}`}>
        {change == null ? '—' : change > 0 ? `+${formatKg(change)} kg` : `${formatKg(change)} kg`}
      </td>
      <td className="px-5 py-2.5">
        <Sparkline values={e.points.map((p) => p.topWeightKg)} label={`${e.exerciseName} ağırlık seyri`} />
      </td>
    </tr>
  );
}

function Sparkline({ values, label }: { values: (number | null)[]; label: string }) {
  const pts = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] != null);
  if (pts.length < 2) return <span className="text-[13px] text-muted">Tek kayıt</span>;
  const ys = pts.map((p) => p[1]);
  const min = Math.min(...ys);
  const span = Math.max(1, Math.max(...ys) - min);
  const w = 120;
  const h = 28;
  const step = w / Math.max(1, values.length - 1);
  const d = pts.map(([i, v], k) => `${k ? 'L' : 'M'}${(i * step).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`).join(' ');
  return (
    <svg width={w} height={h} role="img" aria-label={label} className="overflow-visible">
      <path d={d} fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function SessionCard({ s }: { s: SessionView }) {
  const done = s.sets.filter((x) => x.completed);
  const byExercise = new Map<string, typeof done>();
  for (const set of done) byExercise.set(set.exerciseName, [...(byExercise.get(set.exerciseName) ?? []), set]);
  return (
    <li className="sheet px-4 py-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{s.dayTitle}</span>
        <span className="text-[13px] text-muted">{formatDateTr(s.performedOn)}</span>
      </div>
      {s.status === 'in_progress' ? <p className="text-[13px] text-amber">Devam ediyor</p> : null}
      <ul className="mt-2 space-y-0.5 text-[14px]">
        {[...byExercise.entries()].map(([name, sets]) => (
          <li key={name} className="flex justify-between gap-3">
            <span className="truncate text-muted">{name}</span>
            <span className="num shrink-0 text-[15px]">{sets.map((x) => `${x.weightKg != null ? formatKg(x.weightKg) : '–'}×${x.reps ?? '–'}`).join('  ')}</span>
          </li>
        ))}
      </ul>
      {s.studentNote ? <p className="mt-2 border-t border-line pt-2 text-[14px] italic">“{s.studentNote}”</p> : null}
    </li>
  );
}
