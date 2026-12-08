/**
 * Koç girişi. Üretimde Firebase Auth (APK ile aynı proje); yerel geliştirme ve
 * E2E için VITE_AUTH_MODE=dev (sunucuda AUTH_MODE=dev gerekir).
 * Firebase yalnızca gerektiğinde yüklenir (bundle ayrı parça).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { configureApi } from './api';

export const AUTH_MODE: 'dev' | 'firebase' = import.meta.env.VITE_AUTH_MODE === 'dev' ? 'dev' : 'firebase';
const DEV_KEY = 'koc-defteri:dev-email';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthState {
  status: Status;
  email: string | null;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

async function firebaseAuth() {
  const [{ initializeApp, getApps, getApp }, authMod] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };
  if (!config.apiKey || !config.projectId) throw new Error('Firebase yapılandırması eksik (VITE_FIREBASE_*).');
  const app = getApps().length ? getApp() : initializeApp(config);
  return { auth: authMod.getAuth(app), mod: authMod };
}

const FIREBASE_ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'E-posta ya da şifre hatalı.',
  'auth/wrong-password': 'E-posta ya da şifre hatalı.',
  'auth/user-not-found': 'Bu e-postayla kayıtlı hesap yok.',
  'auth/email-already-in-use': 'Bu e-postayla zaten bir hesap var. Giriş yap.',
  'auth/weak-password': 'Şifre en az 6 karakter olmalı.',
  'auth/invalid-email': 'E-posta adresi geçersiz.',
  'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.',
  'auth/network-request-failed': 'İnternet bağlantısı yok gibi görünüyor.',
};

function authMessage(err: unknown): string {
  const code = (err as { code?: string })?.code;
  return (code && FIREBASE_ERRORS[code]) || (err instanceof Error ? err.message : 'Giriş yapılamadı.');
}

const devUid = (email: string) => email.toLowerCase().replace(/[^a-z0-9.-]/g, '_').slice(0, 100);

/**
 * Öğrenci için Firebase hesabı açar ve hesabın ID token'ını döndürür.
 * Koçun kendi oturumu bozulmasın diye ikinci bir Firebase uygulaması kullanılır.
 */
export async function createStudentAccount(email: string, password: string): Promise<string> {
  const mail = email.trim();
  if (AUTH_MODE === 'dev') return `dev:${mail.toLowerCase().replace(/[^a-z0-9.-]/g, '_').slice(0, 100)}:${mail}`;
  const [{ initializeApp, getApps, getApp }, mod] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };
  const app = getApps().some((a) => a.name === 'student-create') ? getApp('student-create') : initializeApp(config, 'student-create');
  const auth = mod.getAuth(app);
  try {
    const cred = await mod.createUserWithEmailAndPassword(auth, mail, password);
    return await cred.user.getIdToken();
  } catch (err) {
    throw new Error(FIREBASE_ERRORS[(err as { code?: string })?.code ?? ''] ?? (err instanceof Error ? err.message : 'Hesap açılamadı.'));
  } finally {
    await mod.signOut(auth).catch(() => {});
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    if (AUTH_MODE === 'dev') {
      const saved = localStorage.getItem(DEV_KEY);
      configureApi({
        getToken: async () => {
          const e = localStorage.getItem(DEV_KEY);
          return e ? `dev:${devUid(e)}:${e}` : null;
        },
        onUnauthenticated: () => {},
      });
      setEmail(saved);
      setStatus(saved ? 'signedIn' : 'signedOut');
      return;
    }
    let unsub = () => {};
    let cancelled = false;
    firebaseAuth()
      .then(({ auth, mod }) => {
        if (cancelled) return;
        configureApi({ getToken: async () => (auth.currentUser ? auth.currentUser.getIdToken() : null), onUnauthenticated: () => {} });
        unsub = mod.onAuthStateChanged(auth, (user) => {
          setEmail(user?.email ?? null);
          setStatus(user ? 'signedIn' : 'signedOut');
        });
      })
      .catch((err) => {
        console.error(err);
        setStatus('signedOut');
      });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const signIn = useCallback(async (mail: string, password: string) => {
    if (AUTH_MODE === 'dev') {
      localStorage.setItem(DEV_KEY, mail.trim());
      setEmail(mail.trim());
      setStatus('signedIn');
      return;
    }
    try {
      const { auth, mod } = await firebaseAuth();
      await mod.signInWithEmailAndPassword(auth, mail.trim(), password);
    } catch (err) {
      throw new Error(authMessage(err));
    }
  }, []);

  const signUp = useCallback(
    async (mail: string, password: string) => {
      if (AUTH_MODE === 'dev') return signIn(mail, password);
      try {
        const { auth, mod } = await firebaseAuth();
        await mod.createUserWithEmailAndPassword(auth, mail.trim(), password);
      } catch (err) {
        throw new Error(authMessage(err));
      }
    },
    [signIn],
  );

  const signOut = useCallback(async () => {
    if (AUTH_MODE === 'dev') {
      localStorage.removeItem(DEV_KEY);
      setEmail(null);
      setStatus('signedOut');
      return;
    }
    const { auth, mod } = await firebaseAuth();
    await mod.signOut(auth);
  }, []);

  const value = useMemo(() => ({ status, email, signIn, signUp, signOut }), [status, email, signIn, signUp, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
