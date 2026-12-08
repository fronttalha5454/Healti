import { Dumbbell, History, User } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';

const TABS = [
  { to: '/', label: 'Antrenman', icon: Dumbbell, end: true },
  { to: '/gecmis', label: 'Geçmiş', icon: History, end: false },
  { to: '/profil', label: 'Profil', icon: User, end: false },
];

export function BottomNav() {
  // The workout screen has its own bottom bar ("Antrenmanı bitir").
  if (useLocation().pathname.startsWith('/gun/')) return null;
  return (
    <nav aria-label="Ana menü" className="fixed bottom-0 left-0 right-0 z-nav glass border-t border-border-light safe-bottom">
      <div className="flex items-center justify-around h-16 max-w-lg mx-auto">
        {TABS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `flex flex-col items-center justify-center gap-1 min-w-[72px] py-1.5 ${isActive ? 'text-primary-light' : 'text-text-muted'}`}
          >
            <Icon size={22} aria-hidden />
            <span className="text-[11px] font-medium">{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
