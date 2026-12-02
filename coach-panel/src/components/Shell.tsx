import { BookOpenText, CalendarCheck2, Library, LogOut, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';

const NAV = [
  { to: '/', label: 'Bugün', icon: CalendarCheck2, end: true },
  { to: '/ogrenciler', label: 'Öğrenciler', icon: Users, end: false },
  { to: '/kutuphane', label: 'Şablonlar ve bloklar', icon: Library, end: false },
  { to: '/aktar', label: 'Defterden aktar', icon: BookOpenText, end: false },
];

export function Shell({ coachName, children }: { coachName: string; children: ReactNode }) {
  const { signOut } = useAuth();
  const queryClient = useQueryClient();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[236px_1fr]">
      <a href="#icerik" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-paper focus:p-2">
        İçeriğe geç
      </a>
      <aside className="flex flex-col border-b border-line bg-desk md:sticky md:top-0 md:h-dvh md:border-r md:border-b-0">
        <div className="flex items-center gap-2.5 px-5 pt-5 pb-4">
          <img src="/favicon.svg" alt="" className="size-8" />
          <div className="leading-tight">
            <div className="font-display text-[21px] font-bold text-ink">Koç Defteri</div>
            <div className="max-w-[150px] truncate text-[13px] text-muted">{coachName}</div>
          </div>
        </div>
        <nav aria-label="Ana menü" className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:overflow-visible">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-[var(--radius-control)] px-3 py-2 text-[15px] whitespace-nowrap transition-colors ${
                  isActive ? 'bg-paper font-semibold text-ink shadow-sm' : 'text-graphite hover:bg-paper/70'
                }`
              }
            >
              <Icon size={18} aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto hidden px-3 pb-5 md:block">
          <button
            type="button"
            onClick={async () => {
              await signOut();
              queryClient.clear();
            }}
            className="flex w-full items-center gap-2.5 rounded-[var(--radius-control)] px-3 py-2 text-[15px] text-muted hover:bg-paper/70 hover:text-ink"
          >
            <LogOut size={18} aria-hidden />
            Çıkış yap
          </button>
        </div>
      </aside>
      <main id="icerik" className="min-w-0 px-4 py-6 md:px-10 md:py-9">
        <div className="mx-auto max-w-[1180px]">{children}</div>
      </main>
    </div>
  );
}

export function PageHeader({ title, meta, actions }: { title: ReactNode; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="truncate">{title}</h1>
        {meta ? <div className="mt-1.5 text-muted">{meta}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}
