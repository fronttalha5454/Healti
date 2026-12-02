import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { StudentDetail, StudentUpdate } from '@contract';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { patch } from '@/lib/api';
import { keys } from '@/lib/queries';

export function EditStudentDialog({ open, student, onClose }: { open: boolean; student: StudentDetail; onClose: () => void }) {
  return open ? <EditForm student={student} onClose={onClose} /> : null;
}

function EditForm({ student, onClose }: { student: StudentDetail; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [fullName, setFullName] = useState(student.fullName);
  const [phone, setPhone] = useState(student.phone ?? '');
  const [goal, setGoal] = useState(student.goal ?? '');
  const [birthYear, setBirthYear] = useState(student.birthYear ? String(student.birthYear) : '');
  const m = useMutation({
    mutationFn: (body: StudentUpdate) => patch<StudentDetail>(`/coach/students/${student.id}`, body),
    onSuccess: (data) => {
      queryClient.setQueryData(keys.student(student.id), data);
      queryClient.invalidateQueries({ queryKey: keys.allStudents });
      toast('Bilgiler kaydedildi.');
      onClose();
    },
  });
  return (
    <Dialog
      open
      title="Öğrenci bilgileri"
      onClose={onClose}
      onSubmit={() => m.mutate({ fullName, phone: phone || null, goal: goal || null, birthYear: birthYear ? Number(birthYear) : null })}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary" loading={m.isPending}>
            Kaydet
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Ad soyad" className="sm:col-span-2">
          {(p) => <Input {...p} required value={fullName} onChange={(e) => setFullName(e.target.value)} />}
        </Field>
        <Field label="Telefon">{(p) => <Input {...p} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field>
        <Field label="Doğum yılı">
          {(p) => <Input {...p} type="number" min={1920} max={2025} value={birthYear} onChange={(e) => setBirthYear(e.target.value)} />}
        </Field>
        <Field label="Hedef" hint="Sadece sen görürsün." className="sm:col-span-2">
          {(p) => <Input {...p} value={goal} onChange={(e) => setGoal(e.target.value)} />}
        </Field>
      </div>
      {m.error ? (
        <p role="alert" className="mt-4 text-margin">
          {m.error.message}
        </p>
      ) : null}
    </Dialog>
  );
}
