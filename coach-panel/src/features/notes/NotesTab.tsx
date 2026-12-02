import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Lock, Pin, PinOff, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { CoachNote, CoachNoteInput, NoteCategory } from '@contract';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorNote, Spinner } from '@/components/ui/Feedback';
import { Select, Textarea } from '@/components/ui/Field';
import { StatusPill } from '@/components/ui/StatusPill';
import { useToast } from '@/components/ui/Toast';
import { del, patch, post } from '@/lib/api';
import { formatDateTr } from '@/lib/format';
import { NOTE_CATEGORIES } from '@/lib/labels';
import { keys, useNotes } from '@/lib/queries';

export default function NotesTab({ studentId }: { studentId: string }) {
  const q = useNotes(studentId);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<NoteCategory>('progress');
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.notes(studentId) });

  const create = useMutation({
    mutationFn: (input: CoachNoteInput) => post<CoachNote>(`/coach/students/${studentId}/notes`, input),
    onSuccess: () => {
      setBody('');
      refresh();
    },
    onError: (e) => toast(e.message, 'error'),
  });
  const update = useMutation({
    mutationFn: ({ id, ...p }: Partial<CoachNoteInput> & { id: string }) => patch<CoachNote>(`/coach/notes/${id}`, p),
    onSuccess: refresh,
  });
  const remove = useMutation({ mutationFn: (id: string) => del(`/coach/notes/${id}`), onSuccess: refresh });

  return (
    <div className="max-w-3xl">
      <div className="mb-5 flex items-start gap-3 rounded-[var(--radius-control)] border border-ink/20 bg-ink-soft px-4 py-3 text-ink">
        <Lock size={18} className="mt-0.5 shrink-0" aria-hidden />
        <p>Bu notları yalnızca sen görürsün. Öğrencinin uygulamasında hiçbir yerde gösterilmez.</p>
      </div>
      <form
        className="sheet flex flex-col gap-3 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (body.trim()) create.mutate({ body, category });
        }}
      >
        <label htmlFor="note-body" className="sr-only">
          Yeni gizli not
        </label>
        <Textarea
          id="note-body"
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Örn. Sol omuz önde, face pull hacmini artır. Bacakta isteksiz, motivasyonu takip et."
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && body.trim()) create.mutate({ body, category });
          }}
        />
        <div className="flex items-center gap-3">
          <label htmlFor="note-cat" className="text-[14px] text-muted">
            Konu
          </label>
          <Select id="note-cat" value={category} onChange={(e) => setCategory(e.target.value as NoteCategory)} className="w-44">
            {Object.entries(NOTE_CATEGORIES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="primary" className="ml-auto" loading={create.isPending} disabled={!body.trim()}>
            Notu kaydet
          </Button>
        </div>
      </form>

      <div className="mt-6">
        {q.isPending ? (
          <Spinner />
        ) : q.isError ? (
          <ErrorNote error={q.error} onRetry={() => q.refetch()} />
        ) : q.data.length === 0 ? (
          <EmptyState title="Henüz not yok">Gelişim, strateji ve eksik bölge gözlemlerini buraya yaz; defterin kenarına yazdıkların gibi, ama kaybolmaz.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {q.data.map((n) => (
              <li key={n.id} className={`sheet px-5 py-4 ${n.pinned ? 'border-l-4 border-ink' : ''}`}>
                <div className="flex items-center gap-2 text-[13px] text-muted">
                  <StatusPill tone={n.category === 'weak_point' ? 'warn' : 'neutral'}>{NOTE_CATEGORIES[n.category]}</StatusPill>
                  <span>{formatDateTr(n.createdAt.slice(0, 10))}</span>
                  <div className="ml-auto flex gap-1">
                    <button
                      type="button"
                      className="rounded p-1.5 hover:bg-desk hover:text-ink"
                      aria-label={n.pinned ? 'Sabitlemeyi kaldır' : 'Üste sabitle'}
                      onClick={() => update.mutate({ id: n.id, pinned: !n.pinned })}
                    >
                      {n.pinned ? <PinOff size={15} /> : <Pin size={15} />}
                    </button>
                    <button
                      type="button"
                      className="rounded p-1.5 hover:bg-desk hover:text-margin"
                      aria-label="Notu sil"
                      onClick={() => {
                        if (window.confirm('Bu not silinsin mi?')) remove.mutate(n.id);
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-wrap">{n.body}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
