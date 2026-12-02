import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Shell } from './components/Shell';
import { ErrorNote, Spinner } from './components/ui/Feedback';
import { CoachRegisterPage } from './features/auth/CoachRegisterPage';
import { LoginPage } from './features/auth/LoginPage';
import { useAuth } from './lib/auth';
import { useMe } from './lib/queries';

const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage'));
const StudentsPage = lazy(() => import('./features/students/StudentsPage'));
const StudentPage = lazy(() => import('./features/students/StudentPage'));
const ProgramEditorPage = lazy(() => import('./features/programs/ProgramEditorPage'));
const LibraryPage = lazy(() => import('./features/library/LibraryPage'));
const ImportPage = lazy(() => import('./features/import/ImportPage'));

export function App() {
  const { status } = useAuth();
  const me = useMe(status === 'signedIn');

  if (status === 'loading') return <FullPage><Spinner /></FullPage>;
  if (status === 'signedOut') return <LoginPage />;
  if (me.isPending) return <FullPage><Spinner label="Hesabın açılıyor" /></FullPage>;
  if (me.isError) return <FullPage><ErrorNote error={me.error} onRetry={() => me.refetch()} /></FullPage>;
  if (me.data.user.role !== 'coach') return <CoachRegisterPage me={me.data} />;

  return (
    <Shell coachName={me.data.user.displayName ?? me.data.user.email ?? 'Koç'}>
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/ogrenciler" element={<StudentsPage />} />
          <Route path="/ogrenciler/:id" element={<StudentPage />} />
          <Route path="/programlar/:id" element={<ProgramEditorPage />} />
          <Route path="/kutuphane" element={<LibraryPage />} />
          <Route path="/aktar" element={<ImportPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Shell>
  );
}

function FullPage({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">{children}</div>;
}
