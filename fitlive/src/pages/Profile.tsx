import type { MeResponse } from '@contract';
import { Button, Card, Logo } from '@/components/ui';
import { useCoachQuery } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function Profile() {
  const { email, signOut } = useAuth();
  const me = useCoachQuery<MeResponse>('/me');
  return (
    <div className="px-4 pt-4 safe-top pb-6 space-y-4 animate-fade-in">
      <h1 className="text-2xl font-bold text-text">Profil</h1>
      <Card className="space-y-1">
        <p className="text-xs text-text-muted">Hesap</p>
        <p className="text-text font-semibold break-all">{email}</p>
      </Card>
      <Card className="space-y-1">
        <p className="text-xs text-text-muted">Koçun</p>
        <p className="text-text font-semibold">{me.data?.student ? me.data.student.coachName : me.loading ? '…' : 'Henüz bağlı değilsin'}</p>
      </Card>
      <Button variant="secondary" fullWidth onClick={() => signOut()}>
        Çıkış yap
      </Button>
      <div className="flex items-center justify-center gap-2 pt-6 text-text-muted text-xs">
        <Logo size={20} /> FitLive 1.0
      </div>
    </div>
  );
}
