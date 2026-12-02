import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { PackageInput, PackageView, PaymentInput, PaymentMethod, StudentDetail } from '@contract';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/Feedback';
import { Field, Input, Select } from '@/components/ui/Field';
import { StatusPill } from '@/components/ui/StatusPill';
import { useToast } from '@/components/ui/Toast';
import { del, post } from '@/lib/api';
import { diffDays, formatDateTr, formatTRY, parseTRYInput, remainingLabel, toTRYInput, todayIso } from '@/lib/format';
import { PACKAGE_STATUS, PAYMENT_METHODS, PAYMENT_STATUS } from '@/lib/labels';
import { keys } from '@/lib/queries';

function useRefresh(studentId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: keys.student(studentId) });
    queryClient.invalidateQueries({ queryKey: keys.allStudents });
    queryClient.invalidateQueries({ queryKey: keys.dashboard });
  };
}

export default function PackagesTab({ student }: { student: StudentDetail }) {
  const [renewOpen, setRenewOpen] = useState(false);
  const [payFor, setPayFor] = useState<PackageView | null>(null);
  const current = student.currentPackage;
  const lastPrice = student.packages[0]?.priceKurus;

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <section className="sheet px-6 py-6">
        {current ? <CurrentPackage pkg={current} onPay={() => setPayFor(current)} /> : <p className="text-muted">Bu öğrencinin paket kaydı yok.</p>}
        <Button variant="primary" className="mt-6 w-full" onClick={() => setRenewOpen(true)}>
          {current ? 'Paketi yenile' : 'Paket ekle'}
        </Button>
      </section>
      <section>
        <h2 className="mb-3">Paket geçmişi</h2>
        {student.packages.length === 0 ? (
          <EmptyState title="Paket yok">İlk paketi ekleyince 30 günlük süre ve ödeme durumu burada izlenir.</EmptyState>
        ) : (
          <ul className="sheet divide-y divide-line">
            {student.packages.map((p) => (
              <PackageRow key={p.id} pkg={p} studentId={student.id} onPay={() => setPayFor(p)} />
            ))}
          </ul>
        )}
      </section>
      {renewOpen ? <RenewDialog student={student} defaultPrice={lastPrice} onClose={() => setRenewOpen(false)} /> : null}
      {payFor ? <PaymentDialog pkg={payFor} studentId={student.id} onClose={() => setPayFor(null)} /> : null}
    </div>
  );
}

function CurrentPackage({ pkg, onPay }: { pkg: PackageView; onPay: () => void }) {
  const tone = PACKAGE_STATUS[pkg.status].tone;
  const color = tone === 'danger' ? 'text-margin' : tone === 'warn' ? 'text-amber' : 'text-ink';
  const elapsed = Math.min(pkg.durationDays, Math.max(0, pkg.durationDays - pkg.remainingDays));
  return (
    <div>
      <div className="flex items-center justify-between">
        <h2>Şu anki paket</h2>
        <StatusPill tone={tone}>{PACKAGE_STATUS[pkg.status].label}</StatusPill>
      </div>
      <p className={`num mt-4 text-[64px] leading-none font-bold ${color}`}>
        {pkg.status === 'upcoming' ? diffDays(pkg.startDate, todayIso()) : pkg.remainingDays}
      </p>
      <p className="mt-1 text-muted">
        {pkg.status === 'upcoming' ? 'gün sonra başlıyor' : pkg.remainingDays === 0 ? 'gün kaldı, paket bitti' : remainingLabel(pkg.remainingDays) === 'Son gün' ? 'gün kaldı, bugün son gün' : 'gün kaldı'}
      </p>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-desk" aria-hidden>
        <div className={`h-full ${tone === 'danger' ? 'bg-margin' : tone === 'warn' ? 'bg-amber' : 'bg-ink'}`} style={{ width: `${(elapsed / pkg.durationDays) * 100}%` }} />
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-y-2 text-[15px]">
        <dt className="text-muted">Dönem</dt>
        <dd>
          {formatDateTr(pkg.startDate)} – {formatDateTr(pkg.endDate)}
        </dd>
        <dt className="text-muted">Ücret</dt>
        <dd>{formatTRY(pkg.priceKurus)}</dd>
        <dt className="text-muted">Ödenen</dt>
        <dd>{formatTRY(pkg.paidKurus)}</dd>
        {pkg.balanceKurus > 0 ? (
          <>
            <dt className="text-muted">Kalan borç</dt>
            <dd className="font-semibold text-margin">{formatTRY(pkg.balanceKurus)}</dd>
          </>
        ) : null}
      </dl>
      {pkg.balanceKurus > 0 ? (
        <Button className="mt-4 w-full" onClick={onPay}>
          Ödeme al
        </Button>
      ) : null}
    </div>
  );
}

