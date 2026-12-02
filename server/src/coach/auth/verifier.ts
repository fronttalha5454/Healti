/**
 * ID token verification. Production: Firebase Auth (same project as the APK).
 * Development/E2E: `AUTH_MODE=dev` accepts "dev:<uid>:<email>" tokens — refused
 * when NODE_ENV=production so it can never ship by accident.
 */
export interface VerifiedToken {
  uid: string;
  email: string | null;
  name: string | null;
}

export interface TokenVerifier {
  kind: 'dev' | 'firebase';
  verify(token: string): Promise<VerifiedToken>;
}

export function createDevVerifier(): TokenVerifier {
  return {
    kind: 'dev',
    async verify(token) {
      const m = /^dev:([\w.-]{1,128})(?::([^:\s]{3,254}))?$/.exec(token);
      if (!m) throw new Error('invalid dev token');
      return { uid: m[1], email: m[2] ?? null, name: null };
    },
  };
}

export function createFirebaseVerifier(projectId: string): TokenVerifier {
  let authPromise: Promise<import('firebase-admin/auth').Auth> | null = null;
  const getAuthClient = () => {
    authPromise ??= (async () => {
      const [{ initializeApp, getApps }, { getAuth }] = await Promise.all([
        import('firebase-admin/app'),
        import('firebase-admin/auth'),
      ]);
      // Named app: the push server keeps using the default app.
      const app = getApps().find((a) => a.name === 'coach-auth') ?? initializeApp({ projectId }, 'coach-auth');
      return getAuth(app);
    })();
    return authPromise;
  };
  return {
    kind: 'firebase',
    async verify(token) {
      const decoded = await (await getAuthClient()).verifyIdToken(token);
      return { uid: decoded.uid, email: decoded.email ?? null, name: (decoded.name as string | undefined) ?? null };
    },
  };
}

export function resolveVerifier(env: Record<string, string | undefined>): TokenVerifier | null {
  if (env.AUTH_MODE === 'dev') {
    if (env.NODE_ENV === 'production') {
      throw new Error('AUTH_MODE=dev production ortamında kullanılamaz (NODE_ENV=production).');
    }
    return createDevVerifier();
  }
  if (env.FIREBASE_PROJECT_ID) return createFirebaseVerifier(env.FIREBASE_PROJECT_ID);
  return null;
}
