import { BedDouble, CalendarCheck, ChevronRight, ClipboardList, Dumbbell, TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MeResponse, StudentHome } from '@contract';
import { Button } from '../presentation/components/ui/Button';
import { Card } from '../presentation/components/ui/Card';
import { coachApi, CoachApiError, useCoachQuery } from './api';
import { BadgeChips } from './components';
import { packageNotice } from './logic';

const dateFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const formatDate = (iso: string) => dateFmt.format(new Date(`${iso}T00:00:00Z`));

export function CoachHome() {
  const home = useCoachQuery<StudentHome>('/student/home');

  return (
    <div className="px-4 pt-4 safe-top pb-6 space-y-4 animate-fade-in">
      <header>
        <h1 className="text-2xl font-bold text-text">Koçum</h1>
        {home.data ? <p className="text-sm text-text-secondary">{home.data.coachName} ile çalışıyorsun</p> : null}
      </header>
      {home.loading && !home.data ? (
        <div className="space-y-3">
          <div className="h-36 rounded-2xl loading-shimmer" />
          <div className="h-20 rounded-2xl loading-shimmer" />
        </div>
      ) : home.error?.code === 'not_linked' ? (
        <LinkCard onLinked={home.reload} />
      ) : home.error ? (
        <ErrorCard message={home.error.message} onRetry={home.reload} />
      ) : home.data ? (
        <HomeContent home={home.data} />
      ) : null}
    </div>
  );
}

function ErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card className="space-y-3">
      <p className="text-sm text-danger">{message}</p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        Tekrar dene
      </Button>
    </Card>
  );
}

