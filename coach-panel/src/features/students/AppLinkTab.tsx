import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Smartphone } from 'lucide-react';
import type { StudentDetail } from '@contract';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useState } from 'react';
import { Field, Input } from '@/components/ui/Field';
import { post } from '@/lib/api';
import { createStudentAccount } from '@/lib/auth';
import { keys } from '@/lib/queries';

export function AppLinkTab({ student }: { student: StudentDetail }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: keys.student(student.id) });
    queryClient.invalidateQueries({ queryKey: keys.allStudents });
  };
  const unlink = useMutation({
    mutationFn: () => post<StudentDetail>(`/coach/students/${student.id}/unlink`),
    onSuccess: () => {
      refresh();
      toast('Uygulama bağlantısı kaldırıldı.');
    },
  });

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);
  const createAccount = useMutation({
    mutationFn: async () => {
      const idToken = await createStudentAccount(email, password);
      return post<StudentDetail>(`/coach/students/${student.id}/account`, { idToken });
    },
    onSuccess: () => {
      setCreated({ email, password });
      refresh();
      toast('Öğrenci hesabı açıldı.');
    },
  });
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <section className="sheet px-6 py-6">
        {student.linked ? (
          <>
            <h2 className="flex items-center gap-2 text-moss">
              <Smartphone aria-hidden /> Uygulamaya bağlı
            </h2>
            <p className="mt-2 max-w-prose text-muted">
              {student.fullName}, aktif programını ve paketinin kalan gününü telefonunda görüyor; yaptığı setler Gelişim sekmesine düşüyor.
            </p>
            {created ? (
              <p className="mt-4 rounded-[var(--radius-control)] bg-ink-soft px-4 py-3 text-ink">
                Öğrenciye ilet: <strong>{created.email}</strong> / <strong>{created.password}</strong>
              </p>
            ) : null}
            <Button
              variant="danger"
              className="mt-5"
              loading={unlink.isPending}
              onClick={() => {
                if (window.confirm('Bağlantı kaldırılsın mı? Öğrenci yeni bir kod girene kadar programını göremez. Geçmiş kayıtlar silinmez.')) unlink.mutate();
              }}
            >
              Bağlantıyı kaldır
            </Button>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createAccount.mutate();
            }}
            className="space-y-4"
          >
            <h2>Öğrenci hesabı aç</h2>
            <p className="max-w-prose text-muted">E-posta ve şifre belirle, öğrencine ilet. Öğrenci FitLive uygulamasında bununla giriş yapar; programı hemen karşısına çıkar.</p>
            <Field label="Öğrencinin e-postası">{(p) => <Input {...p} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
            <Field label="Şifre" hint="En az 6 karakter.">
              {(p) => <Input {...p} type="text" required minLength={6} autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />}
            </Field>
            {createAccount.error ? (
              <p role="alert" className="text-margin">
                {createAccount.error.message}
              </p>
            ) : null}
            <Button type="submit" variant="primary" loading={createAccount.isPending}>
              Hesabı aç
            </Button>
          </form>
        )}
      </section>
      <aside className="rounded-[var(--radius-sheet)] border border-line px-5 py-5">
        <h3>Öğrencin ne yapacak?</h3>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] text-graphite">
          <li>FitLive uygulamasını kurar.</li>
          <li>Senin verdiğin e-posta ve şifreyle giriş yapar.</li>
          <li>Programını görür, setlerini işaretler.</li>
        </ol>
        <p className="mt-4 text-[14px] text-muted">Gizli notların, paket ücreti ve hedef bilgisi öğrenciye hiçbir zaman gösterilmez.</p>
      </aside>
    </div>
  );
}
