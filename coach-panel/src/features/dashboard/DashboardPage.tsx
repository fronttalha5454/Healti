import { Link } from 'react-router-dom';
import type { CoachDashboard } from '@contract';
import { PageHeader } from '@/components/Shell';
import { EmptyState, ErrorNote, Spinner } from '@/components/ui/Feedback';
import { StatusPill } from '@/components/ui/StatusPill';
import { formatDateTr, relativeDay } from '@/lib/format';
import { ALERT_ACTION, ALERT_TONE } from '@/lib/labels';
import { useDashboard } from '@/lib/queries';

const weekday = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', timeZone: 'UTC' });

export default function DashboardPage() {
  const q = useDashboard();
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorNote error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;

  return (
    <>
      <PageHeader
        title="Bugün"
        meta={`${formatDateTr(d.today)}, ${weekday.format(new Date(`${d.today}T00:00:00Z`))}`}
        actions={
          <Link to="/ogrenciler?yeni=1" className="inline-flex h-10 items-center rounded-[var(--radius-control)] bg-ink px-4 font-medium text-white hover:bg-[#1b2b74]">
            Yeni öğrenci
          </Link>
        }
      />
      <Counts counts={d.counts} />
      <section aria-labelledby="todo" className="mt-9">
        <h2 id="todo" className="mb-3">
          Yapılacaklar
        </h2>
        {d.alerts.length === 0 ? (
          <EmptyState title="Bekleyen iş yok">Paketi biten, ödemesi eksik ya da programı olmayan öğrencin yok.</EmptyState>
        ) : (
          <ul className="sheet divide-y divide-line">
            {d.alerts.map((a) => (
              <li key={`${a.kind}-${a.studentId}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                <StatusPill tone={ALERT_TONE[a.kind]} className="w-[118px] justify-center">
                  {alertTitle(a.kind)}
                </StatusPill>
                <Link to={`/ogrenciler/${a.studentId}`} className="min-w-[160px] font-semibold hover:text-ink">
                  {a.studentName}
                </Link>
                <span className="flex-1 text-muted">{a.message}</span>
                <Link
                  to={`/ogrenciler/${a.studentId}?sekme=${ALERT_ACTION[a.kind].tab}`}
                  className="rounded-[var(--radius-control)] border border-line px-3 py-1.5 text-[14px] font-medium hover:border-ink/40 hover:text-ink"
                >
                  {ALERT_ACTION[a.kind].label}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="recent" className="mt-10">
        <h2 id="recent" className="mb-3">
          Son antrenmanlar
        </h2>
        {d.recentSessions.length === 0 ? (
          <EmptyState title="Henüz antrenman kaydı yok">
            Öğrencilerin uygulamadan antrenmanlarını işaretledikçe burada görünür. Bir öğrencinin sayfasındaki "Uygulama" sekmesinden davet kodu oluştur.
          </EmptyState>
        ) : (
          <ul className="sheet divide-y divide-line">
            {d.recentSessions.map((s) => (
              <li key={s.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 px-5 py-3 sm:grid-cols-[200px_1fr_120px_110px]">
                <Link to={`/ogrenciler/${s.studentId}?sekme=gelisim`} className="font-semibold hover:text-ink">
                  {s.studentName}
                </Link>
                <span className="text-muted max-sm:order-3 max-sm:col-span-2">{s.dayTitle}</span>
                <span className="num text-[17px] text-graphite">{s.completedSets} set</span>
                <span className="text-right text-[14px] text-muted">
                  {relativeDay(s.performedOn, d.today)}
                  {s.status === 'in_progress' ? ' · devam ediyor' : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function alertTitle(kind: CoachDashboard['alerts'][number]['kind']): string {
  return { expired: 'Süresi doldu', expiring: 'Bitiyor', unpaid: 'Ödeme', no_package: 'Paket yok', no_program: 'Program yok', inactive: 'Gelmiyor' }[kind];
}

function Counts({ counts }: { counts: CoachDashboard['counts'] }) {
  const items = [
    { n: counts.activeStudents, label: 'aktif öğrenci' },
    { n: counts.expiring, label: 'paketi bitiyor', tone: counts.expiring ? 'text-amber' : '' },
    { n: counts.expired, label: 'süresi doldu', tone: counts.expired ? 'text-margin' : '' },
    { n: counts.unpaid, label: 'ödeme bekliyor', tone: counts.unpaid ? 'text-margin' : '' },
    { n: counts.workoutsThisWeek, label: 'antrenman, son 7 gün' },
  ];
  return (
    <dl className="sheet flex flex-wrap divide-x divide-line">
      {items.map((i) => (
        <div key={i.label} className="flex min-w-[150px] flex-1 items-baseline gap-2 px-5 py-4">
          <dt className="sr-only">{i.label}</dt>
          <dd className={`num text-[34px] leading-none font-bold ${i.tone ?? ''}`}>{i.n}</dd>
          <span className="text-[14px] text-muted">{i.label}</span>
        </div>
      ))}
    </dl>
  );
}
