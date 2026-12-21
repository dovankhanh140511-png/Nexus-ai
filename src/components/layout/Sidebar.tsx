import {
  BookOpen,
  Compass,
  FileSearch,
  FolderKanban,
  LayoutDashboard,
  Network,
  Scale,
  Settings,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useEcosystem } from '../../context/EcosystemContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { ModuleId } from '../../types/nexus';
import { AppSwitcher } from '../ecosystem/AppSwitcher';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenSettings: (tab: 'settings' | 'ai' | 'trash') => void;
}

export function Sidebar({ mobileOpen, onCloseMobile, onOpenSettings }: SidebarProps) {
  const { activeModule, navigateToItem, t, trashItems } = useWorkspace();
  const { pendingInboxCount } = useEcosystem();

  const navItems: Array<{ id: ModuleId; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'research', label: t.nav.research, icon: Compass },
    { id: 'compare', label: t.nav.compare, icon: SlidersHorizontal },
    { id: 'documents', label: t.nav.documents, icon: FileSearch },
    { id: 'decision', label: t.nav.decision, icon: Scale },
    { id: 'knowledge', label: t.nav.knowledge, icon: BookOpen },
    { id: 'projects', label: t.nav.projects, icon: FolderKanban },
    { id: 'ecosystem', label: t.nav.ecosystem, icon: Network, badge: pendingInboxCount },
  ];

  const handleNav = (id: ModuleId) => {
    navigateToItem(id, null);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800/90 select-none">
      {/* Brand Zone */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/90 shrink-0">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none"
        >
          <div className="h-7 w-7 rounded-md bg-cyan-600 dark:bg-cyan-500 flex items-center justify-center text-white dark:text-slate-950 font-display font-bold text-sm tracking-tight">
            N
          </div>
          <span className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            {t.brand}
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Unified Ecosystem App Switcher */}
      <AppSwitcher onOpenEcosystem={() => handleNav('ecosystem')} />

      {/* Primary Module Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                active
                  ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/12 dark:text-cyan-300'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-cyan-600 dark:text-cyan-400' : ''}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-cyan-600 text-white shrink-0">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Actions */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800/90 space-y-1 shrink-0">
        <button
          type="button"
          onClick={() => {
            onOpenSettings('trash');
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/60 transition-colors"
        >
          <span className="flex items-center gap-3">
            <Trash2 className="h-4 w-4 shrink-0" />
            <span>{t.header.trashBin}</span>
          </span>
          {trashItems.length > 0 && (
            <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
              {trashItems.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenSettings('settings');
            onCloseMobile();
          }}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/60 transition-colors"
        >
          <Settings className="h-4 w-4 shrink-0" />
          <span className="truncate">{t.header.settingsAndBackup}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="no-print hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
