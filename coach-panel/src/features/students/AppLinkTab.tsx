import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy, Smartphone } from 'lucide-react';
import type { StudentDetail } from '@contract';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { post } from '@/lib/api';
import { keys } from '@/lib/queries';

const expiry = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });

export function AppLinkTab({ student }: { student: StudentDetail }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: keys.student(student.id) });
    queryClient.invalidateQueries({ queryKey: keys.allStudents });
  };
  const invite = useMutation({
    mutationFn: () => post<{ code: string; expiresAt: string }>(`/coach/students/${student.id}/invite`),
    onSuccess: refresh,
    onError: (e) => toast(e.message, 'error'),
  });
  const unlink = useMutation({
    mutationFn: () => post<StudentDetail>(`/coach/students/${student.id}/unlink`),
    onSuccess: () => {
      refresh();
      toast('Uygulama bağlantısı kaldırıldı.');
    },
  });

  const code = student.invite?.code;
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
        ) : code ? (
          <>
            <h2>Davet kodu</h2>
            <div className="mt-4 flex items-center gap-3">
              <output aria-label="Davet kodu" className="num rounded-[var(--radius-control)] bg-ink-soft px-5 py-3 text-[40px] font-bold tracking-[0.18em] text-ink">
                {code.slice(0, 4)} {code.slice(4)}
              </output>
              <Button
                onClick={async () => {
                  await navigator.clipboard?.writeText(code);
                  toast('Kod kopyalandı.');
                }}
              >
                <Copy size={16} aria-hidden /> Kopyala
              </Button>
            </div>
            <p className="mt-3 text-[14px] text-muted">{expiry.format(new Date(student.invite!.expiresAt))} tarihine kadar geçerli, tek kullanımlık.</p>
            <Button className="mt-5" loading={invite.isPending} onClick={() => invite.mutate()}>
              Yeni kod oluştur
            </Button>
          </>
        ) : (
          <>
            <h2>Henüz bağlı değil</h2>
            <p className="mt-2 max-w-prose text-muted">Bir davet kodu oluştur ve öğrencine ver. Kod 7 gün geçerli ve bir kez kullanılabilir.</p>
            <Button variant="primary" className="mt-5" loading={invite.isPending} onClick={() => invite.mutate()}>
              Davet kodu oluştur
            </Button>
          </>
        )}
      </section>
      <aside className="rounded-[var(--radius-sheet)] border border-line px-5 py-5">
        <h3>Öğrencin ne yapacak?</h3>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] text-graphite">
          <li>Healthi uygulamasını açar, kendi hesabıyla giriş yapar.</li>
          <li>Alttaki "Koçum" sekmesine dokunur.</li>
          <li>Senin verdiğin 8 haneli kodu yazar.</li>
        </ol>
        <p className="mt-4 text-[14px] text-muted">Gizli notların, paket ücreti ve hedef bilgisi öğrenciye hiçbir zaman gösterilmez.</p>
      </aside>
    </div>
  );
}
