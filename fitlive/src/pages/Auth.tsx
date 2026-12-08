import { useState, type FormEvent } from 'react';
import { Button, Logo } from '@/components/ui';
import { useAuth } from '@/lib/auth';

const DEV = import.meta.env.VITE_AUTH_MODE === 'dev';

export function AuthPage() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Giriş yapılamadı.');
    } finally {
      setBusy(false);
    }
  }

  const input = 'w-full bg-surface border border-border rounded-xl px-4 py-3 text-text placeholder:text-text-muted focus:outline-none focus:border-primary';

  return (
    <main className="min-h-[100dvh] safe-top px-6 pt-14 pb-10 flex flex-col justify-center max-w-md mx-auto animate-fade-in">
      <Logo size={72} className="mb-6" />
      <h1 className="text-3xl font-extrabold text-text">FitLive</h1>
      <p className="text-text-secondary mt-1 mb-8">Koçunun yazdığı programı telefonunda takip et.</p>
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor="email" className="sr-only">
          E-posta
        </label>
        <input id="email" className={input} type="email" placeholder="E-posta" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        {!DEV ? (
          <>
            <label htmlFor="password" className="sr-only">
              Şifre
            </label>
            <input
              id="password"
              className={input}
              type="password"
              placeholder="Şifre"
              autoComplete="current-password"
              required
                  value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" fullWidth loading={busy}>
          Giriş yap
        </Button>
      </form>
      <p className="mt-10 text-xs text-text-muted">Hesabını koçun açar. E-posta ve şifreni ondan al.</p>
    </main>
  );
}
