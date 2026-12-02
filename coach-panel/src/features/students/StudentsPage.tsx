import { Smartphone } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { StudentSummary } from '@contract';
import { PageHeader } from '@/components/Shell';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorNote, Spinner } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Field';
import { StatusPill } from '@/components/ui/StatusPill';
import { formatTRY, relativeDay, remainingLabel, todayIso } from '@/lib/format';
import { PACKAGE_STATUS } from '@/lib/labels';
import { useStudents } from '@/lib/queries';
import { NewStudentDialog } from './NewStudentDialog';

type Filter = 'all' | 'expiring' | 'expired' | 'unpaid' | 'archived';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'expiring', label: 'Bitiyor' },
  { id: 'expired', label: 'Süresi doldu' },
  { id: 'unpaid', label: 'Ödeme bekleyen' },
  { id: 'archived', label: 'Arşiv' },
];

const norm = (s: string) => s.toLocaleLowerCase('tr-TR');

function matches(s: StudentSummary, f: Filter): boolean {
  const p = s.currentPackage;
  if (f === 'expiring') return p?.status === 'expiring';
  if (f === 'expired') return p?.status === 'expired';
  if (f === 'unpaid') return (p?.balanceKurus ?? 0) > 0;
  return true;
}

export default function StudentsPage() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const q = useStudents(filter === 'archived' ? 'archived' : 'active');
  const today = todayIso();
  const newOpen = params.get('yeni') === '1';

  const rows = useMemo(() => {
    const needle = norm(deferredSearch.trim());
    return (q.data ?? []).filter((s) => matches(s, filter) && (!needle || norm(s.fullName).includes(needle) || (s.phone ?? '').includes(needle)));
  }, [q.data, filter, deferredSearch]);

  return (
    <>
      <PageHeader
        title="Öğrenciler"
        meta={q.data ? `${q.data.length} ${filter === 'archived' ? 'arşivde' : 'aktif'} öğrenci` : undefined}
        actions={
          <Button variant="primary" onClick={() => setParams({ yeni: '1' })}>
            Yeni öğrenci
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Input
          type="search"
          aria-label="Öğrenci ara"
          placeholder="Ad ya da telefonla ara"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <div role="radiogroup" aria-label="Filtre" className="flex flex-wrap gap-1 rounded-[var(--radius-control)] bg-paper p-1 shadow-sm">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`rounded px-3 py-1.5 text-[14px] ${filter === f.id ? 'bg-ink text-white' : 'text-graphite hover:bg-desk'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {q.isPending ? (
        <Spinner />
      ) : q.isError ? (
        <ErrorNote error={q.error} onRetry={() => q.refetch()} />
      ) : q.data.length === 0 && filter === 'all' ? (
        <EmptyState
          title="İlk öğrencini ekle"
          action={
            <Button variant="primary" onClick={() => setParams({ yeni: '1' })}>
              Yeni öğrenci
            </Button>
          }
        >
          Adını ve paketini gir; programını yazdıktan sonra davet koduyla telefonuna bağlarsın. Defter sayfan hazırsa "Defterden aktar" ile başlayabilirsin.
        </EmptyState>
      ) : rows.length === 0 ? (
        <p className="py-6 text-muted">Bu filtreye uyan öğrenci yok.</p>
      ) : (
        <div className="sheet overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead className="border-b border-line text-[13px] text-muted">
              <tr>
                <th className="px-5 py-3 font-medium">Öğrenci</th>
                <th className="px-3 py-3 font-medium">Paket</th>
                <th className="px-3 py-3 font-medium">Bakiye</th>
                <th className="px-3 py-3 font-medium">Program</th>
                <th className="px-3 py-3 font-medium">Son antrenman</th>
                <th className="px-5 py-3 font-medium">
                  <span className="sr-only">Uygulama</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((s) => (
                <tr key={s.id} className="hover:bg-desk/50">
                  <td className="px-5 py-3">
                    <Link to={`/ogrenciler/${s.id}`} className="font-semibold hover:text-ink">
                      {s.fullName}
                    </Link>
                    {s.phone ? <div className="text-[13px] text-muted">{s.phone}</div> : null}
                  </td>
                  <td className="px-3 py-3">
                    {s.currentPackage ? (
                      <div className="flex items-center gap-2">
                        <StatusPill tone={PACKAGE_STATUS[s.currentPackage.status].tone}>{PACKAGE_STATUS[s.currentPackage.status].label}</StatusPill>
                        <span className="text-[14px] text-muted">
                          {s.currentPackage.status === 'upcoming' ? `${s.currentPackage.startDate.slice(8)}.${s.currentPackage.startDate.slice(5, 7)} başlar` : remainingLabel(s.currentPackage.remainingDays)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-muted">Paket yok</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {s.currentPackage && s.currentPackage.balanceKurus > 0 ? (
                      <span className="font-medium text-margin">{formatTRY(s.currentPackage.balanceKurus)}</span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-[14px]">{s.activeProgram ? s.activeProgram.title : <span className="text-muted">Yok</span>}</td>
                  <td className="px-3 py-3 text-[14px] text-muted">{s.lastWorkoutOn ? relativeDay(s.lastWorkoutOn, today) : '—'}</td>
                  <td className="px-5 py-3 text-right">
                    {s.linked ? (
                      <span title="Uygulamaya bağlı" className="inline-flex text-moss">
                        <Smartphone size={18} aria-label="Uygulamaya bağlı" />
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <NewStudentDialog open={newOpen} onClose={() => setParams({})} />
    </>
  );
}
