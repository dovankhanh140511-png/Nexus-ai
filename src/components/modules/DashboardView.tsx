import {
  ArrowUpRight,
  BookOpen,
  Compass,
  FileSearch,
  FolderKanban,
  Plus,
  Scale,
  SlidersHorizontal,
} from 'lucide-react';
import { useMemo } from 'react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { ModuleId } from '../../types/nexus';

export function DashboardView() {
  const {
    t,
    loadingData,
    projects,
    researchReports,
    comparisons,
    documents,
    decisions,
    knowledgeItems,
    usageLogs,
    navigateToItem,
  } = useWorkspace();

  const stats = [
    { label: t.dashboard.stats.reports, value: researchReports.length, mod: 'research' as ModuleId },
    { label: t.dashboard.stats.comparisons, value: comparisons.length, mod: 'compare' as ModuleId },
    { label: t.dashboard.stats.documents, value: documents.length, mod: 'documents' as ModuleId },
    { label: t.dashboard.stats.decisions, value: decisions.length, mod: 'decision' as ModuleId },
    { label: t.dashboard.stats.knowledge, value: knowledgeItems.length, mod: 'knowledge' as ModuleId },
    { label: t.dashboard.stats.aiCalls, value: usageLogs.length, mod: 'dashboard' as ModuleId },
  ];

  const moduleUsageData = useMemo(() => {
    const modules: Array<{ id: ModuleId; label: string }> = [
      { id: 'research', label: t.nav.research },
      { id: 'compare', label: t.nav.compare },
      { id: 'documents', label: t.nav.documents },
      { id: 'decision', label: t.nav.decision },
      { id: 'knowledge', label: t.nav.knowledge },
      { id: 'projects', label: t.nav.projects },
    ];
    const counts = modules.map((m) => ({
      ...m,
      count: usageLogs.filter((l) => l.module === m.id).length,
    }));
    const maxCount = Math.max(1, ...counts.map((c) => c.count));
    return { counts, maxCount };
  }, [usageLogs, t]);

  const recentHistory = useMemo(() => {
    const items: Array<{ id: string; module: ModuleId; moduleLabel: string; title: string; date: string }> = [
      ...researchReports.map((r) => ({
        id: r.id,
        module: 'research' as ModuleId,
        moduleLabel: t.nav.research,
        title: r.topic,
        date: r.updatedAt,
      })),
      ...comparisons.map((c) => ({
        id: c.id,
        module: 'compare' as ModuleId,
        moduleLabel: t.nav.compare,
        title: c.title,
        date: c.updatedAt,
      })),
      ...documents.map((d) => ({
        id: d.id,
        module: 'documents' as ModuleId,
        moduleLabel: t.nav.documents,
        title: d.fileName,
        date: d.updatedAt,
      })),
      ...decisions.map((d) => ({
        id: d.id,
        module: 'decision' as ModuleId,
        moduleLabel: t.nav.decision,
        title: d.problem,
        date: d.updatedAt,
      })),
      ...knowledgeItems.map((k) => ({
        id: k.id,
        module: 'knowledge' as ModuleId,
        moduleLabel: t.nav.knowledge,
        title: k.title,
        date: k.updatedAt,
      })),
    ];

    return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  }, [researchReports, comparisons, documents, decisions, knowledgeItems, t]);

  const quickTools: Array<{ id: ModuleId; label: string; icon: typeof Compass }> = [
    { id: 'research', label: t.nav.research, icon: Compass },
    { id: 'compare', label: t.nav.compare, icon: SlidersHorizontal },
    { id: 'documents', label: t.nav.documents, icon: FileSearch },
    { id: 'decision', label: t.nav.decision, icon: Scale },
    { id: 'knowledge', label: t.nav.knowledge, icon: BookOpen },
    { id: 'projects', label: t.nav.projects, icon: FolderKanban },
  ];

  if (loadingData) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-16 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
          <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Intro */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.dashboard.title}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.dashboard.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => navigateToItem('research', null)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>{t.dashboard.startResearch}</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {stats.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => navigateToItem(s.mod, null)}
            className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] hover:border-cyan-500/60 dark:hover:border-cyan-500/50 transition-colors"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">{s.label}</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {s.value}
            </p>
          </button>
        ))}
      </div>

      {/* Quick Launch Grid */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3.5">
          {t.dashboard.quickLaunch}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {quickTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => navigateToItem(tool.id, null)}
                className="flex items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-cyan-500/60 dark:hover:border-cyan-500/50 bg-slate-50/70 dark:bg-slate-900/60 text-left transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {tool.label}
                  </span>
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Two-Column Grid: Recent Projects + AI Usage Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Projects */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.dashboard.recentProjects}
            </h3>
            <button
              type="button"
              onClick={() => navigateToItem('projects', null)}
              className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
            >
              {t.common.all}
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs">{t.dashboard.noProjects}</p>
              <button
                type="button"
                onClick={() => navigateToItem('projects', null)}
                className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t.dashboard.createFirstProject}</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {projects.slice(0, 5).map((p) => {
                const doneTasks = p.tasks.filter((tk) => tk.status === 'done').length;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => navigateToItem('projects', p.id)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 -mx-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{p.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {t.projects.status[p.status]} ·{' '}
                        <span className="font-mono tabular-nums">
                          {doneTasks}/{p.tasks.length}
                        </span>
                      </p>
                    </div>
                    <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                      {new Date(p.updatedAt).toLocaleDateString()}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* AI Usage Bar Chart */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.dashboard.usageChart}
            </h3>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {usageLogs.length} total
            </span>
          </div>

          <div className="space-y-3 flex-1 justify-center flex flex-col">
            {moduleUsageData.counts.map((row) => {
              const pct = Math.round((row.count / moduleUsageData.maxCount) * 100);
              return (
                <div key={row.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 dark:text-slate-300 truncate">{row.label}</span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {row.count}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-cyan-600 dark:bg-cyan-500 transition-all duration-300"
                      style={{ width: `${row.count > 0 ? Math.max(6, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Recent Research & Activity Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3.5">
          {t.dashboard.recentHistory}
        </h3>

        {recentHistory.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t.dashboard.noHistory}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">{t.nav.dashboard}</th>
                  <th className="py-2.5 px-4 font-medium">Module</th>
                  <th className="py-2.5 pl-4 font-medium text-right">{t.common.updatedAt}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {recentHistory.map((item) => (
                  <tr
                    key={`${item.module}-${item.id}`}
                    onClick={() => navigateToItem(item.module, item.id)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100 max-w-md truncate">
                      {item.title}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {item.moduleLabel}
                    </td>
                    <td className="py-2.5 pl-4 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 text-right whitespace-nowrap">
                      {new Date(item.date).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
