import { AlertCircle, BookmarkPlus, Layers, Plus, Scale, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useEcosystem } from '../../context/EcosystemContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { runDecisionApi, type ApiErrorWithAttempts } from '../../services/apiClient';
import { createId } from '../../services/storage';
import type { DecisionRecord } from '../../types/nexus';
import { ExportMenu } from '../ui/ExportMenu';

export function DecisionIntelligenceView() {
  const {
    t,
    language,
    model,
    routingConfig,
    handleRoutingMeta,
    recordModelError,
    formatModelLabel,
    projects,
    decisions,
    selectedItemId,
    setSelectedItemId,
    saveDecision,
    saveKnowledge,
    softDelete,
    recordUsage,
    notify,
  } = useWorkspace();
  const { openSendToForge } = useEcosystem();

  const [problem, setProblem] = useState('');
  const [goalsText, setGoalsText] = useState('');
  const [constraintsText, setConstraintsText] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);

  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeDecision, setActiveDecision] = useState<DecisionRecord | null>(null);

  useEffect(() => {
    if (selectedItemId) {
      const found = decisions.find((d) => d.id === selectedItemId);
      if (found) {
        setActiveDecision(found);
        setSelectedItemId(null);
      }
    } else if (!activeDecision && decisions.length > 0) {
      setActiveDecision(decisions[0]);
    }
  }, [selectedItemId, decisions, activeDecision, setSelectedItemId]);

  const handleRunDecision = async () => {
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
    if (problem.trim().length < 5 || cleanOptions.length < 2) return;

    const goals = goalsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const constraints = constraintsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    setRunning(true);
    setErrorMsg(null);
    const start = Date.now();
    try {
      const res = await runDecisionApi({
        problem: problem.trim(),
        goals,
        constraints,
        options: cleanOptions,
        language,
        model,
        routingConfig,
      });

      await handleRoutingMeta('decision', 'decision_matrix', res.routingMeta);

      const now = new Date().toISOString();
      const record: DecisionRecord = {
        id: createId('dec'),
        projectId: null,
        problem: problem.trim(),
        goals,
        constraints,
        options: cleanOptions,
        criteria: res.criteria,
        optionsAnalysis: res.optionsAnalysis,
        scenarios: res.scenarios,
        recommendation: res.recommendation,
        confidencePercent: res.confidencePercent,
        missingInformation: res.missingInformation,
        modelUsed: res.routingMeta?.finalModel || res.model,
        fallbackFrom: res.routingMeta?.fallbackTriggered
          ? res.routingMeta.fallbackFrom || res.routingMeta.requestedModel
          : undefined,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      await saveDecision(record);
      setActiveDecision(record);

      await recordUsage({
        module: 'decision',
        action: 'decision_matrix',
        model: res.model,
        status: 'success',
        latencyMs: Date.now() - start,
      });
      notify({ title: t.decision.title, description: record.problem, variant: 'success' }, true);
    } catch (err) {
      const apiErr = err as ApiErrorWithAttempts;
      const msg = apiErr instanceof Error ? apiErr.message : 'Decision analysis failed';
      setErrorMsg(msg);
      await recordModelError('decision', 'decision_matrix', msg, 'deep', apiErr.attempts);
      await recordUsage({
        module: 'decision',
        action: 'decision_matrix',
        model,
        status: 'error',
        latencyMs: Date.now() - start,
      });
      notify({ title: 'Decision Error', description: msg, variant: 'error' }, true);
    } finally {
      setRunning(false);
    }
  };

  const buildMarkdown = (dec: DecisionRecord) => {
    return [
      `# ${dec.problem}`,
      `**${t.decision.confidenceLabel}:** ${dec.confidencePercent}%`,
      `## ${t.decision.recommendationTitle}\n**${dec.recommendation.chosenOption}**\n\n${dec.recommendation.rationale}\n\n${dec.recommendation.actionSteps.map((s) => `- ${s}`).join('\n')}`,
      `## ${t.decision.scenariosTitle}\n- **${dec.scenarios.bestCase.title}**: ${dec.scenarios.bestCase.description} (${dec.scenarios.bestCase.impact})\n- **${dec.scenarios.baseCase.title}**: ${dec.scenarios.baseCase.description} (${dec.scenarios.baseCase.impact})\n- **${dec.scenarios.worstCase.title}**: ${dec.scenarios.worstCase.description} (${dec.scenarios.worstCase.impact})`,
      `## ${t.decision.missingInfoTitle}\n${dec.missingInformation.map((m) => `- ${m}`).join('\n')}`,
    ].join('\n\n');
  };

  const handleSaveToKnowledge = async () => {
    if (!activeDecision) return;
    const now = new Date().toISOString();
    await saveKnowledge({
      id: createId('kb'),
      projectId: activeDecision.projectId,
      sourceType: 'decision',
      sourceId: activeDecision.id,
      title: activeDecision.problem,
      category: t.nav.decision,
      tags: ['decision', activeDecision.recommendation.chosenOption],
      content: buildMarkdown(activeDecision),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    notify({ title: t.common.saveToKnowledge, description: activeDecision.problem, variant: 'success' }, true);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left Form & History */}
      <div className="no-print xl:col-span-4 space-y-5">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {t.decision.title}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.decision.subtitle}</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.decision.problemLabel}
            </label>
            <textarea
              rows={3}
              value={problem}
              onChange={(e) => setProblem(e.target.value)}
              placeholder={t.decision.problemPlaceholder}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.decision.goalsLabel}
            </label>
            <textarea
              rows={2}
              value={goalsText}
              onChange={(e) => setGoalsText(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.decision.constraintsLabel}
            </label>
            <textarea
              rows={2}
              value={constraintsText}
              onChange={(e) => setConstraintsText(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t.decision.optionsLabel}
              </label>
              {options.length < 6 && (
                <button
                  type="button"
                  onClick={() => setOptions((prev) => [...prev, ''])}
                  className="inline-flex items-center gap-1 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t.decision.addOption}</span>
                </button>
              )}
            </div>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={opt}
                  onChange={(e) =>
                    setOptions((prev) => prev.map((item, i) => (i === idx ? e.target.value : item)))
                  }
                  placeholder={`Option ${idx + 1}`}
                  className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-rose-500"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRunDecision}
            disabled={running || problem.trim().length < 5 || options.filter((o) => o.trim()).length < 2}
            className="w-full py-2.5 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            {running ? t.common.loading : t.decision.runDecision}
          </button>

          {errorMsg && (
            <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              <button type="button" onClick={handleRunDecision} className="underline shrink-0">
                {t.common.retry}
              </button>
            </div>
          )}
        </section>

        {/* Saved Decisions */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
          <h3 className="font-display text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
            {t.decision.historyTitle} ({decisions.length})
          </h3>
          {decisions.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">{t.dashboard.noHistory}</p>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {decisions.map((dec) => (
                <div
                  key={dec.id}
                  onClick={() => setActiveDecision(dec)}
                  className={`group flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer ${
                    activeDecision?.id === dec.id
                      ? 'border-cyan-500/60 bg-cyan-50/60 dark:bg-cyan-950/25'
                      : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{dec.problem}</p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {dec.recommendation.chosenOption} · {dec.confidencePercent}%
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void softDelete('decisions', dec);
                      if (activeDecision?.id === dec.id) setActiveDecision(null);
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

      {/* Right Decision Matrix Output */}
      <div className="xl:col-span-8 space-y-5">
        {running ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-4 animate-pulse">
            <div className="h-7 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-36 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-44 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ) : !activeDecision ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-12 text-center flex flex-col items-center justify-center min-h-[420px]">
            <Scale className="h-10 w-10 text-cyan-600 dark:text-cyan-400 mb-3" />
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">{t.decision.emptyState}</p>
          </div>
        ) : (
          <div className="print-area space-y-5">
            {/* Recommendation + Confidence */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    {activeDecision.problem}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                    {activeDecision.options.join(' · ')}
                    {activeDecision.modelUsed && (
                      <>
                        {' · '}
                        <span className={activeDecision.fallbackFrom ? 'text-amber-600 dark:text-amber-400' : 'text-cyan-600 dark:text-cyan-400'}>
                          Model: {formatModelLabel(activeDecision.modelUsed)}
                          {activeDecision.fallbackFrom
                            ? ` (${t.settings.aiRouter.fallbackFromLabel} ${formatModelLabel(activeDecision.fallbackFrom)})`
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
                        packetType: 'decision_analysis',
                        title: activeDecision.problem,
                        summary: `${activeDecision.recommendation.chosenOption} (${activeDecision.confidencePercent}%): ${activeDecision.recommendation.rationale}`.slice(0, 1200),
                        contentMarkdown: buildMarkdown(activeDecision),
                        citations: [],
                        metadata: {
                          sourceRecordId: activeDecision.id,
                          modelUsed: activeDecision.modelUsed,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-500/20 transition-colors whitespace-nowrap"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>{t.ecosystem.sendToForge}</span>
                  </button>
                  <ExportMenu
                    filename={activeDecision.problem.slice(0, 48)}
                    title={activeDecision.problem}
                    markdown={buildMarkdown(activeDecision)}
                    docxSections={[
                      {
                        heading: t.decision.recommendationTitle,
                        paragraphs: [
                          `${activeDecision.recommendation.chosenOption} (${activeDecision.confidencePercent}%)`,
                          activeDecision.recommendation.rationale,
                        ],
                        bullets: activeDecision.recommendation.actionSteps,
                      },
                      {
                        heading: t.decision.missingInfoTitle,
                        bullets: activeDecision.missingInformation,
                      },
                    ]}
                  />
                </div>
              </div>

              <div className="no-print flex flex-wrap items-center gap-2.5">
                <select
                  value={activeDecision.projectId ?? ''}
                  onChange={async (e) => {
                    const updated = {
                      ...activeDecision,
                      projectId: e.target.value || null,
                      updatedAt: new Date().toISOString(),
                    };
                    setActiveDecision(updated);
                    await saveDecision(updated);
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
                  onClick={handleSaveToKnowledge}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                  <span>{t.common.saveToKnowledge}</span>
                </button>
              </div>

              {/* Recommendation Box */}
              <div className="p-4 rounded-xl border border-cyan-500/40 bg-cyan-50/40 dark:bg-cyan-950/20 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {t.decision.recommendationTitle}
                    </p>
                    <p className="text-base font-bold text-cyan-700 dark:text-cyan-300 mt-0.5">
                      {activeDecision.recommendation.chosenOption}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t.decision.confidenceLabel}</p>
                    <p className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                      {activeDecision.confidencePercent}%
                    </p>
                  </div>
                </div>

                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      activeDecision.confidencePercent >= 75
                        ? 'bg-emerald-500'
                        : activeDecision.confidencePercent >= 50
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                    }`}
                    style={{ width: `${activeDecision.confidencePercent}%` }}
                  />
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {activeDecision.recommendation.rationale}
                </p>

                {activeDecision.recommendation.actionSteps.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {activeDecision.recommendation.actionSteps.map((st, i) => (
                      <li key={i}>{st}</li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Missing Info Alert */}
              {activeDecision.missingInformation.length > 0 && (
                <div className="p-4 rounded-lg border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/50 dark:bg-amber-950/20 space-y-1.5">
                  <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5" />
                    <span>{t.decision.missingInfoTitle}</span>
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-xs text-amber-900/90 dark:text-amber-200/90">
                    {activeDecision.missingInformation.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Decision Matrix Table */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 overflow-x-auto">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                {t.decision.matrixTitle}
              </h3>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-4 font-medium">Tiêu chí (Trọng số)</th>
                    {activeDecision.optionsAnalysis.map((opt) => (
                      <th key={opt.option} className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">
                        {opt.option}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {activeDecision.criteria.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-4 font-medium text-slate-800 dark:text-slate-200">
                        {c.name} <span className="font-mono text-slate-400">({c.weight}x)</span>
                      </td>
                      {activeDecision.optionsAnalysis.map((opt) => (
                        <td
                          key={opt.option}
                          className="py-2.5 px-3 font-mono font-semibold text-cyan-600 dark:text-cyan-400 tabular-nums"
                        >
                          {opt.scores[c.id] ?? '-'}/10
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {/* Benefits, Costs, Risks */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.decision.bcrTitle}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeDecision.optionsAnalysis.map((opt) => (
                  <div
                    key={opt.option}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 space-y-2.5 text-xs"
                  >
                    <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {opt.option}
                    </h4>
                    <p className="text-slate-600 dark:text-slate-300">{opt.overallRationale}</p>
                    <div>
                      <p className="font-semibold text-emerald-600 dark:text-emerald-400">Lợi ích</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                        {opt.benefits.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-amber-600 dark:text-amber-400">Chi phí</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                        {opt.costs.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-rose-600 dark:text-rose-400">Rủi ro</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                        {opt.risks.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Scenarios */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.decision.scenariosTitle}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                {[
                  { key: 'best', data: activeDecision.scenarios.bestCase, labelColor: 'text-emerald-600 dark:text-emerald-400' },
                  { key: 'base', data: activeDecision.scenarios.baseCase, labelColor: 'text-cyan-600 dark:text-cyan-400' },
                  { key: 'worst', data: activeDecision.scenarios.worstCase, labelColor: 'text-rose-600 dark:text-rose-400' },
                ].map((sc) => (
                  <div
                    key={sc.key}
                    className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-1.5"
                  >
                    <p className={`font-semibold ${sc.labelColor}`}>{sc.data.title}</p>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{sc.data.description}</p>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                      {sc.data.impact}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
