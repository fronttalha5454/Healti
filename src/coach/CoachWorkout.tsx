import { ArrowLeft, Check, History, Plus, TrendingUp } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { LogSetRequest, SessionView, StudentDayResponse, StudentItem } from '@contract';
import { Button } from '../presentation/components/ui/Button';
import { Card } from '../presentation/components/ui/Card';
import { coachApi, CoachApiError, useCoachQuery } from './api';
import { BadgeChips } from './components';
import { formatLast, groupSupersets, hintText, initialSetValues, parseNumber, plannedSetCount, target } from './logic';

const dateFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

interface SetState {
  weight: string;
  reps: string;
  completed: boolean;
  saving: boolean;
  error: string | null;
}

export function CoachWorkout() {
  const { dayId = '' } = useParams();
  const navigate = useNavigate();
  const q = useCoachQuery<StudentDayResponse>(`/student/days/${dayId}`);

  return (
    <div className="min-h-[100dvh] bg-bg pb-40">
      <div className="sticky top-0 z-header glass safe-top px-4 py-3 flex items-center gap-2 border-b border-border-light">
        <button onClick={() => navigate('/coach')} aria-label="Koçum'a dön" className="p-1.5 -ml-1.5 rounded-xl touch-target flex items-center justify-center">
          <ArrowLeft size={20} className="text-text-secondary" />
        </button>
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-text truncate">{q.data?.day.title ?? 'Antrenman'}</h1>
          {q.data?.day.focus ? <p className="text-xs text-text-secondary truncate">{q.data.day.focus}</p> : null}
        </div>
      </div>
      {q.loading && !q.data ? (
        <div className="p-4 space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 rounded-2xl loading-shimmer" />
          ))}
        </div>
      ) : q.error ? (
        <div className="p-4">
          <Card className="space-y-3">
            <p className="text-sm text-danger">{q.error.message}</p>
            <Button variant="secondary" size="sm" onClick={q.reload}>
              Tekrar dene
            </Button>
          </Card>
        </div>
      ) : q.data ? (
        <Workout key={q.data.day.id} data={q.data} onDone={() => navigate('/coach', { replace: true })} />
      ) : null}
    </div>
  );
}