function LinkCard({ onLinked }: { onLinked: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const clean = code.replace(/[^0-9A-Za-zıİ]/g, '').toLocaleUpperCase('tr-TR').slice(0, 8);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await coachApi<MeResponse>('/student/link', { method: 'POST', body: { code: clean } });
      onLinked();
    } catch (err) {
      setError(err instanceof CoachApiError ? err.message : 'Bağlanılamadı.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card variant="elevated" padding="lg" className="space-y-4">
      <div className="w-12 h-12 rounded-2xl bg-primary/15 flex items-center justify-center">
        <ClipboardList className="text-primary" />
      </div>
      <div>
        <h2 className="text-lg font-bold text-text">Koçunla bağlan</h2>
        <p className="text-sm text-text-secondary mt-1">
          Koçunun verdiği 8 haneli kodu yaz. Bağlandıktan sonra koçunun yazdığı programı, geçen seferki ağırlıklarını ve koçunun uyarılarını burada görürsün.
        </p>
      </div>
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor="coach-code" className="sr-only">
          Koç kodu
        </label>
        <input
          id="coach-code"
          value={clean.length > 4 ? `${clean.slice(0, 4)} ${clean.slice(4)}` : clean}
          onChange={(e) => setCode(e.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
          inputMode="text"
          placeholder="ABCD 2345"
          className="w-full text-center text-2xl font-bold tracking-[0.3em] bg-surface border border-border rounded-xl py-3 text-text placeholder:text-text-muted focus:outline-none focus:border-primary"
        />
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <Button type="submit" fullWidth loading={busy} disabled={clean.length !== 8}>
          Bağlan
        </Button>
      </form>
    </Card>
  );
}

function HomeContent({ home }: { home: StudentHome }) {
  const navigate = useNavigate();
  const notice = packageNotice(home.package);
  const days = home.program?.days ?? [];
  const dayById = (id: string | null) => days.find((d) => d.id === id) ?? null;
  const today = dayById(home.next.dayId);
  const upcoming = dayById(home.next.upcomingDayId);

  return (
    <>
      {notice ? (
        <div role="status" className={`flex gap-3 rounded-2xl p-3.5 text-sm ${home.package?.status === 'expired' ? 'bg-danger/10 text-danger' : 'bg-warning/10 text-warning'}`}>
          <TriangleAlert size={18} className="shrink-0 mt-0.5" />
          <p>{notice}</p>
        </div>
      ) : null}

      {!home.program ? (
        <Card className="text-center py-8 space-y-2">
          <ClipboardList className="mx-auto text-text-muted" />
          <p className="font-semibold text-text">Koçun henüz programını eklemedi</p>
          <p className="text-sm text-text-secondary">Program hazır olunca burada görünecek.</p>
        </Card>
      ) : (
        <Card variant="gradient" padding="lg" className="space-y-3">
          {home.next.state === 'rest' && today ? (
            <>
              <div className="flex items-center gap-2 text-accent text-sm font-semibold">
                <BedDouble size={18} /> Bugün dinlenme günü
              </div>
              <h2 className="text-xl font-bold text-text">{today.title}</h2>
              <RestDayDetails dayId={today.id} />
              {upcoming ? (
                <button onClick={() => navigate(`/coach/gun/${upcoming.id}`)} className="text-sm text-primary-light font-medium">
                  Yine de antrenman yap: {upcoming.title} {upcoming.focus ? `· ${upcoming.focus}` : ''}
                </button>
              ) : null}
            </>
          ) : home.next.state === 'done' ? (
            <>
              <div className="flex items-center gap-2 text-accent text-sm font-semibold">
                <CalendarCheck size={18} /> Bugünkü antrenmanı tamamladın
              </div>
              {upcoming ? (
                <p className="text-text-secondary text-sm">
                  Sıradaki: <span className="text-text font-semibold">{upcoming.title}</span> {upcoming.focus ? `· ${upcoming.focus}` : ''}
                </p>
              ) : null}
              {today ? (
                <Button variant="secondary" size="sm" onClick={() => navigate(`/coach/gun/${today.id}`)}>
                  Bugünkü kaydı aç
                </Button>
              ) : null}
            </>
          ) : today ? (
            <>
              <div className="flex items-center gap-2 text-primary-light text-sm font-semibold">
                <Dumbbell size={18} /> {home.inProgressSessionId ? 'Yarım kalan antrenman' : 'Bugünün antrenmanı'}
              </div>
              <div>
                <h2 className="text-2xl font-bold text-text">{today.title}</h2>
                <p className="text-text-secondary">
                  {today.focus ? `${today.focus} · ` : ''}
                  {today.itemCount} hareket
                </p>
              </div>
              <Button fullWidth onClick={() => navigate(`/coach/gun/${today.id}`)}>
                {home.inProgressSessionId ? 'Antrenmana devam et' : 'Antrenmana başla'}
              </Button>
            </>
          ) : (
            <p className="text-text-secondary">Programında gün yok.</p>
          )}
        </Card>
      )}

      {home.program?.notes ? (
        <Card className="space-y-1">
          <p className="text-xs font-semibold text-text-muted">Koçunun notu</p>
          <p className="text-sm text-text whitespace-pre-wrap">{home.program.notes}</p>
        </Card>
      ) : null}

      {days.length ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-text-secondary">{home.program?.title}</h2>
          <Card padding="none" className="divide-y divide-border-light overflow-hidden">
            {days.map((d) => (
              <button key={d.id} onClick={() => navigate(`/coach/gun/${d.id}`)} className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-surface-light">
                <span className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm font-bold ${d.id === home.next.dayId ? 'bg-primary text-white' : 'bg-surface text-text-secondary'}`}>
                  {d.position}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold text-text truncate">{d.title}</span>
                  <span className="block text-xs text-text-muted truncate">{d.dayType === 'rest' ? 'Dinlenme' : `${d.focus ? `${d.focus} · ` : ''}${d.itemCount} hareket`}</span>
                </span>
                <ChevronRight size={18} className="text-text-muted" />
              </button>
            ))}
          </Card>
        </section>
      ) : null}

      {home.package ? (
        <p className="text-xs text-text-muted text-center">
          {home.package.status === 'upcoming'
            ? `Paketin ${formatDate(home.package.endDate)} tarihine kadar`
            : home.package.remainingDays > 0
              ? `Paketinde ${home.package.remainingDays} gün kaldı (${formatDate(home.package.endDate)})`
              : `Paketin ${formatDate(home.package.endDate)} tarihinde bitti`}
        </p>
      ) : null}

      {home.recentSessions.length ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-text-secondary">Son antrenmanların</h2>
          <Card padding="none" className="divide-y divide-border-light">
            {home.recentSessions.slice(0, 5).map((s) => (
              <div key={s.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span className="text-text truncate">{s.dayTitle}</span>
                <span className={s.status === 'completed' ? 'text-accent' : 'text-warning'}>
                  {formatDate(s.performedOn)}
                  {s.status === 'in_progress' ? ' · yarım' : ''}
                </span>
              </div>
            ))}
          </Card>
        </section>
      ) : null}
    </>
  );
}

/** Rest-day note and cues come from the day itself. */
function RestDayDetails({ dayId }: { dayId: string }) {
  const q = useCoachQuery<{ day: { notes: string | null; badges: import('@contract').Badge[] } }>(`/student/days/${dayId}`);
  if (!q.data) return null;
  return (
    <div className="space-y-2">
      {q.data.day.notes ? <p className="text-text">{q.data.day.notes}</p> : null}
      <BadgeChips badges={q.data.day.badges} />
    </div>
  );
}