function PackageRow({ pkg, studentId, onPay }: { pkg: PackageView; studentId: string; onPay: () => void }) {
  const refresh = useRefresh(studentId);
  const toast = useToast();
  const remove = useMutation({
    mutationFn: () => del(`/coach/packages/${pkg.id}`),
    onSuccess: () => {
      refresh();
      toast('Paket silindi.');
    },
    onError: (e) => toast(e.message, 'error'),
  });
  const removePayment = useMutation({
    mutationFn: (id: string) => del(`/coach/payments/${id}`),
    onSuccess: () => {
      refresh();
      toast('Ödeme silindi.');
    },
    onError: (e) => toast(e.message, 'error'),
  });
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold">
          {formatDateTr(pkg.startDate)} – {formatDateTr(pkg.endDate)}
        </span>
        <StatusPill tone={PACKAGE_STATUS[pkg.status].tone}>{PACKAGE_STATUS[pkg.status].label}</StatusPill>
        <StatusPill tone={PAYMENT_STATUS[pkg.paymentStatus].tone}>{PAYMENT_STATUS[pkg.paymentStatus].label}</StatusPill>
        <span className="ml-auto text-[15px]">
          {formatTRY(pkg.paidKurus)} / {formatTRY(pkg.priceKurus)}
        </span>
      </div>
      {pkg.payments.length ? (
        <ul className="mt-2 space-y-1 text-[14px] text-muted">
          {pkg.payments.map((pay) => (
            <li key={pay.id} className="flex items-center gap-3">
              <span>
                {formatDateTr(pay.paidOn)}: {formatTRY(pay.amountKurus)}, {PAYMENT_METHODS[pay.method].toLocaleLowerCase('tr-TR')}
                {pay.note ? ` (${pay.note})` : ''}
              </span>
              <button
                type="button"
                className="text-muted hover:text-margin"
                aria-label={`${formatTRY(pay.amountKurus)} ödemeyi sil`}
                onClick={() => {
                  if (window.confirm(`${formatTRY(pay.amountKurus)} ödeme silinsin mi?`)) removePayment.mutate(pay.id);
                }}
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-3 flex gap-2">
        {pkg.balanceKurus > 0 ? (
          <Button size="sm" onClick={onPay}>
            Ödeme al
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          loading={remove.isPending}
          onClick={() => {
            if (window.confirm('Bu paket ve ödemeleri silinsin mi? Bu işlem geri alınamaz.')) remove.mutate();
          }}
        >
          Paketi sil
        </Button>
      </div>
    </li>
  );
}

function RenewDialog({ student, defaultPrice, onClose }: { student: StudentDetail; defaultPrice?: number; onClose: () => void }) {
  const refresh = useRefresh(student.id);
  const toast = useToast();
  const [startDate, setStartDate] = useState('');
  const [durationDays, setDurationDays] = useState('30');
  const [price, setPrice] = useState(defaultPrice ? toTRYInput(defaultPrice) : '');
  const [paid, setPaid] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [error, setError] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (body: PackageInput) => post<PackageView[]>(`/coach/students/${student.id}/packages`, body),
    onSuccess: () => {
      refresh();
      toast('Paket eklendi.');
      onClose();
    },
    onError: (e) => setError(e.message),
  });
  const latest = student.packages[0];
  return (
    <Dialog
      open
      title={student.packages.length ? 'Paketi yenile' : 'Paket ekle'}
      onClose={onClose}
      onSubmit={() => {
        const priceKurus = parseTRYInput(price);
        const paidKurus = paid.trim() ? parseTRYInput(paid) : 0;
        if (priceKurus === null) return setError('Paket ücretini TL olarak yaz (örn. 1200).');
        if (paidKurus === null) return setError('Ödenen tutarı TL olarak yaz ya da boş bırak.');
        m.mutate({ startDate: startDate || null, durationDays: Number(durationDays) || 30, priceKurus, initialPaymentKurus: paidKurus, method });
      }}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary" loading={m.isPending}>
            Paketi ekle
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Başlangıç"
          hint={latest ? `Boş bırakırsan ${formatDateTr(latest.endDate)} sonrasından (ya da süresi geçtiyse bugünden) başlar.` : 'Boş bırakırsan bugünden başlar.'}
          className="sm:col-span-2"
        >
          {(p) => <Input {...p} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />}
        </Field>
        <Field label="Süre (gün)">
          {(p) => <Input {...p} type="number" min={1} max={365} required value={durationDays} onChange={(e) => setDurationDays(e.target.value)} />}
        </Field>
        <Field label="Ücret (TL)">{(p) => <Input {...p} inputMode="decimal" required value={price} onChange={(e) => setPrice(e.target.value)} />}</Field>
        <Field label="Şimdi ödenen (TL)" hint="Ödemediyse boş bırak.">
          {(p) => (
            <div className="flex gap-2">
              <Input {...p} inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="0" />
              <Button onClick={() => setPaid(price)} disabled={!price}>
                Tamamı
              </Button>
            </div>
          )}
        </Field>
        <Field label="Ödeme şekli">
          {(p) => (
            <Select {...p} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      {error ? (
        <p role="alert" className="mt-4 text-margin">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}

function PaymentDialog({ pkg, studentId, onClose }: { pkg: PackageView; studentId: string; onClose: () => void }) {
  const refresh = useRefresh(studentId);
  const toast = useToast();
  const [amount, setAmount] = useState(toTRYInput(pkg.balanceKurus));
  const [paidOn, setPaidOn] = useState(todayIso());
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (body: PaymentInput) => post<PackageView[]>(`/coach/packages/${pkg.id}/payments`, body),
    onSuccess: () => {
      refresh();
      toast('Ödeme kaydedildi.');
      onClose();
    },
    onError: (e) => setError(e.message),
  });
  return (
    <Dialog
      open
      title="Ödeme al"
      onClose={onClose}
      onSubmit={() => {
        const amountKurus = parseTRYInput(amount);
        if (!amountKurus) return setError('Tutarı TL olarak yaz (örn. 600).');
        m.mutate({ amountKurus, paidOn, method, note: note || null });
      }}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary" loading={m.isPending}>
            Ödemeyi kaydet
          </Button>
        </>
      }
    >
      <p className="mb-4 text-muted">
        {formatDateTr(pkg.startDate)} paketi · kalan {formatTRY(pkg.balanceKurus)}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tutar (TL)">{(p) => <Input {...p} inputMode="decimal" required autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
        <Field label="Tarih">{(p) => <Input {...p} type="date" required value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />}</Field>
        <Field label="Ödeme şekli">
          {(p) => (
            <Select {...p} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Not">{(p) => <Input {...p} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      </div>
      {error ? (
        <p role="alert" className="mt-4 text-margin">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
