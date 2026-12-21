import { BookOpen, Plus, Search, Send, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { askKnowledgeApi, type ApiErrorWithAttempts } from '../../services/apiClient';
import { createId } from '../../services/storage';
import type { KnowledgeItem } from '../../types/nexus';
import { ExportMenu } from '../ui/ExportMenu';
import { MarkdownView } from '../ui/MarkdownView';

export function KnowledgeBaseView() {
  const {
    t,
    language,
    model,
    routingConfig,
    handleRoutingMeta,
    recordModelError,
    formatModelLabel,
    projects,
    knowledgeItems,
    selectedItemId,
    setSelectedItemId,
    saveKnowledge,
    softDelete,
    recordUsage,
    notify,
  } = useWorkspace();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [activeItem, setActiveItem] = useState<KnowledgeItem | null>(null);

  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newTags, setNewTags] = useState('');
  const [newContent, setNewContent] = useState('');

  const [kbQuestion, setKbQuestion] = useState('');
  const [askingKb, setAskingKb] = useState(false);
  const [kbError, setKbError] = useState<string | null>(null);
  const [kbAnswer, setKbAnswer] = useState<{
    fromSavedKnowledge: { answer: string; referencedIds: string[]; referencedTitles: string[] };
    fromExternalKnowledge: { answer: string; disclaimer: string };
    synthesis: string;
    modelUsed?: string;
    fallbackFrom?: string;
  } | null>(null);

  useEffect(() => {
    if (selectedItemId) {
      const found = knowledgeItems.find((k) => k.id === selectedItemId);
      if (found) {
        setActiveItem(found);
        setCreating(false);
        setSelectedItemId(null);
      }
    } else if (!activeItem && !creating && knowledgeItems.length > 0) {
      setActiveItem(knowledgeItems[0]);
    }
  }, [selectedItemId, knowledgeItems, activeItem, creating, setSelectedItemId]);

  const categories = useMemo(() => {
    const set = new Set(knowledgeItems.map((k) => k.category).filter(Boolean));
    return ['ALL', ...Array.from(set)];
  }, [knowledgeItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return knowledgeItems.filter((item) => {
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.tags.join(' ').toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q)
      );
    });
  }, [knowledgeItems, searchQuery, selectedCategory]);

  const handleCreateNote = async () => {
    if (!newTitle.trim() || !newContent.trim()) return;
    const now = new Date().toISOString();
    const item: KnowledgeItem = {
      id: createId('kb'),
      projectId: null,
      sourceType: 'note',
      sourceId: null,
      title: newTitle.trim(),
      category: newCategory.trim() || 'General',
      tags: newTags
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
      content: newContent.trim(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    await saveKnowledge(item);
    setActiveItem(item);
    setCreating(false);
    setNewTitle('');
    setNewCategory('');
    setNewTags('');
    setNewContent('');
    notify({ title: t.common.save, description: item.title, variant: 'success' }, true);
  };

  const handleAskKnowledge = async () => {
    if (kbQuestion.trim().length < 2) return;
    setAskingKb(true);
    setKbError(null);
    const start = Date.now();
    try {
      const relevant = filteredItems.slice(0, 30).map((i) => ({
        id: i.id,
        title: i.title,
        category: i.category,
        content: i.content,
      }));
      const res = await askKnowledgeApi({
        question: kbQuestion.trim(),
        savedItems: relevant,
        language,
        model,
        routingConfig,
      });
      await handleRoutingMeta('knowledge', 'knowledge_qa', res.routingMeta);
      setKbAnswer({
        ...res,
        modelUsed: res.routingMeta?.finalModel || res.model,
        fallbackFrom: res.routingMeta?.fallbackTriggered
          ? res.routingMeta.fallbackFrom || res.routingMeta.requestedModel
          : undefined,
      });
      await recordUsage({
        module: 'knowledge',
        action: 'knowledge_qa',
        model: res.model,
        status: 'success',
        latencyMs: Date.now() - start,
      });
    } catch (err) {
      const apiErr = err as ApiErrorWithAttempts;
      const msg = apiErr instanceof Error ? apiErr.message : 'Failed';
      setKbError(msg);
      await recordModelError('knowledge', 'knowledge_qa', msg, 'balanced', apiErr.attempts);
      notify({
        title: 'Knowledge Q&A Error',
        description: msg,
        variant: 'error',
      });
      await recordUsage({
        module: 'knowledge',
        action: 'knowledge_qa',
        model,
        status: 'error',
        latencyMs: Date.now() - start,
      });
    } finally {
      setAskingKb(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Knowledge Q&A Bar */}
      <section className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {t.knowledge.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.knowledge.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreating(true);
              setActiveItem(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.knowledge.newNote}</span>
          </button>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={kbQuestion}
            onChange={(e) => setKbQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleAskKnowledge();
            }}
            placeholder={t.knowledge.qaPlaceholder}
            className="flex-1 h-10 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
          />
          <button
            type="button"
            onClick={handleAskKnowledge}
            disabled={askingKb || kbQuestion.trim().length < 2}
            className="inline-flex items-center gap-1.5 px-4 h-10 rounded-lg border border-cyan-600 bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{askingKb ? t.common.loading : t.knowledge.askKb}</span>
          </button>
        </div>

        {kbError && (
          <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
            <span>{kbError}</span>
            <button type="button" onClick={handleAskKnowledge} className="underline shrink-0">
              {t.common.retry}
            </button>
          </div>
        )}

        {kbAnswer && (
          <div className="space-y-2 pt-2">
            {kbAnswer.modelUsed && (
              <p className={`text-[11px] font-mono ${kbAnswer.fallbackFrom ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>
                Model: {formatModelLabel(kbAnswer.modelUsed)}
                {kbAnswer.fallbackFrom
                  ? ` (${t.settings.aiRouter.fallbackFromLabel} ${formatModelLabel(kbAnswer.fallbackFrom)})`
                  : ''}
              </p>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-cyan-500/40 bg-cyan-50/30 dark:bg-cyan-950/20 space-y-2">
                <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                  {t.knowledge.fromSavedTitle}
                </p>
                <MarkdownView content={kbAnswer.fromSavedKnowledge.answer} />
                {kbAnswer.fromSavedKnowledge.referencedTitles.length > 0 && (
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1">
                    Sources: {kbAnswer.fromSavedKnowledge.referencedTitles.join(' · ')}
                  </p>
                )}
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.knowledge.fromExternalTitle}
                </p>
                <MarkdownView content={kbAnswer.fromExternalKnowledge.answer} />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                  {kbAnswer.fromExternalKnowledge.disclaimer}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Main Split: Library List & Item Viewer/Creator */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="no-print xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 space-y-3">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.common.search}
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                  selectedCategory === cat
                    ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {cat === 'ALL' ? t.common.all : cat}
              </button>
            ))}
          </div>

          <div className="space-y-1.5 max-h-[55vh] overflow-y-auto pt-1">
            {filteredItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">{t.knowledge.emptyState}</p>
            ) : (
              filteredItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    setActiveItem(item);
                    setCreating(false);
                  }}
                  className={`group flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer ${
                    activeItem?.id === item.id && !creating
                      ? 'border-cyan-500/60 bg-cyan-50/60 dark:bg-cyan-950/25'
                      : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{item.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.category}
                      {item.tags.length > 0 ? ` · ${item.tags.join(', ')}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void softDelete('knowledge_items', item);
                      if (activeItem?.id === item.id) setActiveItem(null);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="xl:col-span-8">
          {creating ? (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-4">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t.knowledge.newNote}
              </h3>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={t.knowledge.titlePlaceholder}
                className="w-full h-10 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder={t.knowledge.categoryPlaceholder}
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder={t.knowledge.tagsPlaceholder}
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <textarea
                rows={10}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder={t.knowledge.contentPlaceholder}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm text-slate-900 dark:text-slate-100"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  onClick={handleCreateNote}
                  disabled={!newTitle.trim() || !newContent.trim()}
                  className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium disabled:opacity-50"
                >
                  {t.common.save}
                </button>
              </div>
            </section>
          ) : !activeItem ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-12 text-center flex flex-col items-center justify-center min-h-[380px]">
              <BookOpen className="h-10 w-10 text-cyan-600 dark:text-cyan-400 mb-3" />
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">{t.knowledge.emptyState}</p>
            </div>
          ) : (
            <article className="print-area rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    {activeItem.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {activeItem.category}
                    {activeItem.tags.length > 0 ? ` · ${activeItem.tags.join(' · ')}` : ''} ·{' '}
                    <span className="font-mono tabular-nums">
                      {new Date(activeItem.updatedAt).toLocaleString()}
                    </span>
                  </p>
                </div>

                <ExportMenu
                  filename={activeItem.title.slice(0, 48)}
                  title={activeItem.title}
                  markdown={`# ${activeItem.title}\n\n${activeItem.content}`}
                  docxSections={[{ heading: activeItem.category, paragraphs: [activeItem.content] }]}
                />
              </div>

              <div className="no-print">
                <select
                  value={activeItem.projectId ?? ''}
                  onChange={async (e) => {
                    const updated = {
                      ...activeItem,
                      projectId: e.target.value || null,
                      updatedAt: new Date().toISOString(),
                    };
                    setActiveItem(updated);
                    await saveKnowledge(updated);
                    notify({ title: t.common.saveToProject, variant: 'success' });
                  }}
                  className="h-8 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200"
                >
                  <option value="">{t.common.unassigned}</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <MarkdownView content={activeItem.content} />
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
