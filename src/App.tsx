import { useState } from 'react';
import { Navbar } from './components/Navbar';
import { Wizard } from './components/Wizard';
import { Gallery } from './components/Gallery';
import { ProjectsPage } from './components/ProjectsPage';
import { SettingsPage } from './components/SettingsPage';

export type Page = 'dashboard' | 'projects' | 'settings';

export default function App() {
  const [currentPage, setCurrentPage] = useState<Page>('dashboard');

  return (
    <div className="min-h-screen flex flex-col bg-background-light dark:bg-background-dark text-slate-900 dark:text-slate-100 font-display">
      <Navbar currentPage={currentPage} onNavigate={setCurrentPage} />
      <main className="flex-1 w-full max-w-[1400px] mx-auto p-4 md:p-8">
        {currentPage === 'dashboard' && (
          <div className="flex flex-col lg:flex-row gap-8">
            <Wizard />
            <Gallery />
          </div>
        )}
        {currentPage === 'projects' && <ProjectsPage />}
        {currentPage === 'settings' && <SettingsPage />}
      </main>
    </div>
  );
}
