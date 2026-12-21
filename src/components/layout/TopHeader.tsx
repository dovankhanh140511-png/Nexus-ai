import { Bell, CheckCheck, HardDrive, Menu, Moon, Search, Sun } from 'lucide-react';
import { useState } from 'react';
import { useWorkspace } from '../../context/WorkspaceContext';

interface TopHeaderProps {
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
  onOpenSettings: (tab: 'settings' | 'ai' | 'trash') => void;
}

export function TopHeader({ onOpenMobileMenu, onOpenSearch, onOpenSettings }: TopHeaderProps) {
  const {
    activeModule,
    t,
    language,
    setLanguage,
    theme,
    setTheme,
    health,
    healthLoading,
    routingConfig,
    lastActiveModelId,
    formatModelLabel,
    notifications,
    markAllNotificationsRead,
  } = useWorkspace();

  const [notifOpen, setNotifOpen] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <header className="no-print h-14 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between gap-4">
      {/* Left: Mobile Trigger + Active Workspace Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation"
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Menu className="h-5 w-5" />
        </button>

        <h1 className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate">
          {t.nav[activeModule]}
        </h1>
      </div>

      {/* Center/Right: Global Search + Controls */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex items-center gap-2.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:border-cyan-500/60 dark:hover:border-cyan-500/60 transition-colors text-xs sm:w-64 justify-between"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline truncate">{t.header.searchPlaceholder}</span>
            <span className="sm:hidden">{t.common.search}</span>
          </span>
          <kbd className="hidden md:inline-block font-mono text-[11px] text-slate-400 dark:text-slate-500">
            {t.header.searchShortcut}
          </kbd>
        </button>

        {/* Real AI Health Status / Open AI Router */}
        <button
          type="button"
          onClick={() => onOpenSettings('ai')}
          title={`${t.settings.aiTab}: ${formatModelLabel(lastActiveModelId || routingConfig.primaryModelId)} (${routingConfig.mode.toUpperCase()})`}
          className="hidden md:flex items-center gap-2 h-9 px-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap"
        >
          <span
            className={`h-2 w-2 rounded-full shrink-0 ${
              healthLoading
                ? 'bg-amber-500'
                : health?.aiConfigured
                  ? 'bg-emerald-500'
                  : 'bg-rose-500'
            }`}
          />
          <span>
            {healthLoading
              ? t.header.aiChecking
              : health?.aiConfigured
                ? t.header.aiReady
                : t.header.aiOffline}
          </span>
        </button>

        {/* Language Toggle */}
        <button
          type="button"
          onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
          className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 text-xs font-mono font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          title="Switch Language (VI / EN)"
        >
          {language.toUpperCase()}
        </button>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          aria-label="Toggle Light/Dark Mode"
          className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Notifications Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            aria-label={t.header.notifications}
            className="relative h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-cyan-600 text-white font-mono text-[10px] flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl z-50 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {t.header.notifications}
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="inline-flex items-center gap-1 text-xs text-cyan-600 dark:text-cyan-400 hover:underline"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>{t.header.markAllRead}</span>
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {notifications.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                      {t.header.noNotifications}
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className={`p-3 text-xs ${n.read ? 'opacity-70' : 'bg-cyan-50/40 dark:bg-cyan-950/20'}`}>
                        <p className="font-medium text-slate-900 dark:text-slate-100">{n.title}</p>
                        {n.message && <p className="mt-0.5 text-slate-600 dark:text-slate-400">{n.message}</p>}
                        <p className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
                          {new Date(n.createdAt).toLocaleTimeString()}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Local Workspace Account Button */}
        <button
          type="button"
          onClick={() => onOpenSettings('settings')}
          className="h-9 px-2.5 flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700/80 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <HardDrive className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <span className="hidden sm:inline">{t.header.localStorageMode}</span>
        </button>
      </div>
    </header>
  );
}
