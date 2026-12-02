import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { AUTH_MODE, useAuth } from '@/lib/auth';

export function LoginPage() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await (mode === 'signin' ? signIn(email, password) : signUp(email, password));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Giriş yapılamadı.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh md:grid-cols-[1.1fr_1fr]">
      <section aria-hidden className="ruled relative hidden overflow-hidden md:block" style={{ ['--ruled-offset' as string]: '20px' }}>
        <div className="absolute inset-0 flex flex-col justify-center pl-[84px] pr-10 font-display text-[34px] leading-[48px] text-ink">
          <span>3. gün Karın - Bacak</span>
          <span>Leg press 4×8-10</span>
          <span>RDL 3×8-10</span>
          <span>Leg ext. 3×12-15</span>
          <span className="text-margin">Kardiyo unutma</span>
        </div>
      </section>
      <section className="flex flex-col justify-center px-6 py-12 md:px-16">
        <div className="w-full max-w-sm">
          <h1 className="text-[40px] text-ink">Koç Defteri</h1>
          <p className="mt-2 mb-8 text-muted">Öğrencilerin, paketlerin ve programların tek yerde. Öğrencin her şeyi kendi telefonunda görür.</p>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Field label="E-posta">
              {(p) => <Input {...p} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}
            </Field>
            {AUTH_MODE === 'firebase' ? (
              <Field label="Şifre" hint={mode === 'signup' ? 'En az 6 karakter.' : undefined}>
                {(p) => (
                  <Input
                    {...p}
                    type="password"
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                )}
              </Field>
            ) : (
              <p className="rounded-[var(--radius-control)] bg-amber-soft px-3 py-2 text-[13px] text-amber">Geliştirme modu: şifre istenmez.</p>
            )}
            {error ? (
              <p role="alert" className="text-[14px] text-margin">
                {error}
              </p>
            ) : null}
            <Button type="submit" variant="primary" loading={busy}>
              {mode === 'signin' ? 'Giriş yap' : 'Hesap oluştur'}
            </Button>
          </form>
          <button
            type="button"
            className="mt-5 text-[14px] text-ink underline-offset-4 hover:underline"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setError(null);
            }}
          >
            {mode === 'signin' ? 'Hesabın yok mu? Koç hesabı oluştur' : 'Zaten hesabın var mı? Giriş yap'}
          </button>
        </div>
      </section>
    </div>
  );
}
