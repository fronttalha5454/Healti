import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { MeResponse } from '@contract';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { keys } from '@/lib/queries';

/** Signed in, but not a coach yet: ask for the coach signup code. */
export function CoachRegisterPage({ me }: { me: MeResponse }) {
  const queryClient = useQueryClient();
  const { signOut } = useAuth();
  const [displayName, setDisplayName] = useState(me.user.displayName ?? '');
  const [signupCode, setSignupCode] = useState('');
  const register = useMutation({
    mutationFn: () => post<MeResponse>('/coach/register', { displayName, signupCode }),
    onSuccess: (data) => queryClient.setQueryData(keys.me, data),
  });

  if (me.user.role === 'student') {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
        <h1>Bu bir öğrenci hesabı</h1>
        <p className="text-muted">
          {me.user.email} hesabı bir koça öğrenci olarak bağlı. Koç paneline girmek için ayrı bir e-postayla koç hesabı oluştur.
        </p>
        <Button onClick={() => signOut()}>Çıkış yap</Button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <h1>Koç hesabını aç</h1>
      <p className="mt-2 mb-7 text-muted">Öğrencilerin seni bu adla görecek. Kayıt kodu, paneli kuran kişide.</p>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          register.mutate();
        }}
      >
        <Field label="Adın">
          {(p) => <Input {...p} required maxLength={80} value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Örn. Emre Hoca" />}
        </Field>
        <Field label="Koç kayıt kodu" error={register.error?.message}>
          {(p) => <Input {...p} required value={signupCode} onChange={(e) => setSignupCode(e.target.value)} autoComplete="off" />}
        </Field>
        <Button type="submit" variant="primary" loading={register.isPending}>
          Koç hesabını aç
        </Button>
        <Button variant="ghost" onClick={() => signOut()}>
          Başka hesapla gir
        </Button>
      </form>
    </div>
  );
}
