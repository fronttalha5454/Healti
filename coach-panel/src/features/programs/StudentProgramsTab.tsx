import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { CreateProgramRequest, ProgramDetail, ProgramSummary, StudentDetail } from '@contract';
import { NotebookPreview } from '@/components/NotebookPreview';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorNote, Spinner } from '@/components/ui/Feedback';
import { StatusPill } from '@/components/ui/StatusPill';
import { useToast } from '@/components/ui/Toast';
import { post } from '@/lib/api';
import { formatDateTr } from '@/lib/format';
import { keys, useProgram, useStudentPrograms, useTemplates } from '@/lib/queries';

const STATUS = { draft: { label: 'Taslak', tone: 'neutral' }, active: { label: 'Aktif', tone: 'ok' }, archived: { label: 'Arşiv', tone: 'neutral' } } as const;

export default function StudentProgramsTab({ student }: { student: StudentDetail }) {
  const q = useStudentPrograms(student.id);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const createBlank = useMutation({
    mutationFn: () =>
      post<ProgramDetail>('/coach/programs', {
        studentId: student.id,
        program: { title: `${student.fullName.split(' ')[0]} programı`, kind: 'split', days: [{ title: '1. Gün', dayType: 'training', items: [] }] },
      } satisfies CreateProgramRequest),
    onSuccess: (p) => {
      queryClient.invalidateQueries({ queryKey: keys.allPrograms });
      navigate(`/programlar/${p.id}`);
    },
    onError: (e) => toast(e.message, 'error'),
  });

  const actions = (
    <div className="flex flex-wrap gap-2">
      <Button variant="primary" loading={createBlank.isPending} onClick={() => createBlank.mutate()}>
        Boş program yaz
      </Button>
      <Button onClick={() => setTemplatesOpen(true)}>Şablondan başla</Button>
      <Link
        to={`/aktar?ogrenci=${student.id}`}
        className="inline-flex h-10 items-center rounded-[var(--radius-control)] border border-line bg-paper px-4 font-medium hover:border-ink/40 hover:text-ink"
      >
        Defterden aktar
      </Link>
    </div>
  );

  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorNote error={q.error} onRetry={() => q.refetch()} />;
  const active = q.data.find((p) => p.status === 'active');
  const others = q.data.filter((p) => p.status !== 'active');

  return (
    <div className="space-y-8">
      {active ? (
        <ActiveProgram summary={active} actions={actions} />
      ) : (
        <EmptyState title="Aktif program yok" action={actions}>
          Programı boş sayfadan yaz, kütüphanendeki bir şablonu uyarla ya da defter sayfasının fotoğrafından aktar. Aktif ettiğinde öğrenci telefonunda görür.
        </EmptyState>
      )}
      {others.length ? (
        <section>
          <h2 className="mb-3">Diğer programlar</h2>
          <ul className="sheet divide-y divide-line">
            {others.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <Link to={`/programlar/${p.id}`} className="font-semibold hover:text-ink">
                  {p.title}
                </Link>
                <StatusPill tone={STATUS[p.status].tone}>{STATUS[p.status].label}</StatusPill>
                {p.source === 'import' ? <StatusPill tone="ink">Defterden</StatusPill> : null}
                <span className="text-[14px] text-muted">
                  {p.dayCount} gün, {p.itemCount} hareket · {formatDateTr(p.updatedAt.slice(0, 10))}
                </span>
                <Link to={`/programlar/${p.id}`} className="ml-auto text-[14px] font-medium text-ink hover:underline">
                  Düzenle
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {templatesOpen ? <TemplatePicker studentId={student.id} onClose={() => setTemplatesOpen(false)} /> : null}
    </div>
  );
}

function ActiveProgram({ summary, actions }: { summary: ProgramSummary; actions: React.ReactNode }) {
  const q = useProgram(summary.id);
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2>{summary.title}</h2>
          <p className="text-muted">Aktif program · öğrencinin telefonunda bu görünüyor</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/programlar/${summary.id}`} className="inline-flex h-10 items-center rounded-[var(--radius-control)] bg-ink px-4 font-medium text-white hover:bg-[#1b2b74]">
            Programı düzenle
          </Link>
        </div>
      </div>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} /> : <NotebookPreview days={q.data.days} />}
      {q.data?.notes ? <p className="mt-3 text-[15px]">Öğrenciye not: {q.data.notes}</p> : null}
      <div className="mt-5">{actions}</div>
    </section>
  );
}

function TemplatePicker({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const q = useTemplates();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const apply = useMutation({
    mutationFn: (templateId: string) => post<ProgramDetail>(`/coach/programs/${templateId}/copy`, { studentId }),
    onSuccess: (p) => {
      queryClient.invalidateQueries({ queryKey: keys.allPrograms });
      navigate(`/programlar/${p.id}`);
    },
  });
  return (
    <Dialog open title="Şablondan başla" onClose={onClose} wide>
      {q.isPending ? (
        <Spinner />
      ) : q.isError ? (
        <ErrorNote error={q.error} />
      ) : q.data.length === 0 ? (
        <p className="text-muted">Kütüphanende şablon yok. Bir programı açıp "Şablon olarak kaydet"e bas; sonraki öğrencilerde buradan seçersin.</p>
      ) : (
        <>
          <p className="mb-3 text-muted">Şablonun bir kopyası bu öğrenciye taslak olarak eklenir; düzenleyip aktif edersin.</p>
          <ul className="divide-y divide-line">
            {q.data.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <div className="font-semibold">{t.title}</div>
                  <div className="text-[14px] text-muted">
                    {t.kind === 'full_body' ? 'Full Body' : 'Bölgesel'} · {t.dayCount} gün, {t.itemCount} hareket
                  </div>
                </div>
                <Button size="sm" loading={apply.isPending && apply.variables === t.id} onClick={() => apply.mutate(t.id)}>
                  Bu şablonu uygula
                </Button>
              </li>
            ))}
          </ul>
          {apply.error ? <p className="mt-3 text-margin">{apply.error.message}</p> : null}
        </>
      )}
    </Dialog>
  );
}
