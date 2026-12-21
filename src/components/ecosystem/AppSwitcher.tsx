import { Activity, ExternalLink, Layers, Sparkles } from 'lucide-react';
import { useEcosystem } from '../../context/EcosystemContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { EcosystemAppId } from '../../types/ecosystem';

interface AppSwitcherProps {
  onOpenEcosystem: () => void;
}

const APP_META: Record<
  EcosystemAppId,
  {
    shortLabel: string;
    icon: typeof Sparkles;
    accentText: string;
    activeBg: string;
    dotOnline: string;
  }
> = {
  nexus: {
    shortLabel: 'NEXUS',
    icon: Sparkles,
    accentText: 'text-cyan-600 dark:text-cyan-400',
    activeBg: 'bg-cyan-50 dark:bg-cyan-500/12 border-cyan-200 dark:border-cyan-500/30',
    dotOnline: 'bg-cyan-500',
  },
  forge: {
    shortLabel: 'FORGE',
    icon: Layers,
    accentText: 'text-amber-600 dark:text-amber-400',
    activeBg: 'bg-amber-50 dark:bg-amber-500/12 border-amber-200 dark:border-amber-500/30',
    dotOnline: 'bg-amber-500',
  },
  athletix: {
    shortLabel: 'ATHLETIX',
    icon: Activity,
    accentText: 'text-emerald-600 dark:text-emerald-400',
    activeBg: 'bg-emerald-50 dark:bg-emerald-500/12 border-emerald-200 dark:border-emerald-500/30',
    dotOnline: 'bg-emerald-500',
  },
};

export function AppSwitcher({ onOpenEcosystem }: AppSwitcherProps) {
  const { apps } = useEcosystem();
  const { t } = useWorkspace();

  const order: EcosystemAppId[] = ['nexus', 'forge', 'athletix'];

  return (
    <div className="px-3 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800/90 shrink-0">
      <div className="flex items-center justify-between px-1 mb-1.5">
        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
          {t.ecosystem.switcherLabel}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1">
        {order.map((appId) => {
          const meta = APP_META[appId];
          const Icon = meta.icon;
          const cfg = apps[appId];
          const isCurrent = appId === 'nexus';
          const hasValidUrl = !isCurrent && Boolean(cfg?.appUrl) && cfg.appUrl.startsWith('https://');
          const statusColor = isCurrent
            ? 'bg-cyan-500'
            : cfg?.lastStatus === 'online'
              ? 'bg-emerald-500'
              : cfg?.lastStatus === 'unreachable'
                ? 'bg-rose-500'
                : cfg?.lastStatus === 'checking'
                  ? 'bg-amber-500'
                  : 'bg-slate-400 dark:bg-slate-600';

          const inner = (
            <>
              <div className="flex items-center justify-center gap-1">
                <Icon className={`h-3.5 w-3.5 shrink-0 ${isCurrent ? meta.accentText : 'text-slate-500 dark:text-slate-400'}`} />
                <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${statusColor}`} />
              </div>
              <span className="text-[10px] font-semibold tracking-tight truncate mt-0.5 flex items-center gap-0.5">
                {meta.shortLabel}
                {hasValidUrl && <ExternalLink className="h-2.5 w-2.5 opacity-60 shrink-0" />}
              </span>
            </>
          );

          if (isCurrent) {
            return (
              <div
                key={appId}
                title={`${cfg.appName} (${t.ecosystem.apps.statuses.online})`}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-md border text-slate-900 dark:text-slate-100 ${meta.activeBg}`}
              >
                {inner}
              </div>
            );
          }

          if (hasValidUrl) {
            return (
              <a
                key={appId}
                href={cfg.appUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={`${cfg.appName} — ${cfg.appUrl}`}
                className="flex flex-col items-center justify-center py-1.5 px-1 rounded-md border border-transparent hover:border-slate-200 dark:hover:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
              >
                {inner}
              </a>
            );
          }

          return (
            <button
              key={appId}
              type="button"
              onClick={onOpenEcosystem}
              title={`${cfg.appName} — ${t.ecosystem.configureUrl}`}
              className="flex flex-col items-center justify-center py-1.5 px-1 rounded-md border border-transparent hover:border-slate-200 dark:hover:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
            >
              {inner}
            </button>
          );
        })}
      </div>
    </div>
  );
}
