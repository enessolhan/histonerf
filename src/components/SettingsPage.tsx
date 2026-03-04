import React, { useState } from 'react';
import { User, Bell as BellIcon, Moon, Sun, Globe, Shield, Save, Check } from 'lucide-react';

export const SettingsPage = () => {
    const [saved, setSaved] = useState(false);
    const [darkMode, setDarkMode] = useState(false);
    const [notifications, setNotifications] = useState(true);
    const [defaultIterations, setDefaultIterations] = useState('50000');
    const [defaultResolution, setDefaultResolution] = useState('256 x 256 x 256');
    const [language, setLanguage] = useState('en');

    const handleSave = () => {
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
    };

    return (
        <div className="flex flex-col gap-6 max-w-3xl">
            <div>
                <h1 className="text-3xl font-bold tracking-tight mb-1">Settings</h1>
                <p className="text-slate-500 dark:text-slate-400 text-sm">Manage your account and application preferences.</p>
            </div>

            {/* Profile Section */}
            <div className="bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl p-6 shadow-sm">
                <div className="flex items-center gap-3 mb-5">
                    <User className="w-5 h-5 text-primary" />
                    <h2 className="text-lg font-bold">Profile</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Full Name</span>
                        <input
                            type="text"
                            placeholder="Enter your name"
                            className="w-full rounded-lg bg-slate-50 dark:bg-[#151e28] border border-border-light dark:border-border-dark text-slate-900 dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary px-4 py-2.5 text-sm outline-none transition-all"
                        />
                    </label>
                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Email</span>
                        <input
                            type="email"
                            placeholder="Enter your email"
                            className="w-full rounded-lg bg-slate-50 dark:bg-[#151e28] border border-border-light dark:border-border-dark text-slate-900 dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary px-4 py-2.5 text-sm outline-none transition-all"
                        />
                    </label>
                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Institution</span>
                        <input
                            type="text"
                            placeholder="Enter your institution"
                            className="w-full rounded-lg bg-slate-50 dark:bg-[#151e28] border border-border-light dark:border-border-dark text-slate-900 dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary px-4 py-2.5 text-sm outline-none transition-all"
                        />
                    </label>
                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Role</span>
                        <select className="w-full rounded-lg bg-slate-50 dark:bg-[#151e28] border border-border-light dark:border-border-dark text-slate-900 dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary px-4 py-2.5 text-sm outline-none transition-all appearance-none">
                            <option value="">Select a role</option>
                            <option>Researcher</option>
                            <option>Lab Technician</option>
                            <option>Administrator</option>
                        </select>
                    </label>
                </div>
            </div>

            {/* Reconstruction Defaults */}
            <div className="bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl p-6 shadow-sm">
                <div className="flex items-center gap-3 mb-5">
                    <Shield className="w-5 h-5 text-primary" />
                    <h2 className="text-lg font-bold">Reconstruction Defaults</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Default Training Iterations</span>
                        <input
                            type="number"
                            value={defaultIterations}
                            onChange={(e) => setDefaultIterations(e.target.value)}
                            className="w-full rounded-lg bg-slate-50 dark:bg-[#151e28] border border-border-light dark:border-border-dark text-slate-900 dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary px-4 py-2.5 text-sm outline-none transition-all"
                        />
                    </label>
                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Default Voxel Resolution</span>
                        <select
                            value={defaultResolution}
                            onChange={(e) => setDefaultResolution(e.target.value)}
                            className="w-full rounded-lg bg-slate-50 dark:bg-[#151e28] border border-border-light dark:border-border-dark text-slate-900 dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary px-4 py-2.5 text-sm outline-none transition-all appearance-none"
                        >
                            <option>256 x 256 x 256</option>
                            <option>512 x 512 x 512</option>
                            <option>1024 x 1024 x 1024</option>
                        </select>
                    </label>
                </div>
            </div>

            {/* Preferences */}
            <div className="bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl p-6 shadow-sm">
                <div className="flex items-center gap-3 mb-5">
                    <Globe className="w-5 h-5 text-primary" />
                    <h2 className="text-lg font-bold">Preferences</h2>
                </div>
                <div className="flex flex-col gap-5">
                    <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                            {darkMode ? <Moon className="w-5 h-5 text-slate-400 shrink-0" /> : <Sun className="w-5 h-5 text-amber-500 shrink-0" />}
                            <div>
                                <p className="text-sm font-semibold">Dark Mode</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">Toggle dark theme for the interface</p>
                            </div>
                        </div>
                        <button
                            onClick={() => setDarkMode(!darkMode)}
                            className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${darkMode ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-600'}`}
                        >
                            <span className={`absolute top-0.5 left-0.5 w-6 h-6 bg-white rounded-full shadow-sm transition-transform ${darkMode ? 'translate-x-5' : 'translate-x-0'}`} />
                        </button>
                    </div>
                    <div className="h-px bg-border-light dark:bg-border-dark" />
                    <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                            <BellIcon className="w-5 h-5 text-slate-400 shrink-0" />
                            <div>
                                <p className="text-sm font-semibold">Notifications</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">Receive alerts when reconstructions complete</p>
                            </div>
                        </div>
                        <button
                            onClick={() => setNotifications(!notifications)}
                            className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${notifications ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-600'}`}
                        >
                            <span className={`absolute top-0.5 left-0.5 w-6 h-6 bg-white rounded-full shadow-sm transition-transform ${notifications ? 'translate-x-5' : 'translate-x-0'}`} />
                        </button>
                    </div>
                    <div className="h-px bg-border-light dark:bg-border-dark" />
                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Language</span>
                        <select
                            value={language}
                            onChange={(e) => setLanguage(e.target.value)}
                            className="w-full max-w-xs rounded-lg bg-slate-50 dark:bg-[#151e28] border border-border-light dark:border-border-dark text-slate-900 dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary px-4 py-2.5 text-sm outline-none transition-all appearance-none"
                        >
                            <option value="en">English</option>
                            <option value="tr">Türkçe</option>
                            <option value="de">Deutsch</option>
                        </select>
                    </label>
                </div>
            </div>

            {/* Save Button */}
            <button
                onClick={handleSave}
                className={`w-full sm:w-auto self-end px-6 py-3 font-bold rounded-lg text-sm transition-all flex items-center gap-2 cursor-pointer shadow-sm ${saved
                    ? 'bg-green-500 hover:bg-green-600 text-white shadow-green-500/30'
                    : 'bg-primary hover:bg-blue-600 text-white shadow-primary/30'
                    }`}
            >
                {saved ? <Check className="w-5 h-5" /> : <Save className="w-5 h-5" />}
                {saved ? 'Saved!' : 'Save Changes'}
            </button>
        </div>
    );
};
