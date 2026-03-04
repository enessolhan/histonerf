import React from 'react';
import {
  Microscope,
  Bell
} from 'lucide-react';
import type { Page } from '../App';

interface NavbarProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
}

export const Navbar = ({ currentPage, onNavigate }: NavbarProps) => {
  const navItems: { label: string; page: Page }[] = [
    { label: 'Dashboard', page: 'dashboard' },
    { label: 'Projects', page: 'projects' },
    { label: 'Settings', page: 'settings' },
  ];

  return (
    <header className="bg-surface-light dark:bg-surface-dark border-b border-border-light dark:border-border-dark px-6 py-4 flex items-center justify-between sticky top-0 z-10">
      <div className="flex items-center gap-3 cursor-pointer" onClick={() => onNavigate('dashboard')}>
        <Microscope className="text-primary w-8 h-8" />
        <h2 className="text-xl font-bold tracking-tight">HistoNeRF</h2>
      </div>
      <div className="flex items-center gap-6">
        <nav className="hidden md:flex items-center gap-6">
          {navItems.map(({ label, page }) => (
            <button
              key={page}
              onClick={() => onNavigate(page)}
              className={`text-sm font-medium py-1 transition-colors cursor-pointer ${currentPage === page
                  ? 'text-primary border-b-2 border-primary'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 border-b-2 border-transparent'
                }`}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="h-8 w-px bg-border-light dark:bg-border-dark hidden md:block"></div>
        <button className="relative rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 p-2 transition-colors">
          <Bell className="text-slate-600 dark:text-slate-300 w-6 h-6" />
          <span className="absolute top-2 right-2 size-2 bg-primary rounded-full"></span>
        </button>
        <div
          className="bg-center bg-no-repeat aspect-square bg-cover rounded-full size-10 border-2 border-border-light dark:border-border-dark cursor-pointer"
          style={{ backgroundImage: 'url("https://lh3.googleusercontent.com/aida-public/AB6AXuCl6T2XUY-QR0bpl53oWRHpn31XX-wZo9HRA4MLBBrVGj5xOsFiAZfXkGf6xBiLY0ajhiV989kHVCxJyR7AEXr37eoMU8AnSSVeseMMp8iitinYirqFUPzEtutrdvrUJOvL4BbN04DL1fdrVjXy_B-X54t-hX3NeaMY1ZG0TrRb8TLyp0bD3InsQvlar8iTgM_JFoggZqhfy5HdGj4LR57ehMlTExOywkRsFVTxeGRJ2fy2Jw5C2dHygBF9dPVRIkXbh-6a1Zq_q_Y")' }}
          title="User profile"
        ></div>
      </div>
    </header>
  );
};
