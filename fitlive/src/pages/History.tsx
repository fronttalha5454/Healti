import type { SessionView } from '@contract';
import { Card } from '@/components/ui';
import { useCoachQuery } from '@/lib/api';

const dateFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'UTC' });
const kg = (n: number) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(n);

export function History() {
  const q = useCoachQuery<SessionView[]>('/student/sessions');
  return (
    <div className="px-4 pt-4 safe-top pb-6 space-y-4 animate-fade-in">
      <h1 className="text-2xl font-bold text-text">Geçmiş</h1>
      {q.loading && !q.data ? (
        <div className="h-32 rounded-2xl loading-shimmer" />
      ) : q.error?.code === 'not_linked' ? (
        <Card>
          <p className="text-text-secondary text-sm">Antrenman geçmişini görmek için önce koçuna bağlan.</p>
        </Card>
      ) : q.error ? (
        <Card className="space-y-2">
          <p className="text-sm text-danger">{q.error.message}</p>
          <button className="text-sm text-primary-light" onClick={q.reload}>
            Tekrar dene
          </button>
        </Card>
      ) : q.data && q.data.length === 0 ? (
        <Card className="text-center py-8">
          <p className="font-semibold text-text">Henüz antrenman yok</p>
          <p className="text-sm text-text-secondary mt-1">İlk antrenmanını bitirdiğinde burada görünür.</p>
        </Card>
      ) : (
        q.data?.map((s) => {
          const done = s.sets.filter((x) => x.completed);
          const byName = new Map<string, typeof done>();
          for (const set of done) byName.set(set.exerciseName, [...(byName.get(set.exerciseName) ?? []), set]);
          return (
            <Card key={s.id} className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-bold text-text">{s.dayTitle}</h2>
                <span className={`text-xs ${s.status === 'completed' ? 'text-accent' : 'text-warning'}`}>{s.status === 'completed' ? 'Tamamlandı' : 'Yarım kaldı'}</span>
              </div>
              <p className="text-xs text-text-muted">{dateFmt.format(new Date(`${s.performedOn}T00:00:00Z`))}</p>
              <ul className="space-y-1 text-sm">
                {[...byName.entries()].map(([name, sets]) => (
                  <li key={name} className="flex justify-between gap-3">
                    <span className="text-text-secondary truncate">{name}</span>
                    <span className="text-text tabular-nums shrink-0">{sets.map((x) => `${x.weightKg != null ? kg(x.weightKg) : '–'}×${x.reps ?? '–'}`).join('  ')}</span>
                  </li>
                ))}
              </ul>
              {s.studentNote ? <p className="text-xs italic text-text-secondary border-t border-border-light pt-2">“{s.studentNote}”</p> : null}
            </Card>
          );
        })
      )}
    </div>
  );
}
