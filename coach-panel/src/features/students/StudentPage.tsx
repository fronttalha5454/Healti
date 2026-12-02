import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Lock, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { StudentDetail } from '@contract';
import { PageHeader } from '@/components/Shell';
import { Button } from '@/components/ui/Button';
import { ErrorNote, Spinner } from '@/components/ui/Feedback';
import { StatusPill } from '@/components/ui/StatusPill';
import { useToast } from '@/components/ui/Toast';
import { post } from '@/lib/api';
import { remainingLabel } from '@/lib/format';
import { PACKAGE_STATUS } from '@/lib/labels';
import { keys, useStudent } from '@/lib/queries';
import NotesTab from '../notes/NotesTab';
import PackagesTab from '../packages/PackagesTab';
import StudentProgramsTab from '../programs/StudentProgramsTab';
import ProgressTab from '../progress/ProgressTab';
import { AppLinkTab } from './AppLinkTab';
import { EditStudentDialog } from './EditStudentDialog';

const TABS = [
  { id: 'program', label: 'Program' },
  { id: 'paket', label: 'Paket ve ödeme' },
  { id: 'gelisim', label: 'Gelişim' },
  { id: 'notlar', label: 'Gizli notlar' },
  { id: 'uygulama', label: 'Uygulama' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export default function StudentPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.id === params.get('sekme'))?.id ?? 'program') as TabId;
  const q = useStudent(id);
  const [editing, setEditing] = useState(false);

  if (q.isPending) return <Spinner />;
  if (q.isError) return <ErrorNote error={q.error} onRetry={() => q.refetch()} />;
  const s = q.data;

  return (
    <>
      <nav aria-label="Konum" className="mb-2 text-[14px] text-muted">
        <Link to="/ogrenciler" className="hover:text-ink">
          Öğrenciler
        </Link>
      </nav>
      <PageHeader
        title={s.fullName}
        meta={<HeaderMeta s={s} />}
        actions={
          <>
            <Button onClick={() => setEditing(true)}>Bilgileri düzenle</Button>
            <ArchiveButton s={s} />
          </>
        }
      />
      <div role="tablist" aria-label="Öğrenci bölümleri" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setParams({ sekme: t.id }, { replace: true })}
            className={`-mb-px flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-[15px] whitespace-nowrap ${
              tab === t.id ? 'border-ink font-semibold text-ink' : 'border-transparent text-muted hover:text-graphite'
            }`}
          >
            {t.id === 'notlar' ? <Lock size={14} aria-hidden /> : null}
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'program' ? <StudentProgramsTab student={s} /> : null}
        {tab === 'paket' ? <PackagesTab student={s} /> : null}
        {tab === 'gelisim' ? <ProgressTab studentId={s.id} /> : null}
        {tab === 'notlar' ? <NotesTab studentId={s.id} /> : null}
        {tab === 'uygulama' ? <AppLinkTab student={s} /> : null}
      </div>
      <EditStudentDialog open={editing} student={s} onClose={() => setEditing(false)} />
    </>
  );
}

function HeaderMeta({ s }: { s: StudentDetail }) {
  const p = s.currentPackage;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {s.status === 'archived' ? <StatusPill tone="neutral">Arşivde</StatusPill> : null}
      {p ? (
        <StatusPill tone={PACKAGE_STATUS[p.status].tone}>
          {PACKAGE_STATUS[p.status].label}
          {p.status !== 'upcoming' ? `, ${remainingLabel(p.remainingDays).toLocaleLowerCase('tr-TR')}` : ''}
        </StatusPill>
      ) : (
        <StatusPill tone="neutral">Paket yok</StatusPill>
      )}
      {s.linked ? (
        <span className="inline-flex items-center gap-1 text-moss">
          <Smartphone size={15} aria-hidden /> Uygulamaya bağlı
        </span>
      ) : null}
      {s.phone ? <span>{s.phone}</span> : null}
      {s.goal ? <span>Hedef: {s.goal}</span> : null}
    </span>
  );
}

function ArchiveButton({ s }: { s: StudentDetail }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const archived = s.status === 'archived';
  const m = useMutation({
    mutationFn: () => post<StudentDetail>(`/coach/students/${s.id}/${archived ? 'restore' : 'archive'}`),
    onSuccess: (data) => {
      queryClient.setQueryData(keys.student(s.id), data);
      queryClient.invalidateQueries({ queryKey: keys.allStudents });
      queryClient.invalidateQueries({ queryKey: keys.dashboard });
      toast(archived ? 'Öğrenci aktif listeye alındı.' : 'Öğrenci arşivlendi.');
    },
    onError: (e) => toast(e.message, 'error'),
  });
  return (
    <Button
      variant="ghost"
      loading={m.isPending}
      onClick={() => {
        if (archived || window.confirm(`${s.fullName} arşivlensin mi? Uyarılarda görünmez; kayıtları silinmez.`)) m.mutate();
      }}
    >
      {archived ? 'Arşivden çıkar' : 'Arşivle'}
    </Button>
  );
}
