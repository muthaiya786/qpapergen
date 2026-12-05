import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  ClipboardCheck,
  Database,
  FilePlus2,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { NotificationItem, UserRole } from '../types';

export type NavKey =
  | 'dashboard'
  | 'academic'
  | 'users'
  | 'syllabus'
  | 'questions'
  | 'ai-generator'
  | 'patterns'
  | 'builder'
  | 'papers'
  | 'reviews'
  | 'reports'
  | 'audit'
  | 'settings';

interface NavGroup {
  label: string;
  items: Array<{
    key: NavKey;
    label: string;
    icon: React.FC<{ className?: string }>;
    roles: UserRole[];
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['ADMIN', 'HOD', 'FACULTY'] },
    ],
  },
  {
    label: 'Academic Structure',
    items: [
      { key: 'academic', label: 'Departments & Subjects', icon: Building2, roles: ['ADMIN', 'HOD', 'FACULTY'] },
      { key: 'users', label: 'Users & Allocations', icon: Users, roles: ['ADMIN', 'HOD'] },
    ],
  },
  {
    label: 'Curriculum & Bank',
    items: [
      { key: 'syllabus', label: 'Syllabus Management', icon: BookOpen, roles: ['ADMIN', 'HOD', 'FACULTY'] },
      { key: 'questions', label: 'Question Bank', icon: Database, roles: ['ADMIN', 'HOD', 'FACULTY'] },
      { key: 'ai-generator', label: 'AI Question Generator', icon: Sparkles, roles: ['ADMIN', 'HOD', 'FACULTY'] },
    ],
  },
  {
    label: 'Examinations',
    items: [
      { key: 'patterns', label: 'Exam Patterns', icon: Sliders, roles: ['ADMIN', 'HOD', 'FACULTY'] },
      { key: 'builder', label: 'Paper Builder', icon: FilePlus2, roles: ['ADMIN', 'HOD', 'FACULTY'] },
      { key: 'papers', label: 'Papers, Export & Share', icon: FileText, roles: ['ADMIN', 'HOD', 'FACULTY'] },
      { key: 'reviews', label: 'HOD Review Queue', icon: ClipboardCheck, roles: ['ADMIN', 'HOD'] },
    ],
  },
  {
    label: 'Governance',
    items: [
      { key: 'reports', label: 'Reports & Analytics', icon: BarChart3, roles: ['ADMIN', 'HOD'] },
      { key: 'audit', label: 'Audit Logs', icon: History, roles: ['ADMIN', 'HOD'] },
      { key: 'settings', label: 'Institution Settings', icon: Settings, roles: ['ADMIN', 'HOD', 'FACULTY'] },
    ],
  },
];

interface LayoutProps {
  activeNav: NavKey;
  onSelectNav: (key: NavKey) => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activeNav,
  onSelectNav,
  globalSearch,
  onGlobalSearchChange,
  children,
}) => {
  const {
    dbUser,
    effectiveRole,
    effectiveDepartmentId,
    canSimulateRoles,
    setSimulatedRole,
    departments,
    institution,
    unreadNotifications,
    darkMode,
    toggleDarkMode,
    logout,
    apiFetch,
    refreshContext,
  } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notificationsList, setNotificationsList] = useState<NotificationItem[]>([]);

  const loadNotifications = async () => {
    try {
      const list = await apiFetch<NotificationItem[]>('/api/notifications');
      setNotificationsList(list);
    } catch {
      // ignore transient
    }
  };

  useEffect(() => {
    if (notifOpen) {
      loadNotifications();
    }
  }, [notifOpen]);

  const markRead = async (id: number) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
    await loadNotifications();
    await refreshContext();
  };

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    await loadNotifications();
    await refreshContext();
  };

  const currentNavLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.key === activeNav)?.label || 'Dashboard';

  const currentDept = departments.find((d) => d.id === effectiveDepartmentId);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => onSelectNav('dashboard')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M12 3L2 8l10 5 10-5-10-5z" />
              <path d="M6 10.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-5.5" />
            </svg>
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            ExamCraft
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((i) => i.roles.includes(effectiveRole));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label}>
              <div className="px-3 mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 dark:text-slate-500">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeNav === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        onSelectNav(item.key);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
        <div className="font-medium text-slate-700 dark:text-slate-300 truncate">
          {institution?.shortName || 'Institution'}
        </div>
        <div className="truncate mt-0.5">
          {effectiveRole} {currentDept ? `· ${currentDept.code}` : ''}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 no-print sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="hidden sm:flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">
              <button
                type="button"
                onClick={() => onSelectNav('dashboard')}
                className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium cursor-pointer"
              >
                Dashboard
              </button>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[200px]">
                {currentNavLabel}
              </span>
            </div>

            <div className="relative hidden md:block ml-3">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Filter subjects, questions, papers..."
                className="pl-9 pr-3 py-1.5 w-64 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {canSimulateRoles && (
              <div className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                <Shield className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">Role View:</span>
                <select
                  aria-label="Switch active role view"
                  value={effectiveRole}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    const firstDept = departments[0]?.id ?? null;
                    setSimulatedRole(nextRole, nextRole === 'ADMIN' ? null : firstDept);
                    onSelectNav('dashboard');
                  }}
                  className="bg-transparent font-semibold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
                >
                  <option value="ADMIN">Admin</option>
                  <option value="HOD">HOD ({departments[0]?.code || 'Dept'})</option>
                  <option value="FACULTY">Faculty</option>
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={toggleDarkMode}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle theme"
              title="Toggle light/dark mode"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</span>
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notificationsList.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">No notifications yet.</div>
                    ) : (
                      notificationsList.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3.5 text-xs ${n.isRead ? 'opacity-70' : 'bg-indigo-50/40 dark:bg-indigo-950/20'}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">{n.title}</span>
                            {!n.isRead && (
                              <button
                                type="button"
                                onClick={() => markRead(n.id)}
                                className="text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                          <p className="mt-1 text-slate-600 dark:text-slate-400">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile & Sign Out */}
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onSelectNav('settings')}
                className="flex items-center gap-2 text-left cursor-pointer"
              >
                {dbUser?.avatarUrl ? (
                  <img
                    src={dbUser.avatarUrl}
                    alt={dbUser.fullName}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-xs font-bold">
                    {(dbUser?.fullName || dbUser?.email || 'U').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="hidden md:block">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate max-w-[130px]">
                    {dbUser?.fullName || 'User'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {effectiveRole}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={logout}
                className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
