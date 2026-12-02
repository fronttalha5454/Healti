import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { PaymentMethod, StudentDetail, StudentInput } from '@contract';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, Select } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { post } from '@/lib/api';
import { parseTRYInput, todayIso } from '@/lib/format';
import { PAYMENT_METHODS } from '@/lib/labels';
import { keys } from '@/lib/queries';

export function NewStudentDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [goal, setGoal] = useState('');
  const [withPackage, setWithPackage] = useState(true);
  const [startDate, setStartDate] = useState(todayIso());
  const [durationDays, setDurationDays] = useState('30');
  const [price, setPrice] = useState('');
  const [paid, setPaid] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [formError, setFormError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: (input: StudentInput) => post<StudentDetail>('/coach/students', input),
    onSuccess: (student) => {
      queryClient.invalidateQueries({ queryKey: keys.allStudents });
      queryClient.invalidateQueries({ queryKey: keys.dashboard });
      toast(`${student.fullName} eklendi.`);
      onClose();
      navigate(`/ogrenciler/${student.id}?sekme=program`);
    },
  });

  function submit() {
    setFormError(null);
    let firstPackage: StudentInput['firstPackage'] = null;
    if (withPackage) {
      const priceKurus = parseTRYInput(price);
      const paidKurus = paid.trim() ? parseTRYInput(paid) : 0;
      if (priceKurus === null) return setFormError('Paket ücretini TL olarak yaz (örn. 1200).');
      if (paidKurus === null) return setFormError('Ödenen tutarı TL olarak yaz ya da boş bırak.');
      firstPackage = { startDate, durationDays: Number(durationDays) || 30, priceKurus, initialPaymentKurus: paidKurus, method };
    }
    create.mutate({ fullName, phone: phone || null, goal: goal || null, firstPackage });
  }

  return (
    <Dialog
      open={open}
      title="Yeni öğrenci"
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary" loading={create.isPending}>
            Öğrenciyi ekle
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Ad soyad" className="sm:col-span-2">
          {(p) => <Input {...p} required autoFocus value={fullName} onChange={(e) => setFullName(e.target.value)} />}
        </Field>
        <Field label="Telefon">{(p) => <Input {...p} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field>
        <Field label="Hedef" hint="Sadece sen görürsün.">
          {(p) => <Input {...p} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Örn. kilo vermek" />}
        </Field>
      </div>

      <fieldset className="mt-6 rounded-[var(--radius-control)] border border-line p-4">
        <legend className="px-1">
          <label className="flex items-center gap-2 font-medium">
            <input type="checkbox" checked={withPackage} onChange={(e) => setWithPackage(e.target.checked)} className="size-4 accent-ink" />
            İlk paketi şimdi ekle
          </label>
        </legend>
        {withPackage ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Başlangıç">{(p) => <Input {...p} type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />}</Field>
            <Field label="Süre (gün)">
              {(p) => <Input {...p} type="number" min={1} max={365} required value={durationDays} onChange={(e) => setDurationDays(e.target.value)} />}
            </Field>
            <Field label="Ücret (TL)">
              {(p) => <Input {...p} inputMode="decimal" required value={price} onChange={(e) => setPrice(e.target.value)} placeholder="1200" />}
            </Field>
            <Field label="Şimdi ödenen (TL)" hint="Ödemediyse boş bırak." className="sm:col-span-2">
              {(p) => (
                <div className="flex gap-2">
                  <Input {...p} inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="0" />
                  <Button size="md" onClick={() => setPaid(price)} disabled={!price}>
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
        ) : null}
      </fieldset>
      {formError || create.error ? (
        <p role="alert" className="mt-4 text-margin">
          {formError ?? create.error?.message}
        </p>
      ) : null}
    </Dialog>
  );
}
