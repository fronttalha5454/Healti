/**
 * FitLive girişi: e-posta + şifre (Firebase Auth). Firebase gerektiğinde yüklenir.
 * Geliştirme/E2E: VITE_AUTH_MODE=dev (sunucuda AUTH_MODE=dev gerekir).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const DEV = import.meta.env.VITE_AUTH_MODE === 'dev';
const DEV_KEY = 'fitlive:dev-email';

type Status = 'loading' | 'signedOut' | 'signedIn';
interface AuthState {
  status: Status;
  email: string | null;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string, name: string): Promise<void>;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);
let currentToken: () => Promise<string | null> = async () => null;
export const getToken = () => currentToken();

async function firebase() {
  const [{ initializeApp, getApps, getApp }, mod] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };
  if (!config.apiKey || !config.projectId) throw new Error('Uygulama yapılandırması eksik (Firebase).');
  const app = getApps().length ? getApp() : initializeApp(config);
  return { auth: mod.getAuth(app), mod };
}

const ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'E-posta ya da şifre hatalı.',
  'auth/wrong-password': 'E-posta ya da şifre hatalı.',
  'auth/user-not-found': 'Bu e-postayla kayıtlı hesap yok.',
  'auth/email-already-in-use': 'Bu e-postayla zaten bir hesap var. Giriş yap.',
  'auth/weak-password': 'Şifre en az 6 karakter olmalı.',
  'auth/invalid-email': 'E-posta adresi geçersiz.',
  'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.',
  'auth/network-request-failed': 'İnternet bağlantısı yok gibi görünüyor.',
};
const message = (err: unknown) => ERRORS[(err as { code?: string })?.code ?? ''] ?? (err instanceof Error ? err.message : 'Giriş yapılamadı.');
const devUid = (email: string) => email.toLowerCase().replace(/[^a-z0-9.-]/g, '_').slice(0, 100);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    if (DEV) {
      currentToken = async () => {
        const e = localStorage.getItem(DEV_KEY);
        return e ? `dev:${devUid(e)}:${e}` : null;
      };
      const saved = localStorage.getItem(DEV_KEY);
      setEmail(saved);
      setStatus(saved ? 'signedIn' : 'signedOut');
      return;
    }
    let unsub = () => {};
    let cancelled = false;
    firebase()
      .then(({ auth, mod }) => {
        if (cancelled) return;
        currentToken = async () => (auth.currentUser ? auth.currentUser.getIdToken() : null);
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
    if (DEV) {
      localStorage.setItem(DEV_KEY, mail.trim());
      setEmail(mail.trim());
      setStatus('signedIn');
      return;
    }
    try {
      const { auth, mod } = await firebase();
      await mod.signInWithEmailAndPassword(auth, mail.trim(), password);
    } catch (err) {
      throw new Error(message(err));
    }
  }, []);

  const signUp = useCallback(
    async (mail: string, password: string, name: string) => {
      if (DEV) return signIn(mail, password);
      try {
        const { auth, mod } = await firebase();
        const cred = await mod.createUserWithEmailAndPassword(auth, mail.trim(), password);
        if (name.trim()) await mod.updateProfile(cred.user, { displayName: name.trim() });
      } catch (err) {
        throw new Error(message(err));
      }
    },
    [signIn],
  );

  const signOut = useCallback(async () => {
    if (DEV) {
      localStorage.removeItem(DEV_KEY);
      setEmail(null);
      setStatus('signedOut');
      return;
    }
    const { auth, mod } = await firebase();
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
