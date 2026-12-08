import { App as CapApp } from '@capacitor/app';
import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { MeResponse } from '@contract';
import { BottomNav } from '@/components/BottomNav';
import { Button, Card, Logo } from '@/components/ui';
import { useCoachQuery } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AuthPage } from '@/pages/Auth';
import { History } from '@/pages/History';
import { Home } from '@/pages/Home';
import { Profile } from '@/pages/Profile';
import { Workout } from '@/pages/Workout';

/** Android geri tuşu: sayfada geri git, ana ekranda uygulamadan çık. */
function useBackButton() {
  useEffect(() => {
    const handle = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) window.history.back();
      else void CapApp.exitApp();
    });
    return () => void handle.then((h) => h.remove());
  }, []);
}

function Signed() {
  useBackButton();
  const { signOut } = useAuth();
  const me = useCoachQuery<MeResponse>('/me');

  if (me.data?.user.role === 'coach') {
    return (
      <main className="min-h-[100dvh] px-6 flex flex-col justify-center gap-4 max-w-md mx-auto">
        <Logo size={56} />
        <h1 className="text-2xl font-bold text-text">Bu bir koç hesabı</h1>
        <p className="text-text-secondary">Koç hesaplarıyla öğrenci uygulaması kullanılmaz. Öğrenciler, programlar ve ödemeler için FitLive web sitesine gir.</p>
        <Button variant="secondary" onClick={() => signOut()}>
          Çıkış yap
        </Button>
      </main>
    );
  }
  if (me.error && me.error.code !== 'not_linked') {
    return (
      <main className="min-h-[100dvh] px-6 flex flex-col justify-center max-w-md mx-auto">
        <Card className="space-y-3">
          <p className="text-sm text-danger">{me.error.message}</p>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={me.reload}>
              Tekrar dene
            </Button>
            <Button size="sm" variant="ghost" onClick={() => signOut()}>
              Çıkış yap
            </Button>
          </div>
        </Card>
      </main>
    );
  }

  return (
    <div className="min-h-[100dvh] pb-20">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/gun/:dayId" element={<Workout />} />
        <Route path="/gecmis" element={<History />} />
        <Route path="/profil" element={<Profile />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <BottomNav />
    </div>
  );
}

export default function App() {
  const { status } = useAuth();
  if (status === 'loading') {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center">
        <Logo size={72} className="animate-pulse" />
      </div>
    );
  }
  return <HashRouter>{status === 'signedIn' ? <Signed /> : <AuthPage />}</HashRouter>;
}
