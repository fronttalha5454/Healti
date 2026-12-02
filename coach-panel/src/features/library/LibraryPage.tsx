import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Block, BlockInput, BlockItem, ProgramDetail } from '@contract';
import { PageHeader } from '@/components/Shell';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorNote, Spinner } from '@/components/ui/Feedback';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { del, post, put } from '@/lib/api';
import { formatDateTr, formatSetsReps } from '@/lib/format';
import { keys, useBlocks, useTemplates } from '@/lib/queries';
import { parseBlockText, blockToText } from './blockText';

export default function LibraryPage() {
  const templates = useTemplates();
  const blocks = useBlocks();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState<Block | 'new' | null>(null);

  const newTemplate = useMutation({
    mutationFn: () =>
      post<ProgramDetail>('/coach/programs', {
        isTemplate: true,
        program: { title: 'Yeni şablon', kind: 'split', days: [{ title: '1. Gün', dayType: 'training', items: [] }] },
      }),
    onSuccess: (p) => {
      queryClient.invalidateQueries({ queryKey: keys.allPrograms });
      navigate(`/programlar/${p.id}`);
    },
    onError: (e) => toast(e.message, 'error'),
  });
  const removeBlock = useMutation({
    mutationFn: (id: string) => del(`/coach/blocks/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.blocks }),
  });

  return (
    <>
      <PageHeader title="Şablonlar ve bloklar" meta="Standart programların ve sık kullandığın hareket grupları. Yeni öğrenciye uyarlarken buradan başla." />
      <section aria-labelledby="tpl" className="mb-10">
        <div className="mb-3 flex items-end justify-between">
          <h2 id="tpl">Program şablonları</h2>
          <Button variant="primary" loading={newTemplate.isPending} onClick={() => newTemplate.mutate()}>
            Yeni şablon
          </Button>
        </div>
        {templates.isPending ? (
          <Spinner />
        ) : templates.isError ? (
          <ErrorNote error={templates.error} onRetry={() => templates.refetch()} />
        ) : templates.data.length === 0 ? (
          <EmptyState title="Henüz şablon yok">
            Başlangıç Full Body'n ya da 6 günlük bölgesel programın gibi standart programlarını şablon yap. Bir öğrencinin programındaki "Şablon olarak kaydet" de aynı işi görür.
          </EmptyState>
        ) : (
          <ul className="sheet divide-y divide-line">
            {templates.data.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <Link to={`/programlar/${t.id}`} className="font-semibold hover:text-ink">
                  {t.title}
                </Link>
                <span className="text-[14px] text-muted">
                  {t.kind === 'full_body' ? 'Full Body' : 'Bölgesel'} · {t.dayCount} gün, {t.itemCount} hareket · {formatDateTr(t.updatedAt.slice(0, 10))}
                </span>
                <Link to={`/programlar/${t.id}`} className="ml-auto text-[14px] font-medium text-ink hover:underline">
                  Düzenle
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="blk">
        <div className="mb-3 flex items-end justify-between">
          <h2 id="blk">Hareket blokları</h2>
          <Button onClick={() => setEditing('new')}>Yeni blok</Button>
        </div>
        {blocks.isPending ? (
          <Spinner />
        ) : blocks.isError ? (
          <ErrorNote error={blocks.error} onRetry={() => blocks.refetch()} />
        ) : blocks.data.length === 0 ? (
          <EmptyState title="Henüz blok yok">Kol süperseti, karın bitiriş ya da ısınma gibi her programa eklediğin hareket gruplarını blok yap; editörde "Bloktan ekle" ile tek tıkla eklersin.</EmptyState>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {blocks.data.map((b) => (
              <li key={b.id} className="sheet px-5 py-4">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" className="text-left font-display text-[20px] font-bold hover:text-ink" onClick={() => setEditing(b)}>
                    {b.title}
                  </button>
                  <button
                    type="button"
                    aria-label={`${b.title} bloğunu sil`}
                    className="rounded p-1.5 text-muted hover:text-margin"
                    onClick={() => window.confirm(`"${b.title}" silinsin mi?`) && removeBlock.mutate(b.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <ul className="mt-2 space-y-0.5 text-[15px]">
                  {b.items.map((i, k) => (
                    <li key={k} className="flex justify-between gap-3">
                      <span className={i.supersetGroup ? 'border-l-2 border-ink pl-2' : ''}>{i.exerciseName}</span>
                      <span className="num text-[17px] text-ink">{formatSetsReps(i.sets ?? null, i.reps ?? null)}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>
      {editing ? <BlockDialog block={editing === 'new' ? null : editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function BlockDialog({ block, onClose }: { block: Block | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState(block?.title ?? '');
  const [text, setText] = useState(block ? blockToText(block.items) : '');
  const [error, setError] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (body: BlockInput) => (block ? put<Block>(`/coach/blocks/${block.id}`, body) : post<Block>('/coach/blocks', body)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.blocks });
      queryClient.invalidateQueries({ queryKey: keys.exerciseNames });
      toast('Blok kaydedildi.');
      onClose();
    },
    onError: (e) => setError(e.message),
  });
  return (
    <Dialog
      open
      title={block ? 'Bloğu düzenle' : 'Yeni blok'}
      onClose={onClose}
      onSubmit={() => {
        const items: BlockItem[] = parseBlockText(text);
        if (items.length === 0) return setError('En az bir hareket yaz.');
        m.mutate({ title, items });
      }}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary" loading={m.isPending}>
            Bloğu kaydet
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Blok adı">{(p) => <Input {...p} required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Kol süperseti" />}</Field>
        <Field label="Hareketler" hint='Her satıra bir hareket, defterdeki gibi: "Cable crunch 4x12-15". Süperset için satırı "+" ile başlat.'>
          {(p) => <Textarea {...p} rows={7} className="font-mono text-[14px]" value={text} onChange={(e) => setText(e.target.value)} placeholder={'Z biceps curl 3x12\n+ Triceps pushdown 3x12 (halat)'} />}
        </Field>
        {error ? (
          <p role="alert" className="text-margin">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