function Workout({ data, onDone }: { data: StudentDayResponse; onDone: () => void }) {
  const { day } = data;
  const [session, setSession] = useState<SessionView | null>(data.session);
  const sessionPromise = useRef<Promise<SessionView> | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [note, setNote] = useState('');
  const [finishError, setFinishError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** The session is created lazily on the first logged set (idempotent on the server). */
  const ensureSession = useCallback(async (): Promise<SessionView> => {
    if (session) return session;
    sessionPromise.current ??= coachApi<SessionView>('/student/sessions', { method: 'POST', body: { dayId: day.id } }).catch((err) => {
      sessionPromise.current = null;
      throw err;
    });
    const s = await sessionPromise.current;
    setSession(s);
    return s;
  }, [session, day.id]);

  const doneSets = session?.sets.filter((s) => s.completed).length ?? 0;
  const groups = groupSupersets(day.items);

  async function finish() {
    setBusy(true);
    setFinishError(null);
    try {
      const s = await ensureSession();
      await coachApi<SessionView>(`/student/sessions/${s.id}/complete`, { method: 'POST', body: { studentNote: note.trim() || null } });
      onDone();
    } catch (err) {
      setFinishError(err instanceof CoachApiError ? err.message : 'Kaydedilemedi, tekrar dene.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="px-4 pt-4 space-y-4">
      {day.notes || day.badges.length ? (
        <Card className="space-y-2 border-warning/30">
          <BadgeChips badges={day.badges} />
          {day.notes ? <p className="text-sm text-text">{day.notes}</p> : null}
        </Card>
      ) : null}

      {day.dayType === 'rest' && day.items.length === 0 ? (
        <Card className="text-center py-8">
          <p className="font-semibold text-text">Bugün dinlenme günü</p>
          <p className="text-sm text-text-secondary mt-1">Koçunun notuna göz at, yarın sıradaki antrenmanın seni bekliyor.</p>
        </Card>
      ) : null}

      {groups.map((g) =>
        g.group ? (
          <section key={g.items[0].id} aria-label="Süperset" className="rounded-2xl border-2 border-primary/50 p-2 space-y-2">
            <p className="px-2 pt-1 text-xs font-semibold text-primary-light">Süperset: hareketleri art arda yap, sonra dinlen</p>
            {g.items.map((it) => (
              <ItemCard key={it.id} item={it} session={session} ensureSession={ensureSession} onSession={setSession} />
            ))}
          </section>
        ) : (
          <ItemCard key={g.items[0].id} item={g.items[0]} session={session} ensureSession={ensureSession} onSession={setSession} />
        ),
      )}

      {day.items.length ? (
        <div className="fixed bottom-0 left-0 right-0 z-nav glass border-t border-border-light safe-bottom">
          <div className="max-w-lg mx-auto px-4 pt-3 pb-3 space-y-2">
            {finishing ? (
              <>
                <label htmlFor="session-note" className="text-sm font-medium text-text">
                  Koçuna not (isteğe bağlı)
                </label>
                <textarea
                  id="session-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  placeholder="Örn. Sol omzum biraz ağrıdı"
                  className="w-full bg-surface border border-border rounded-xl p-3 text-text placeholder:text-text-muted focus:outline-none focus:border-primary"
                />
                {finishError ? <p className="text-sm text-danger">{finishError}</p> : null}
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => setFinishing(false)}>
                    Vazgeç
                  </Button>
                  <Button fullWidth loading={busy} onClick={finish}>
                    Antrenmanı bitir
                  </Button>
                </div>
              </>
            ) : session?.status === 'completed' ? (
              <p className="text-center text-sm text-accent py-2">Bu antrenmanı bitirdin. Setleri düzeltmek istersen değiştirebilirsin.</p>
            ) : (
              <Button fullWidth onClick={() => setFinishing(true)} disabled={doneSets === 0}>
                {doneSets === 0 ? 'Set tamamladıkça burada bitireceksin' : `Antrenmanı bitir (${doneSets} set)`}
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

interface ItemCardProps {
  item: StudentItem;
  session: SessionView | null;
  ensureSession: () => Promise<SessionView>;
  onSession: (s: SessionView) => void;
}

function ItemCard({ item, session, ensureSession, onSession }: ItemCardProps) {
  const logged = session?.sets.filter((s) => s.itemId === item.id) ?? [];
  const [useAlt, setUseAlt] = useState(() => !!item.alternativeName && logged.some((s) => s.exerciseName === item.alternativeName));
  const [extra, setExtra] = useState(0);
  const count = plannedSetCount(item, logged.map((s) => s.setNumber)) + extra;
  const [sets, setSets] = useState<Record<number, SetState>>(() => {
    const init: Record<number, SetState> = {};
    for (let n = 1; n <= plannedSetCount(item, logged.map((s) => s.setNumber)); n++) init[n] = fromServerOrLast(item, logged, n);
    return init;
  });
  const hint = hintText(item.hint);

  const stateOf = (n: number): SetState => sets[n] ?? fromServerOrLast(item, logged, n);
  const patchSet = (n: number, p: Partial<SetState>) => setSets((prev) => ({ ...prev, [n]: { ...(prev[n] ?? fromServerOrLast(item, logged, n)), ...p } }));

  // Saves for one set run one after another, so a blur-save followed by an
  // "undo" tap can never land on the server in the opposite order.
  const queue = useRef<Record<number, Promise<void>>>({});
  function save(n: number, completed: boolean) {
    const values = stateOf(n);
    queue.current[n] = (queue.current[n] ?? Promise.resolve()).then(() => doSave(n, completed, values));
  }

  async function doSave(n: number, completed: boolean, s: SetState) {
    const weight = parseNumber(s.weight);
    const reps = parseNumber(s.reps);
    if (Number.isNaN(weight) || Number.isNaN(reps)) return patchSet(n, { error: 'Sayı gir (örn. 62,5).' });
    patchSet(n, { saving: true, error: null, completed });
    try {
      const sess = await ensureSession();
      const body: LogSetRequest = { itemId: item.id, setNumber: n, weightKg: weight, reps: reps === null ? null : Math.round(reps), completed, useAlternative: useAlt };
      onSession(await coachApi<SessionView>(`/student/sessions/${sess.id}/sets`, { method: 'PUT', body }));
      patchSet(n, { saving: false });
    } catch (err) {
      patchSet(n, { saving: false, completed: !completed, error: err instanceof CoachApiError ? err.message : 'Kaydedilemedi.' });
    }
  }

  return (
    <Card variant="elevated" className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-bold text-text text-base leading-snug">{useAlt && item.alternativeName ? item.alternativeName : item.exerciseName}</h2>
          {item.notes ? <p className="text-sm text-text-secondary">{item.notes}</p> : null}
        </div>
        <span className="shrink-0 text-xl font-extrabold text-primary-light tabular-nums">{target(item)}</span>
      </div>

      {item.alternativeName ? (
        <div role="radiogroup" aria-label="Hangisini yapıyorsun?" className="flex gap-1 rounded-xl bg-surface p-1 text-sm">
          {[
            [false, item.exerciseName],
            [true, item.alternativeName],
          ].map(([alt, name]) => (
            <button
              key={String(alt)}
              role="radio"
              aria-checked={useAlt === alt}
              onClick={() => setUseAlt(alt as boolean)}
              className={`flex-1 rounded-lg px-2 py-2 truncate ${useAlt === alt ? 'bg-primary text-white font-semibold' : 'text-text-secondary'}`}
            >
              {name as string}
            </button>
          ))}
        </div>
      ) : null}

      <BadgeChips badges={item.badges} />

      {item.last ? (
        <div className="rounded-xl bg-surface px-3 py-2 space-y-1">
          <p className="flex items-center gap-1.5 text-xs text-text-muted">
            <History size={13} /> Geçen sefer · {dateFmt.format(new Date(`${item.last.performedOn}T00:00:00Z`))}
            {item.last.exerciseName !== item.exerciseName ? ` · ${item.last.exerciseName}` : ''}
          </p>
          <p className="text-sm font-semibold text-text tabular-nums">{formatLast(item.last)}</p>
          {hint ? (
            <p className={`flex items-center gap-1.5 text-xs ${item.hint === 'increase' ? 'text-accent' : 'text-text-secondary'}`}>
              {item.hint === 'increase' ? <TrendingUp size={13} /> : null}
              {hint}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-2">
        {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
          const s = stateOf(n);
          return (
            <div key={n}>
              <div className={`flex items-center gap-2 rounded-xl px-2 py-1.5 ${s.completed ? 'bg-accent/10' : 'bg-surface'}`}>
                <span className="w-7 text-center text-sm font-bold text-text-muted">{n}</span>
                <label className="flex-1 flex items-center gap-1 bg-bg rounded-lg px-2">
                  <span className="sr-only">{n}. set ağırlık</span>
                  <input
                    inputMode="decimal"
                    value={s.weight}
                    onChange={(e) => patchSet(n, { weight: e.target.value })}
                    onBlur={() => s.completed && save(n, true)}
                    placeholder="—"
                    className="w-full bg-transparent py-2 text-center text-lg font-bold text-text tabular-nums placeholder:text-text-muted placeholder:font-normal placeholder:text-base focus:outline-none"
                  />
                  <span className="text-xs text-text-muted">kg</span>
                </label>
                <span className="text-text-muted">×</span>
                <label className="flex-1 flex items-center gap-1 bg-bg rounded-lg px-2">
                  <span className="sr-only">{n}. set tekrar</span>
                  <input
                    inputMode="numeric"
                    value={s.reps}
                    onChange={(e) => patchSet(n, { reps: e.target.value })}
                    onBlur={() => s.completed && save(n, true)}
                    placeholder={item.reps ?? '—'}
                    className="w-full bg-transparent py-2 text-center text-lg font-bold text-text tabular-nums placeholder:text-text-muted placeholder:font-normal placeholder:text-base focus:outline-none"
                  />
                  <span className="text-xs text-text-muted">tekrar</span>
                </label>
                <button
                  onClick={() => save(n, !s.completed)}
                  disabled={s.saving}
                  aria-pressed={s.completed}
                  aria-label={s.completed ? `${n}. seti geri al` : `${n}. seti tamamla`}
                  className={`touch-target w-12 h-12 rounded-xl flex items-center justify-center transition-colors ${s.completed ? 'bg-accent text-white' : 'bg-bg text-text-muted border border-border'} ${s.saving ? 'opacity-60' : ''}`}
                >
                  {s.saving ? <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" /> : <Check size={22} strokeWidth={3} />}
                </button>
              </div>
              {s.error ? (
                <p role="alert" className="text-xs text-danger px-2 pt-1">
                  {s.error}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      {count < 20 ? (
        <button onClick={() => setExtra((e) => e + 1)} className="flex items-center gap-1 text-sm text-primary-light font-medium">
          <Plus size={16} /> Set ekle
        </button>
      ) : null}
    </Card>
  );
}

function fromServerOrLast(item: StudentItem, logged: SessionView['sets'], n: number): SetState {
  const server = logged.find((s) => s.setNumber === n);
  if (server) {
    return { weight: server.weightKg != null ? String(server.weightKg) : '', reps: server.reps != null ? String(server.reps) : '', completed: server.completed, saving: false, error: null };
  }
  return { ...initialSetValues(item, n), completed: false, saving: false, error: null };
}
