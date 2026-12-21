import { BookmarkPlus, Layers, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useEcosystem } from '../../context/EcosystemContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { runCompareApi, type ApiErrorWithAttempts } from '../../services/apiClient';
import { createId } from '../../services/storage';
import type { ComparisonRecord } from '../../types/nexus';
import { ExportMenu } from '../ui/ExportMenu';

export function ComparisonLabView() {
  const {
    t,
    language,
    model,
    routingConfig,
    handleRoutingMeta,
    recordModelError,
    formatModelLabel,
    projects,
    comparisons,
    selectedItemId,
    setSelectedItemId,
    saveComparison,
    saveKnowledge,
    softDelete,
    recordUsage,
    notify,
  } = useWorkspace();
  const { openSendToForge } = useEcosystem();

  const [category, setCategory] = useState<string>(t.compare.categories[0]);
  const [subjects, setSubjects] = useState<string[]>(['', '']);
  const [userContext, setUserContext] = useState('');
  const [criteriaHints, setCriteriaHints] = useState('');
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeComp, setActiveComp] = useState<ComparisonRecord | null>(null);

  useEffect(() => {
    if (selectedItemId) {
      const found = comparisons.find((c) => c.id === selectedItemId);
      if (found) {
        setActiveComp(found);
        setSelectedItemId(null);
      }
    } else if (!activeComp && comparisons.length > 0) {
      setActiveComp(comparisons[0]);
    }
  }, [selectedItemId, comparisons, activeComp, setSelectedItemId]);

  const weightedTotals = useMemo(() => {
    if (!activeComp) return [];
    const totalWeight = activeComp.criteria.reduce((sum, c) => sum + c.weight, 0) || 1;
    return activeComp.subjectAnalysis
      .map((sa) => {
        const weighted = activeComp.criteria.reduce((sum, c) => {
          const score = sa.scores[c.id] ?? 5;
          return sum + score * c.weight;
        }, 0);
        return {
          subject: sa.subject,
          score: Number((weighted / totalWeight).toFixed(2)),
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [activeComp]);

  const handleRunCompare = async () => {
    const cleanSubjects = subjects.map((s) => s.trim()).filter(Boolean);
    if (cleanSubjects.length < 2) return;

    setRunning(true);
    setErrorMsg(null);
    const start = Date.now();
    try {
      const res = await runCompareApi({
        category,
        subjects: cleanSubjects,
        userContext: userContext.trim(),
        criteriaHints: criteriaHints.trim(),
        language,
        model,
        routingConfig,
      });

      await handleRoutingMeta('compare', 'comparison_matrix', res.routingMeta);

      const now = new Date().toISOString();
      const record: ComparisonRecord = {
        id: createId('cmp'),
        projectId: null,
        title: res.title || cleanSubjects.join(' vs '),
        category,
        userContext: userContext.trim(),
        subjects: cleanSubjects,
        criteria: res.criteria,
        subjectAnalysis: res.subjectAnalysis,
        recommendation: res.recommendation,
        modelUsed: res.routingMeta?.finalModel || res.model,
        fallbackFrom: res.routingMeta?.fallbackTriggered
          ? res.routingMeta.fallbackFrom || res.routingMeta.requestedModel
          : undefined,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      await saveComparison(record);
      setActiveComp(record);

      await recordUsage({
        module: 'compare',
        action: 'comparison_matrix',
        model: res.model,
        status: 'success',
        latencyMs: Date.now() - start,
      });
      notify({ title: t.compare.title, description: record.title, variant: 'success' }, true);
    } catch (err) {
      const apiErr = err as ApiErrorWithAttempts;
      const msg = apiErr instanceof Error ? apiErr.message : 'Comparison failed';
      setErrorMsg(msg);
      await recordModelError('compare', 'comparison_matrix', msg, 'balanced', apiErr.attempts);
      await recordUsage({
        module: 'compare',
        action: 'comparison_matrix',
        model,
        status: 'error',
        latencyMs: Date.now() - start,
      });
      notify({ title: 'Comparison Error', description: msg, variant: 'error' }, true);
    } finally {
      setRunning(false);
    }
  };

  const handleWeightChange = async (criterionId: string, newWeight: number) => {
    if (!activeComp) return;
    const updated: ComparisonRecord = {
      ...activeComp,
      criteria: activeComp.criteria.map((c) => (c.id === criterionId ? { ...c, weight: newWeight } : c)),
      updatedAt: new Date().toISOString(),
    };
    setActiveComp(updated);
    await saveComparison(updated);
  };

  const buildMarkdown = (comp: ComparisonRecord) => {
    const header = `| Tiêu chí (Trọng số) | ${comp.subjectAnalysis.map((s) => s.subject).join(' | ')} |`;
    const sep = `| --- | ${comp.subjectAnalysis.map(() => '---').join(' | ')} |`;
    const rows = comp.criteria.map(
      (c) => `| ${c.name} (${c.weight}/10) | ${comp.subjectAnalysis.map((s) => s.scores[c.id] ?? '-').join(' | ')} |`
    );
    return [
      `# ${comp.title}`,
      `Category: ${comp.category}`,
      `## ${t.compare.matrixTitle}\n${header}\n${sep}\n${rows.join('\n')}`,
      `## ${t.compare.recommendationTitle}\n- **${t.compare.bestOverall}**: ${comp.recommendation.bestOverall}\n- **${t.compare.bestValue}**: ${comp.recommendation.bestValue}\n\n${comp.recommendation.summary}`,
    ].join('\n\n');
  };

  const handleSaveKnowledge = async () => {
    if (!activeComp) return;
    const now = new Date().toISOString();
    await saveKnowledge({
      id: createId('kb'),
      projectId: activeComp.projectId,
      sourceType: 'comparison',
      sourceId: activeComp.id,
      title: activeComp.title,
      category: activeComp.category,
      tags: ['comparison', ...activeComp.subjects.slice(0, 3)],
      content: buildMarkdown(activeComp),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    notify({ title: t.common.saveToKnowledge, description: activeComp.title, variant: 'success' }, true);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left Config & History */}
      <div className="no-print xl:col-span-4 space-y-5">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {t.compare.title}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.compare.subtitle}</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.compare.categoryLabel}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            >
              {t.compare.categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t.compare.subjectsLabel}
              </label>
              {subjects.length < 5 && (
                <button
                  type="button"
                  onClick={() => setSubjects((prev) => [...prev, ''])}
                  className="inline-flex items-center gap-1 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t.compare.addSubject}</span>
                </button>
              )}
            </div>
            {subjects.map((sub, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={sub}
                  onChange={(e) =>
                    setSubjects((prev) => prev.map((item, i) => (i === idx ? e.target.value : item)))
                  }
                  placeholder={`#${idx + 1}`}
                  className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
                {subjects.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setSubjects((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-rose-500"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.compare.criteriaHintsLabel}
            </label>
            <input
              type="text"
              value={criteriaHints}
              onChange={(e) => setCriteriaHints(e.target.value)}
              placeholder="CPU, Pin, Giá trị bán lại, Chi phí bảo trì..."
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.compare.contextLabel}
            </label>
            <textarea
              rows={2}
              value={userContext}
              onChange={(e) => setUserContext(e.target.value)}
              placeholder={t.compare.contextPlaceholder}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="button"
            onClick={handleRunCompare}
            disabled={running || subjects.filter((s) => s.trim()).length < 2}
            className="w-full py-2.5 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            {running ? t.common.loading : t.compare.runCompare}
          </button>

          {errorMsg && (
            <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              <button type="button" onClick={handleRunCompare} className="underline shrink-0">
                {t.common.retry}
              </button>
            </div>
          )}
        </section>

        {/* History */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
          <h3 className="font-display text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
            {t.compare.historyTitle} ({comparisons.length})
          </h3>
          {comparisons.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">{t.dashboard.noHistory}</p>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {comparisons.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setActiveComp(c)}
                  className={`group flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer ${
                    activeComp?.id === c.id
                      ? 'border-cyan-500/60 bg-cyan-50/60 dark:bg-cyan-950/25'
                      : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{c.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {c.subjects.join(' · ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void softDelete('comparisons', c);
                      if (activeComp?.id === c.id) setActiveComp(null);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Right Results */}
      <div className="xl:col-span-8 space-y-5">
        {running ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-4 animate-pulse">
            <div className="h-7 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-44 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-44 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ) : !activeComp ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-12 text-center flex flex-col items-center justify-center min-h-[420px]">
            <SlidersHorizontal className="h-10 w-10 text-cyan-600 dark:text-cyan-400 mb-3" />
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">{t.compare.emptyState}</p>
          </div>
        ) : (
          <div className="print-area space-y-5">
            {/* Header & Actions */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    {activeComp.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {activeComp.category} · {activeComp.subjects.join(' · ')}
                    {activeComp.modelUsed && (
                      <>
                        {' · '}
                        <span className={`font-mono ${activeComp.fallbackFrom ? 'text-amber-600 dark:text-amber-400' : 'text-cyan-600 dark:text-cyan-400'}`}>
                          Model: {formatModelLabel(activeComp.modelUsed)}
                          {activeComp.fallbackFrom
                            ? ` (${t.settings.aiRouter.fallbackFromLabel} ${formatModelLabel(activeComp.fallbackFrom)})`
                            : ''}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <div className="no-print flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      openSendToForge({
                        packetType: 'comparison_matrix',
                        title: activeComp.title,
                        summary: activeComp.recommendation.summary.slice(0, 1200),
                        contentMarkdown: buildMarkdown(activeComp),
                        citations: [],
                        metadata: {
                          sourceRecordId: activeComp.id,
                          category: activeComp.category,
                          modelUsed: activeComp.modelUsed,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-500/20 transition-colors whitespace-nowrap"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>{t.ecosystem.sendToForge}</span>
                  </button>
                  <ExportMenu
                    filename={activeComp.title.slice(0, 48)}
                    title={activeComp.title}
                    markdown={buildMarkdown(activeComp)}
                    docxSections={[
                      {
                        heading: t.compare.weightedScore,
                        bullets: weightedTotals.map((w, idx) => `#${idx + 1} ${w.subject}: ${w.score}/10`),
                      },
                      {
                        heading: t.compare.recommendationTitle,
                        paragraphs: [
                          `${t.compare.bestOverall}: ${activeComp.recommendation.bestOverall}`,
                          `${t.compare.bestValue}: ${activeComp.recommendation.bestValue}`,
                          activeComp.recommendation.summary,
                        ],
                      },
                    ]}
                  />
                </div>
              </div>

              <div className="no-print flex flex-wrap items-center gap-2.5">
                <select
                  value={activeComp.projectId ?? ''}
                  onChange={async (e) => {
                    const updated = { ...activeComp, projectId: e.target.value || null, updatedAt: new Date().toISOString() };
                    setActiveComp(updated);
                    await saveComparison(updated);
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

                <button
                  type="button"
                  onClick={handleSaveKnowledge}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                  <span>{t.common.saveToKnowledge}</span>
                </button>
              </div>

              {/* Ranked Weighted Scores */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
                {weightedTotals.map((item, idx) => (
                  <div
                    key={item.subject}
                    className={`p-3.5 rounded-lg border ${
                      idx === 0
                        ? 'border-cyan-500/60 bg-cyan-50/50 dark:bg-cyan-950/25'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40'
                    }`}
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      #{idx + 1} · {t.compare.weightedScore}
                    </p>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.subject}
                      </span>
                      <span className="font-mono text-lg font-bold text-cyan-600 dark:text-cyan-400 tabular-nums">
                        {item.score.toFixed(1)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Live Weight Sliders */}
            <section className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3.5">
                {t.compare.weightsTitle}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeComp.criteria.map((c) => (
                  <div key={c.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{c.name}</span>
                      <span className="font-mono tabular-nums text-cyan-600 dark:text-cyan-400 font-semibold">
                        {c.weight} / 10
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={c.weight}
                      onChange={(e) => void handleWeightChange(c.id, Number(e.target.value))}
                      className="w-full accent-cyan-600"
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* Multi-Criteria Matrix Table */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 overflow-x-auto">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3.5">
                {t.compare.matrixTitle}
              </h3>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Tiêu chí / Trọng số</th>
                    {activeComp.subjectAnalysis.map((s) => (
                      <th key={s.subject} className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100">
                        {s.subject}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {activeComp.criteria.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 pr-4 align-top">
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {c.name} <span className="font-mono text-slate-400">({c.weight}x)</span>
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{c.description}</p>
                      </td>
                      {activeComp.subjectAnalysis.map((s) => (
                        <td key={s.subject} className="py-3 px-3 align-top">
                          <span className="font-mono text-sm font-semibold text-cyan-600 dark:text-cyan-400 tabular-nums">
                            {s.scores[c.id] ?? '-'}/10
                          </span>
                          {s.rationales[c.id] && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                              {s.rationales[c.id]}
                            </p>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {/* Pros, Cons & Cost-Value */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.compare.prosConsTitle}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeComp.subjectAnalysis.map((s) => (
                  <div
                    key={s.subject}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h4 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                        {s.subject}
                      </h4>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {s.estimatedCost}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{s.summary}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="font-medium text-emerald-600 dark:text-emerald-400 mb-1">+</p>
                        <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                          {s.pros.map((p, i) => (
                            <li key={i}>{p}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-medium text-rose-600 dark:text-rose-400 mb-1">-</p>
                        <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                          {s.cons.map((c, i) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
                      {s.valueAssessment}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Recommendation */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.compare.recommendationTitle}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <p className="text-slate-500 dark:text-slate-400">{t.compare.bestOverall}</p>
                  <p className="mt-1 text-sm font-semibold text-cyan-600 dark:text-cyan-400">
                    {activeComp.recommendation.bestOverall}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <p className="text-slate-500 dark:text-slate-400">{t.compare.bestValue}</p>
                  <p className="mt-1 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    {activeComp.recommendation.bestValue}
                  </p>
                </div>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {activeComp.recommendation.summary}
              </p>
              {activeComp.recommendation.scenarios.length > 0 && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {activeComp.recommendation.scenarios.map((sc, i) => (
                    <div key={i} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{sc.need}</span>
                      <span className="text-slate-600 dark:text-slate-400">
                        <strong className="text-cyan-600 dark:text-cyan-400">{sc.suggested}</strong> — {sc.reason}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
