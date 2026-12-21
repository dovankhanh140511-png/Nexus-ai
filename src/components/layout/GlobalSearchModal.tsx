import { BookOpen, Compass, FileSearch, FolderKanban, Scale, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { ModuleId } from '../../types/nexus';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const {
    t,
    projects,
    researchReports,
    comparisons,
    documents,
    decisions,
    knowledgeItems,
    navigateToItem,
  } = useWorkspace();

  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: Array<{
      id: string;
      module: ModuleId;
      moduleLabel: string;
      title: string;
      subtitle: string;
      updatedAt: string;
      icon: typeof Compass;
    }> = [];

    for (const p of projects) {
      if (!q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)) {
        list.push({
          id: p.id,
          module: 'projects',
          moduleLabel: t.nav.projects,
          title: p.name,
          subtitle: p.description || t.projects.status[p.status],
          updatedAt: p.updatedAt,
          icon: FolderKanban,
        });
      }
    }

    for (const r of researchReports) {
      if (!q || r.topic.toLowerCase().includes(q) || r.overview.toLowerCase().includes(q)) {
        list.push({
          id: r.id,
          module: 'research',
          moduleLabel: t.nav.research,
          title: r.topic,
          subtitle: r.overview.slice(0, 110),
          updatedAt: r.updatedAt,
          icon: Compass,
        });
      }
    }

    for (const c of comparisons) {
      if (!q || c.title.toLowerCase().includes(q) || c.subjects.join(' ').toLowerCase().includes(q)) {
        list.push({
          id: c.id,
          module: 'compare',
          moduleLabel: t.nav.compare,
          title: c.title,
          subtitle: c.subjects.join(' · '),
          updatedAt: c.updatedAt,
          icon: SlidersHorizontal,
        });
      }
    }

    for (const d of documents) {
      if (!q || d.fileName.toLowerCase().includes(q) || d.summary.toLowerCase().includes(q)) {
        list.push({
          id: d.id,
          module: 'documents',
          moduleLabel: t.nav.documents,
          title: d.fileName,
          subtitle: d.summary.slice(0, 110),
          updatedAt: d.updatedAt,
          icon: FileSearch,
        });
      }
    }

    for (const dec of decisions) {
      if (!q || dec.problem.toLowerCase().includes(q) || dec.recommendation.chosenOption.toLowerCase().includes(q)) {
        list.push({
          id: dec.id,
          module: 'decision',
          moduleLabel: t.nav.decision,
          title: dec.problem,
          subtitle: dec.recommendation.chosenOption,
          updatedAt: dec.updatedAt,
          icon: Scale,
        });
      }
    }

    for (const k of knowledgeItems) {
      if (
        !q ||
        k.title.toLowerCase().includes(q) ||
        k.category.toLowerCase().includes(q) ||
        k.tags.join(' ').toLowerCase().includes(q) ||
        k.content.toLowerCase().includes(q)
      ) {
        list.push({
          id: k.id,
          module: 'knowledge',
          moduleLabel: t.nav.knowledge,
          title: k.title,
          subtitle: `${k.category}${k.tags.length ? ' · ' + k.tags.join(', ') : ''}`,
          updatedAt: k.updatedAt,
          icon: BookOpen,
        });
      }
    }

    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 25);
  }, [query, projects, researchReports, comparisons, documents, decisions, knowledgeItems, t]);

  if (!open) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4">
      <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 h-12 border-b border-slate-200 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.header.searchPlaceholder}
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {results.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.dashboard.noHistory}
            </div>
          ) : (
            results.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={`${item.module}-${item.id}`}
                  type="button"
                  onClick={() => {
                    navigateToItem(item.module, item.id);
                    onClose();
                  }}
                  className="w-full px-4 py-3 flex items-start gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <Icon className="h-4 w-4 text-cyan-600 dark:text-cyan-400 mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                        {item.moduleLabel}
                      </span>
                    </div>
                    {item.subtitle && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {item.subtitle}
                      </p>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
