import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Link2, Link2Off, Plus, Replace, Trash2, TriangleAlert } from 'lucide-react';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Badge, Block, BlockInput, ProgramDetail } from '@contract';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorNote, Spinner } from '@/components/ui/Feedback';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { StatusPill } from '@/components/ui/StatusPill';
import { useToast } from '@/components/ui/Toast';
import { ApiError, del, post, put } from '@/lib/api';
import { BADGE_LABELS, BADGES } from '@/lib/labels';
import { keys, useBlocks, useExerciseNames, useProgram } from '@/lib/queries';
import {
  blankDay,
  blankItem,
  fromBlockItems,
  fromDetail,
  linkWithPrevious,
  moveItem,
  toBlockItems,
  toInput,
  unlinkSuperset,
  type Draft,
  type DraftDay,
  type DraftItem,
} from './draft';

const STATUS_LABEL = { draft: 'Taslak', active: 'Aktif', archived: 'Arşiv' } as const;

export default function ProgramEditorPage() {
  const { id = '' } = useParams();
  const q = useProgram(id);
  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorNote error={q.error} onRetry={() => q.refetch()} />;
  // Remount the editor when another program is opened.
  return <Editor key={q.data.id} program={q.data} />;
}

function Editor({ program }: { program: ProgramDetail }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(() => fromDetail(program));
  const [saved, setSaved] = useState(program);
  const [dirty, setDirty] = useState(false);
  const [dayIndex, setDayIndex] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [blockDialog, setBlockDialog] = useState<'insert' | 'save' | null>(null);

  const update = useCallback((fn: (d: Draft) => Draft) => {
    setDraft(fn);
    setDirty(true);
  }, []);

  const day = draft.days[Math.min(dayIndex, draft.days.length - 1)];
  const updateDay = useCallback(
    (fn: (d: DraftDay) => DraftDay) => update((d) => ({ ...d, days: d.days.map((x, i) => (i === dayIndex ? fn(x) : x)) })),
    [update, dayIndex],
  );

  const onSaved = (p: ProgramDetail) => {
    setSaved(p);
    setDraft(fromDetail(p));
    setDirty(false);
    setErrors([]);
    queryClient.setQueryData(keys.program(p.id), p);
    queryClient.invalidateQueries({ queryKey: keys.allPrograms });
    queryClient.invalidateQueries({ queryKey: keys.exerciseNames });
    if (p.studentId) queryClient.invalidateQueries({ queryKey: keys.student(p.studentId) });
  };
  const showError = (e: Error) => {
    setErrors(e instanceof ApiError && e.details.length ? e.details : [e.message]);
  };

  const save = useMutation({
    mutationFn: () => put<ProgramDetail>(`/coach/programs/${program.id}`, toInput(draft)),
    onSuccess: (p) => {
      onSaved(p);
      toast('Program kaydedildi.');
    },
    onError: showError,
  });
  const activate = useMutation({
    mutationFn: async () => {
      if (dirty) onSaved(await put<ProgramDetail>(`/coach/programs/${program.id}`, toInput(draft)));
      return post<ProgramDetail>(`/coach/programs/${program.id}/activate`);
    },
    onSuccess: (p) => {
      onSaved(p);
      queryClient.invalidateQueries({ queryKey: keys.dashboard });
      toast('Program aktif. Öğrenci artık bu programı görüyor.');
    },
    onError: showError,
  });
  const asTemplate = useMutation({
    mutationFn: () => post<ProgramDetail>(`/coach/programs/${program.id}/copy`, { asTemplate: true, title: draft.title }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.allPrograms });
      toast('Şablon kütüphanesine eklendi.');
    },
    onError: (e) => toast(e.message, 'error'),
  });
  const remove = useMutation({
    mutationFn: () => del(`/coach/programs/${program.id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.allPrograms });
      toast('Program silindi.');
      navigate(saved.studentId ? `/ogrenciler/${saved.studentId}?sekme=program` : '/kutuphane');
    },
    onError: (e) => toast(e.message, 'error'),
  });

  // Ctrl/Cmd+S saves; closing the tab with unsaved work asks first.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!saveRef.current.isPending) saveRef.current.mutate();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [dirty]);

  const back = saved.studentId ? { to: `/ogrenciler/${saved.studentId}?sekme=program`, label: saved.studentName ?? 'Öğrenci' } : { to: '/kutuphane', label: 'Şablonlar' };

  return (
    <div>
      <nav aria-label="Konum" className="mb-2 text-[14px] text-muted">
        <Link to={back.to} className="hover:text-ink">
          {back.label}
        </Link>
      </nav>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <label htmlFor="program-title" className="sr-only">
            Program adı
          </label>
          <input
            id="program-title"
            value={draft.title}
            onChange={(e) => update((d) => ({ ...d, title: e.target.value }))}
            className="w-full rounded bg-transparent font-display text-[34px] font-bold text-graphite outline-none focus:bg-paper"
          />
          <div className="mt-1 flex flex-wrap items-center gap-3 text-[14px] text-muted">
            <StatusPill tone={saved.status === 'active' ? 'ok' : saved.isTemplate ? 'ink' : 'neutral'}>{saved.isTemplate ? 'Şablon' : STATUS_LABEL[saved.status]}</StatusPill>
            <div role="radiogroup" aria-label="Program türü" className="flex rounded-[var(--radius-control)] bg-paper p-0.5 shadow-sm">
              {(['full_body', 'split'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={draft.kind === k}
                  onClick={() => update((d) => ({ ...d, kind: k }))}
                  className={`rounded px-2.5 py-1 ${draft.kind === k ? 'bg-ink text-white' : 'text-graphite'}`}
                >
                  {k === 'full_body' ? 'Full Body' : 'Bölgesel'}
                </button>
              ))}
            </div>
            <span aria-live="polite">{dirty ? 'Kaydedilmemiş değişiklik var' : 'Tüm değişiklikler kaydedildi'}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!saved.isTemplate && saved.status !== 'active' ? (
            <Button loading={activate.isPending} onClick={() => activate.mutate()}>
              Aktif et
            </Button>
          ) : null}
          {!saved.isTemplate ? (
            <Button variant="ghost" loading={asTemplate.isPending} onClick={() => asTemplate.mutate()}>
              Şablon olarak kaydet
            </Button>
          ) : null}
          <Button
            variant="ghost"
            onClick={() => {
              if (window.confirm(saved.status === 'active' ? 'Bu öğrencinin aktif programı silinsin mi? Öğrenci programsız kalır; geçmiş antrenman kayıtları silinmez.' : 'Program silinsin mi?')) remove.mutate();
            }}
          >
            Sil
          </Button>
          <Button variant="primary" loading={save.isPending} disabled={!dirty} onClick={() => save.mutate()}>
            Kaydet
          </Button>
        </div>
      </header>

      {errors.length ? (
        <div role="alert" className="mb-5 rounded-[var(--radius-control)] border border-margin/30 bg-margin-soft px-4 py-3 text-margin">
          <p className="flex items-center gap-2 font-semibold">
            <TriangleAlert size={16} aria-hidden /> Kaydedilemedi
          </p>
          <ul className="mt-1 list-disc pl-6">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <DayIndex
          days={draft.days}
          active={dayIndex}
          onSelect={setDayIndex}
          onAdd={() => {
            update((d) => ({ ...d, days: [...d.days, blankDay(d.days.length + 1)] }));
            setDayIndex(draft.days.length);
          }}
        />
        {day ? (
          <div className="min-w-0">
            <DaySheet
              day={day}
              index={dayIndex}
              dayCount={draft.days.length}
              onChange={updateDay}
              onMove={(to) => {
                update((d) => ({ ...d, days: moveItem(d.days, dayIndex, to) }));
                setDayIndex(to);
              }}
              onRemove={() => {
                if (draft.days.length === 1) return toast('Programda en az bir gün olmalı.', 'error');
                if (day.items.some((i) => i.exerciseName.trim()) && !window.confirm(`${day.title} ve içindeki hareketler silinsin mi?`)) return;
                update((d) => ({ ...d, days: d.days.filter((_, i) => i !== dayIndex) }));
                setDayIndex(Math.max(0, dayIndex - 1));
              }}
              onInsertBlock={() => setBlockDialog('insert')}
              onSaveBlock={() => setBlockDialog('save')}
            />
            {!saved.isTemplate ? null : <p className="mt-3 text-[14px] text-muted">Şablonu öğrenciye uyguladığında bağımsız bir kopya oluşur; sonradan şablonu değiştirmek öğrencinin programını değiştirmez.</p>}
            <div className="mt-6 max-w-2xl">
              <Field label="Öğrenciye program notu" hint="Öğrenci görür. Kendi gözlemlerini öğrencinin sayfasındaki Gizli notlar'a yaz.">
                {(p) => <Textarea {...p} rows={2} value={draft.notes ?? ''} onChange={(e) => update((d) => ({ ...d, notes: e.target.value }))} />}
              </Field>
            </div>
          </div>
        ) : (
          <EmptyState title="Gün yok">Soldan bir gün ekle.</EmptyState>
        )}
      </div>

      {blockDialog === 'insert' ? (
        <InsertBlockDialog
          onClose={() => setBlockDialog(null)}
          onInsert={(b) => {
            updateDay((d) => ({ ...d, items: [...d.items.filter((i) => i.exerciseName.trim()), ...fromBlockItems(b.items)] }));
            setBlockDialog(null);
            toast(`"${b.title}" eklendi.`);
          }}
        />
      ) : null}
      {blockDialog === 'save' && day ? <SaveBlockDialog day={day} onClose={() => setBlockDialog(null)} /> : null}
      <ExerciseNameList />
    </div>
  );
}

function DayIndex({ days, active, onSelect, onAdd }: { days: DraftDay[]; active: number; onSelect: (i: number) => void; onAdd: () => void }) {
  return (
    <nav aria-label="Günler" className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible">
      {days.map((d, i) => (
        <button
          key={d.key}
          type="button"
          aria-current={i === active ? 'page' : undefined}
          onClick={() => onSelect(i)}
          className={`min-w-[150px] rounded-[var(--radius-control)] border px-3 py-2 text-left transition-colors lg:min-w-0 ${
            i === active ? 'border-ink bg-paper shadow-sm' : 'border-transparent hover:bg-paper/70'
          }`}
        >
          <span className={`block font-display text-[19px] font-bold ${i === active ? 'text-ink' : 'text-graphite'}`}>{d.title || `${i + 1}. Gün`}</span>
          <span className="block truncate text-[13px] text-muted">
            {d.dayType === 'rest' ? 'Dinlenme' : d.focus || `${d.items.filter((x) => x.exerciseName.trim()).length} hareket`}
          </span>
        </button>
      ))}
      <Button variant="ghost" onClick={onAdd} className="justify-start">
        <Plus size={16} aria-hidden /> Gün ekle
      </Button>
    </nav>
  );
}

interface DaySheetProps {
  day: DraftDay;
  index: number;
  dayCount: number;
  onChange: (fn: (d: DraftDay) => DraftDay) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
  onInsertBlock: () => void;
  onSaveBlock: () => void;
}

function DaySheet({ day, index, dayCount, onChange, onMove, onRemove, onInsertBlock, onSaveBlock }: DaySheetProps) {
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const setItems = useCallback((fn: (items: DraftItem[]) => DraftItem[]) => onChange((d) => ({ ...d, items: fn(d.items) })), [onChange]);

  const addAfter = useCallback(
    (i: number) => {
      const item = blankItem();
      setItems((items) => [...items.slice(0, i + 1), item, ...items.slice(i + 1)]);
      setFocusKey(item.key);
    },
    [setItems],
  );

  return (
    <div className="sheet ruled" style={{ ['--ruled-offset' as string]: '0px' }}>
      <div className="flex flex-wrap items-end gap-3 pr-4 pl-[76px]" style={{ minHeight: 96 }}>
        <label className="sr-only" htmlFor={`day-title-${day.key}`}>
          Gün adı
        </label>
        <input
          id={`day-title-${day.key}`}
          value={day.title}
          onChange={(e) => onChange((d) => ({ ...d, title: e.target.value }))}
          className="h-12 w-32 bg-transparent font-display text-[26px] font-bold text-ink outline-none"
        />
        <label className="sr-only" htmlFor={`day-focus-${day.key}`}>
          Çalışılan bölge
        </label>
        <input
          id={`day-focus-${day.key}`}
          value={day.focus ?? ''}
          onChange={(e) => onChange((d) => ({ ...d, focus: e.target.value }))}
          placeholder="Bölge (örn. Göğüs - Ön Kol)"
          className="h-12 min-w-[200px] flex-1 bg-transparent text-[17px] font-medium outline-none placeholder:text-muted/60"
        />
        <div role="radiogroup" aria-label="Gün türü" className="mb-2 flex rounded-[var(--radius-control)] bg-desk p-0.5 text-[14px]">
          {(['training', 'rest'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={day.dayType === t}
              onClick={() => onChange((d) => ({ ...d, dayType: t }))}
              className={`rounded px-2.5 py-1 ${day.dayType === t ? 'bg-paper font-semibold text-ink shadow-sm' : 'text-muted'}`}
            >
              {t === 'training' ? 'Antrenman' : 'Dinlenme'}
            </button>
          ))}
        </div>
        <div className="mb-2 flex gap-0.5">
          <IconButton label="Günü yukarı taşı" disabled={index === 0} onClick={() => onMove(index - 1)}>
            <ArrowUp size={16} />
          </IconButton>
          <IconButton label="Günü aşağı taşı" disabled={index === dayCount - 1} onClick={() => onMove(index + 1)}>
            <ArrowDown size={16} />
          </IconButton>
          <IconButton label="Günü sil" onClick={onRemove}>
            <Trash2 size={16} />
          </IconButton>
        </div>
      </div>

      <div className="hidden h-12 items-end gap-2 pr-4 pb-1.5 pl-[76px] text-[12px] text-muted md:flex">
        <span className="flex-1">Hareket</span>
        <span className="w-[132px] text-center">Set × tekrar</span>
        <span className="w-[170px]">Not</span>
        <span className="w-[196px]" />
      </div>

      <ol aria-label={`${day.title} hareketleri`}>
        {day.items.map((item, i) => (
          <ItemRow
            key={item.key}
            item={item}
            index={i}
            count={day.items.length}
            prevGroup={day.items[i - 1]?.supersetGroup ?? null}
            nextGroup={day.items[i + 1]?.supersetGroup ?? null}
            autoFocus={focusKey === item.key}
            setItems={setItems}
            onEnter={addAfter}
          />
        ))}
      </ol>

      <div className="flex h-12 flex-wrap items-center gap-2 pr-4 pl-[76px]">
        <Button size="sm" variant="ghost" onClick={() => addAfter(day.items.length - 1)}>
          <Plus size={15} aria-hidden /> Hareket ekle
        </Button>
        <Button size="sm" variant="ghost" onClick={onInsertBlock}>
          Bloktan ekle
        </Button>
        <Button size="sm" variant="ghost" onClick={onSaveBlock} disabled={!day.items.some((i) => i.exerciseName.trim())}>
          Bu günü blok olarak kaydet
        </Button>
      </div>

      <div className="grid gap-3 border-t border-rule px-4 py-4 pl-[76px] md:grid-cols-[1fr_auto]">
        <div>
          <label htmlFor={`day-notes-${day.key}`} className="text-[13px] font-medium">
            Gün notu
          </label>
          <input
            id={`day-notes-${day.key}`}
            value={day.notes ?? ''}
            onChange={(e) => onChange((d) => ({ ...d, notes: e.target.value }))}
            placeholder={day.dayType === 'rest' ? 'Örn. Beslenmeye ve proteine dikkat' : 'Örn. Bitince 20 dk yürüyüş'}
            className="mt-1 h-10 w-full rounded-[var(--radius-control)] border border-line bg-paper px-3 outline-none focus:border-ink"
          />
        </div>
        <BadgePicker label="Gün uyarıları" value={day.badges ?? []} onChange={(badges) => onChange((d) => ({ ...d, badges }))} />
      </div>
    </div>
  );
}

interface ItemRowProps {
  item: DraftItem;
  index: number;
  count: number;
  prevGroup: string | null;
  nextGroup: string | null;
  autoFocus: boolean;
  setItems: (fn: (items: DraftItem[]) => DraftItem[]) => void;
  onEnter: (index: number) => void;
}

const ItemRow = memo(function ItemRow({ item, index, count, prevGroup, nextGroup, autoFocus, setItems, onEnter }: ItemRowProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const [showAlt, setShowAlt] = useState(!!item.alternativeName);
  useEffect(() => {
    if (autoFocus) nameRef.current?.focus();
  }, [autoFocus]);

  const set = (patch: Partial<DraftItem>) => setItems((items) => items.map((it) => (it.key === item.key ? { ...it, ...patch } : it)));
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onEnter(index);
    }
  };
  const group = item.supersetGroup;
  const groupStart = !!group && prevGroup !== group;
  const groupEnd = !!group && nextGroup !== group;
  const cell = 'h-12 bg-transparent outline-none focus:bg-ink-soft/50 placeholder:text-muted/50';
  const n = index + 1;

  return (
    <li className="group relative">
      <div className="flex h-12 items-center gap-2 pr-4 pl-[76px]">
        <span aria-hidden className="absolute left-3 w-8 text-right text-[13px] text-muted">
          {n}
        </span>
        {group ? (
          <span
            aria-hidden
            className={`absolute left-[64px] w-2 border-l-2 border-ink ${groupStart ? 'top-3 rounded-tl border-t-2' : 'top-0'} ${groupEnd ? 'bottom-3 rounded-bl border-b-2' : 'bottom-0'}`}
          />
        ) : null}
        <input
          ref={nameRef}
          aria-label={`${n}. hareket adı`}
          list="exercise-names"
          value={item.exerciseName}
          onChange={(e) => set({ exerciseName: e.target.value })}
          onKeyDown={onKeyDown}
          placeholder={index === 0 ? 'Hareket adı (örn. Leg press)' : ''}
          className={`${cell} min-w-0 flex-1 text-[16px]`}
        />
        <span className="flex w-[132px] items-center justify-center">
          <input
            aria-label={`${n}. hareket set sayısı`}
            inputMode="numeric"
            value={item.sets ?? ''}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '').slice(0, 2);
              const sets = v ? Number(v) : null;
              // Keep every row of a superset on the same number of sets.
              setItems((items) => items.map((it) => (it.key === item.key || (group && it.supersetGroup === group) ? { ...it, sets } : it)));
            }}
            onKeyDown={onKeyDown}
            placeholder="3"
            className={`${cell} num w-10 text-right text-[22px] font-semibold text-ink`}
          />
          <span className="num px-1 text-[20px] text-ink">×</span>
          <input
            aria-label={`${n}. hareket tekrar`}
            value={item.reps ?? ''}
            onChange={(e) => set({ reps: e.target.value.slice(0, 30) })}
            onKeyDown={onKeyDown}
            placeholder="8-10"
            className={`${cell} num w-[70px] text-[22px] font-semibold text-ink`}
          />
        </span>
        <input
          aria-label={`${n}. hareket notu`}
          value={item.notes ?? ''}
          onChange={(e) => set({ notes: e.target.value })}
          onKeyDown={onKeyDown}
          placeholder="Not (halat, yardımlı…)"
          className={`${cell} w-[170px] text-[14px] text-graphite`}
        />
        <span className="flex w-[196px] items-center justify-end gap-0.5 opacity-70 group-focus-within:opacity-100 group-hover:opacity-100">
          <IconButton label={`${n}. harekete alternatif ekle`} aria-pressed={showAlt} onClick={() => setShowAlt((v) => !v)}>
            <Replace size={15} />
          </IconButton>
          <BadgePicker compact label={`${n}. hareket uyarıları`} value={item.badges ?? []} onChange={(badges) => set({ badges })} />
          {index > 0 ? (
            group && prevGroup === group ? (
              <IconButton label="Süpersetten çıkar" onClick={() => setItems((items) => unlinkSuperset(items, index))}>
                <Link2Off size={15} />
              </IconButton>
            ) : (
              <IconButton label="Üstteki hareketle süperset yap" onClick={() => setItems((items) => linkWithPrevious(items, index))}>
                <Link2 size={15} />
              </IconButton>
            )
          ) : null}
          <IconButton label="Yukarı taşı" disabled={index === 0} onClick={() => setItems((items) => moveItem(items, index, index - 1))}>
            <ArrowUp size={15} />
          </IconButton>
          <IconButton label="Aşağı taşı" disabled={index === count - 1} onClick={() => setItems((items) => moveItem(items, index, index + 1))}>
            <ArrowDown size={15} />
          </IconButton>
          <IconButton label="Hareketi sil" onClick={() => setItems((items) => unlinkSuperset(items, index).filter((it) => it.key !== item.key))}>
            <Trash2 size={15} />
          </IconButton>
        </span>
      </div>
      <div className="flex min-h-0 flex-wrap items-center gap-2 pr-4 pl-[76px] empty:hidden">
        {showAlt ? (
          <span className="flex h-12 items-center gap-2">
            <span className="text-[14px] text-muted">veya</span>
            <input
              aria-label={`${n}. hareketin alternatifi`}
              autoFocus={!item.alternativeName}
              value={item.alternativeName ?? ''}
              onChange={(e) => set({ alternativeName: e.target.value })}
              onBlur={() => !item.alternativeName && setShowAlt(false)}
              onKeyDown={onKeyDown}
              list="exercise-names"
              placeholder="Alternatif hareket"
              className={`${cell} w-60 text-[15px]`}
            />
          </span>
        ) : null}
        {item.badges?.length ? (
          <span className="flex h-12 items-center gap-1">
            {item.badges.map((b) => (
              <span key={b} className="rounded-full bg-margin-soft px-2 py-0.5 text-[12px] font-medium text-margin">
                {BADGE_LABELS[b]}
              </span>
            ))}
          </span>
        ) : null}
      </div>
    </li>
  );
});

function BadgePicker({ label, value, onChange, compact }: { label: string; value: Badge[]; onChange: (b: Badge[]) => void; compact?: boolean }) {
  return (
    <details className="relative">
      <summary
        className={`flex cursor-pointer list-none items-center gap-1 rounded ${compact ? 'p-1.5 text-muted hover:bg-desk hover:text-ink' : 'mt-5 border border-line px-3 py-2 text-[14px] text-ink hover:bg-ink-soft'}`}
        aria-label={label}
        title={label}
      >
        {compact ? <TriangleAlert size={15} aria-hidden /> : null}
        {compact ? (value.length ? <span className="text-[12px] font-semibold text-margin">{value.length}</span> : null) : `Uyarı${value.length ? ` (${value.length})` : ' ekle'}`}
      </summary>
      <fieldset className="absolute right-0 z-20 mt-1 w-56 rounded-[var(--radius-control)] border border-line bg-paper p-2 shadow-lg">
        <legend className="sr-only">{label}</legend>
        {BADGES.map((b) => (
          <label key={b} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[14px] hover:bg-desk">
            <input
              type="checkbox"
              className="size-4 accent-ink"
              checked={value.includes(b)}
              onChange={(e) => onChange(e.target.checked ? [...value, b] : value.filter((x) => x !== b))}
            />
            {BADGE_LABELS[b]}
          </label>
        ))}
      </fieldset>
    </details>
  );
}

function IconButton({ label, children, ...rest }: { label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} className="rounded p-1.5 text-muted hover:bg-desk hover:text-ink disabled:opacity-30" {...rest}>
      {children}
    </button>
  );
}

function ExerciseNameList() {
  const names = useExerciseNames();
  return (
    <datalist id="exercise-names">
      {(names.data ?? []).map((n) => (
        <option key={n} value={n} />
      ))}
    </datalist>
  );
}

function InsertBlockDialog({ onClose, onInsert }: { onClose: () => void; onInsert: (b: Block) => void }) {
  const q = useBlocks();
  return (
    <Dialog open title="Bloktan ekle" onClose={onClose} wide>
      {q.isPending ? (
        <Spinner />
      ) : q.isError ? (
        <ErrorNote error={q.error} />
      ) : q.data.length === 0 ? (
        <p className="text-muted">Henüz blok yok. Sık kullandığın hareket gruplarını "Bu günü blok olarak kaydet" ile ya da Şablonlar ve bloklar sayfasından ekleyebilirsin.</p>
      ) : (
        <ul className="divide-y divide-line">
          {q.data.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <div className="font-semibold">{b.title}</div>
                <div className="truncate text-[14px] text-muted">{b.items.map((i) => i.exerciseName).join(', ')}</div>
              </div>
              <Button size="sm" onClick={() => onInsert(b)}>
                Ekle
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

function SaveBlockDialog({ day, onClose }: { day: DraftDay; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState(day.focus || day.title);
  const m = useMutation({
    mutationFn: (body: BlockInput) => post<Block>('/coach/blocks', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.blocks });
      toast('Blok kaydedildi.');
      onClose();
    },
  });
  return (
    <Dialog
      open
      title="Blok olarak kaydet"
      onClose={onClose}
      onSubmit={() => m.mutate({ title, items: toBlockItems(day.items) })}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary" loading={m.isPending}>
            Bloğu kaydet
          </Button>
        </>
      }
    >
      <Field label="Blok adı" hint="Örn. Kol süperseti, Karın bitiriş, Isınma." error={m.error?.message}>
        {(p) => <Input {...p} required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />}
      </Field>
      <p className="mt-3 text-[14px] text-muted">{toBlockItems(day.items).length} hareket kaydedilecek.</p>
    </Dialog>
  );
}
