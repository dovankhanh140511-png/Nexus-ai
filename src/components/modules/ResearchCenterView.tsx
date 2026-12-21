import {
  BookmarkPlus,
  Compass,
  ExternalLink,
  Globe,
  Layers,
  ListChecks,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useEcosystem } from '../../context/EcosystemContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { generateSubQuestions, runResearchApi, type ApiErrorWithAttempts } from '../../services/apiClient';
import { createId } from '../../services/storage';
import type { ResearchDepth, ResearchReport } from '../../types/nexus';
import { ExportMenu } from '../ui/ExportMenu';
import { MarkdownView } from '../ui/MarkdownView';

type ReportTab = 'overview' | 'facts' | 'inferences' | 'hypotheses' | 'synthesis' | 'sources' | 'editor';

export function ResearchCenterView() {
  const {
    t,
    language,
    model,
    routingConfig,
    handleRoutingMeta,
    recordModelError,
    formatModelLabel,
    projects,
    researchReports,
    selectedItemId,
    setSelectedItemId,
    saveResearch,
    saveKnowledge,
    softDelete,
    recordUsage,
    notify,
  } = useWorkspace();
  const { openSendToForge } = useEcosystem();

  const [topic, setTopic] = useState('');
  const [depth, setDepth] = useState<ResearchDepth>('standard');
  const [useWebSearch, setUseWebSearch] = useState(true);
  const [subQuestions, setSubQuestions] = useState<string[]>([]);
  const [newSubQ, setNewSubQ] = useState('');

  const [loadingSubQ, setLoadingSubQ] = useState(false);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeReport, setActiveReport] = useState<ResearchReport | null>(null);
  const [activeTab, setActiveTab] = useState<ReportTab>('overview');
  const [draftMarkdown, setDraftMarkdown] = useState('');

  useEffect(() => {
    if (selectedItemId) {
      const found = researchReports.find((r) => r.id === selectedItemId);
      if (found) {
        setActiveReport(found);
        setDraftMarkdown(found.markdownContent);
        setTopic(found.topic);
        setDepth(found.depth);
        setUseWebSearch(found.useWebSearch);
        setSubQuestions(found.subQuestions);
        setSelectedItemId(null);
      }
    } else if (!activeReport && researchReports.length > 0) {
      setActiveReport(researchReports[0]);
      setDraftMarkdown(researchReports[0].markdownContent);
    }
  }, [selectedItemId, researchReports, activeReport, setSelectedItemId]);

  const handleGenerateSubQuestions = async () => {
    if (topic.trim().length < 3) return;
    setLoadingSubQ(true);
    setErrorMsg(null);
    const start = Date.now();
    try {
      const res = await generateSubQuestions({ topic: topic.trim(), depth, language, model, routingConfig });
      setSubQuestions(res.subQuestions);
      await handleRoutingMeta('research', 'subquestions', res.routingMeta);
      await recordUsage({
        module: 'research',
        action: 'subquestions',
        model: res.model || model,
        status: 'success',
        latencyMs: Date.now() - start,
      });
    } catch (err) {
      const apiErr = err as ApiErrorWithAttempts;
      const msg = apiErr instanceof Error ? apiErr.message : 'Failed';
      setErrorMsg(msg);
      await recordModelError('research', 'subquestions', msg, 'fast', apiErr.attempts);
      await recordUsage({
        module: 'research',
        action: 'subquestions',
        model,
        status: 'error',
        latencyMs: Date.now() - start,
      });
    } finally {
      setLoadingSubQ(false);
    }
  };

  const handleRunResearch = async () => {
    if (topic.trim().length < 3) return;
    setRunning(true);
    setErrorMsg(null);
    const start = Date.now();
    try {
      const res = await runResearchApi({
        topic: topic.trim(),
        depth,
        useWebSearch,
        subQuestions,
        language,
        model,
        routingConfig,
      });

      await handleRoutingMeta('research', 'research_report', res.routingMeta);

      const now = new Date().toISOString();
      const report: ResearchReport = {
        id: createId('rep'),
        projectId: null,
        topic: topic.trim(),
        depth,
        useWebSearch,
        subQuestions,
        overview: res.overview,
        facts: res.facts,
        inferences: res.inferences,
        hypotheses: res.hypotheses,
        synthesis: res.synthesis,
        sources: res.sources,
        markdownContent: res.markdownContent,
        modelUsed: res.routingMeta?.finalModel || res.model,
        fallbackFrom: res.routingMeta?.fallbackTriggered
          ? res.routingMeta.fallbackFrom || res.routingMeta.requestedModel
          : undefined,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      await saveResearch(report);
      setActiveReport(report);
      setDraftMarkdown(report.markdownContent);
      setActiveTab('overview');

      await recordUsage({
        module: 'research',
        action: 'research_report',
        model: res.model,
        status: 'success',
        latencyMs: Date.now() - start,
      });
      notify({ title: t.research.title, description: report.topic, variant: 'success' }, true);
    } catch (err) {
      const apiErr = err as ApiErrorWithAttempts;
      const msg = apiErr instanceof Error ? apiErr.message : 'Research failed';
      setErrorMsg(msg);
      await recordModelError(
        'research',
        'research_report',
        msg,
        depth === 'deep' ? 'deep' : 'balanced',
        apiErr.attempts
      );
      await recordUsage({
        module: 'research',
        action: 'research_report',
        model,
        status: 'error',
        latencyMs: Date.now() - start,
      });
      notify({ title: 'Research Error', description: msg, variant: 'error' }, true);
    } finally {
      setRunning(false);
    }
  };

  const handleSaveEdits = async () => {
    if (!activeReport) return;
    const updated: ResearchReport = {
      ...activeReport,
      markdownContent: draftMarkdown,
      updatedAt: new Date().toISOString(),
    };
    await saveResearch(updated);
    setActiveReport(updated);
    notify({ title: t.common.save, variant: 'success' });
  };

  const handleAssignProject = async (projectId: string | null) => {
    if (!activeReport) return;
    const updated: ResearchReport = {
      ...activeReport,
      projectId,
      updatedAt: new Date().toISOString(),
    };
    await saveResearch(updated);
    setActiveReport(updated);
    notify({ title: t.common.saveToProject, variant: 'success' });
  };

  const handleSaveToKnowledge = async () => {
    if (!activeReport) return;
    const now = new Date().toISOString();
    await saveKnowledge({
      id: createId('kb'),
      projectId: activeReport.projectId,
      sourceType: 'report',
      sourceId: activeReport.id,
      title: activeReport.topic,
      category: t.nav.research,
      tags: ['research', activeReport.depth],
      content: activeReport.markdownContent,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    notify({ title: t.common.saveToKnowledge, description: activeReport.topic, variant: 'success' }, true);
  };

  const handleDeleteReport = async (rep: ResearchReport) => {
    await softDelete('research_reports', rep);
    if (activeReport?.id === rep.id) {
      setActiveReport(null);
    }
    notify({ title: t.common.confirmDelete, description: rep.topic, variant: 'info' });
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left Column: Query Builder + History */}
      <div className="no-print xl:col-span-4 space-y-5">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {t.research.title}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.research.subtitle}</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.research.topicLabel}
            </label>
            <textarea
              rows={3}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={t.research.topicPlaceholder}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t.research.depthLabel}
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
              {(['quick', 'standard', 'deep'] as ResearchDepth[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDepth(d)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                    depth === d
                      ? 'bg-white dark:bg-slate-800 text-cyan-700 dark:text-cyan-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {t.research.depths[d]}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 cursor-pointer">
            <input
              type="checkbox"
              checked={useWebSearch}
              onChange={(e) => setUseWebSearch(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
            />
            <div className="text-xs">
              <span className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                {t.research.webSearchLabel}
              </span>
              <p className="mt-0.5 text-slate-500 dark:text-slate-400">{t.research.webSearchHint}</p>
            </div>
          </label>

          {/* Sub-questions Editor */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t.research.subQuestionsTitle}
              </span>
              <button
                type="button"
                onClick={handleGenerateSubQuestions}
                disabled={loadingSubQ || topic.trim().length < 3}
                className="inline-flex items-center gap-1 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline disabled:opacity-50"
              >
                <ListChecks className="h-3.5 w-3.5" />
                <span>{loadingSubQ ? t.common.loading : t.research.generateSubQ}</span>
              </button>
            </div>

            {subQuestions.map((sq, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={sq}
                  onChange={(e) =>
                    setSubQuestions((prev) => prev.map((item, i) => (i === idx ? e.target.value : item)))
                  }
                  className="flex-1 h-8 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
                />
                <button
                  type="button"
                  onClick={() => setSubQuestions((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-1 text-slate-400 hover:text-rose-500"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}

            <div className="flex gap-1.5">
              <input
                type="text"
                value={newSubQ}
                onChange={(e) => setNewSubQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newSubQ.trim()) {
                    setSubQuestions((prev) => [...prev, newSubQ.trim()]);
                    setNewSubQ('');
                  }
                }}
                placeholder={t.research.addSubQ}
                className="flex-1 h-8 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={() => {
                  if (newSubQ.trim()) {
                    setSubQuestions((prev) => [...prev, newSubQ.trim()]);
                    setNewSubQ('');
                  }
                }}
                className="px-2.5 h-8 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRunResearch}
            disabled={running || topic.trim().length < 3}
            className="w-full py-2.5 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            {running ? t.common.loading : t.research.runResearch}
          </button>

          {errorMsg && (
            <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              <button type="button" onClick={handleRunResearch} className="underline shrink-0">
                {t.common.retry}
              </button>
            </div>
          )}
        </section>

        {/* Saved Research Reports */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
          <h3 className="font-display text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
            {t.research.historyTitle} ({researchReports.length})
          </h3>
          {researchReports.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">{t.dashboard.noHistory}</p>
          ) : (
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {researchReports.map((rep) => (
                <div
                  key={rep.id}
                  className={`group flex items-center justify-between gap-2 p-2.5 rounded-lg border transition-colors cursor-pointer ${
                    activeReport?.id === rep.id
                      ? 'border-cyan-500/60 bg-cyan-50/60 dark:bg-cyan-950/25'
                      : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                  onClick={() => {
                    setActiveReport(rep);
                    setDraftMarkdown(rep.markdownContent);
                  }}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{rep.topic}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                      {t.research.depths[rep.depth]} · {rep.sources.length} sources
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteReport(rep);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500"
                    title={t.common.delete}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Report Viewer & Editor */}
      <div className="xl:col-span-8">
        {running ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-4 animate-pulse">
            <div className="h-7 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-36 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-36 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ) : !activeReport ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-12 text-center flex flex-col items-center justify-center min-h-[420px]">
            <Compass className="h-10 w-10 text-cyan-600 dark:text-cyan-400 mb-3" />
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">{t.research.emptyState}</p>
          </div>
        ) : (
          <article className="print-area rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
            {/* Report Header */}
            <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white leading-snug">
                    {activeReport.topic}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {t.research.depths[activeReport.depth]} ·{' '}
                    {activeReport.useWebSearch ? 'Google Search Grounded' : 'Analytical Synthesis'} ·{' '}
                    {new Date(activeReport.updatedAt).toLocaleString()}
                    {activeReport.modelUsed && (
                      <>
                        {' · '}
                        <span className={activeReport.fallbackFrom ? 'text-amber-600 dark:text-amber-400' : 'text-cyan-600 dark:text-cyan-400'}>
                          Model: {formatModelLabel(activeReport.modelUsed)}
                          {activeReport.fallbackFrom
                            ? ` (${t.settings.aiRouter.fallbackFromLabel} ${formatModelLabel(activeReport.fallbackFrom)})`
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
                        packetType: 'research_report',
                        title: activeReport.topic,
                        summary: activeReport.overview.slice(0, 1200),
                        contentMarkdown: activeReport.markdownContent,
                        citations: activeReport.sources.map((s) => ({ title: s.title, url: s.url })),
                        metadata: {
                          sourceRecordId: activeReport.id,
                          depth: activeReport.depth,
                          modelUsed: activeReport.modelUsed,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-500/20 transition-colors whitespace-nowrap"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>{t.ecosystem.sendToForge}</span>
                  </button>
                  <ExportMenu
                    filename={activeReport.topic.slice(0, 48)}
                    title={activeReport.topic}
                    markdown={activeReport.markdownContent}
                    docxSections={[
                      { heading: t.research.tabs.overview, paragraphs: [activeReport.overview] },
                      { heading: t.research.tabs.facts, bullets: activeReport.facts },
                      { heading: t.research.tabs.inferences, bullets: activeReport.inferences },
                      { heading: t.research.tabs.hypotheses, bullets: activeReport.hypotheses },
                      { heading: t.research.tabs.synthesis, paragraphs: [activeReport.synthesis] },
                      ...(activeReport.sources.length > 0
                        ? [
                            {
                              heading: t.research.tabs.sources,
                              bullets: activeReport.sources.map((s) => `${s.title}: ${s.url}`),
                            },
                          ]
                        : []),
                    ]}
                  />
                </div>
              </div>

              {/* Project Linking + Save to Knowledge */}
              <div className="no-print flex flex-wrap items-center gap-2.5">
                <select
                  value={activeReport.projectId ?? ''}
                  onChange={(e) => handleAssignProject(e.target.value || null)}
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

              {/* Section Tabs */}
              <div className="no-print flex flex-wrap gap-1 pt-1">
                {(
                  [
                    ['overview', t.research.tabs.overview],
                    ['facts', `${t.research.tabs.facts} (${activeReport.facts.length})`],
                    ['inferences', `${t.research.tabs.inferences} (${activeReport.inferences.length})`],
                    ['hypotheses', `${t.research.tabs.hypotheses} (${activeReport.hypotheses.length})`],
                    ['synthesis', t.research.tabs.synthesis],
                    ['sources', `${t.research.tabs.sources} (${activeReport.sources.length})`],
                    ['editor', t.research.tabs.editor],
                  ] as Array<[ReportTab, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      activeTab === key
                        ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Report Body */}
            <div className="p-5 sm:p-6">
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <MarkdownView content={activeReport.overview || activeReport.markdownContent} />
                  {activeReport.subQuestions.length > 0 && (
                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                      <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                        {t.research.subQuestionsTitle}
                      </h4>
                      <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                        {activeReport.subQuestions.map((sq, i) => (
                          <li key={i}>{sq}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'facts' && (
                <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                  {activeReport.facts.length === 0 ? (
                    <li className="text-slate-500">—</li>
                  ) : (
                    activeReport.facts.map((item, i) => (
                      <li key={i} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
                        <MarkdownView content={item} />
                      </li>
                    ))
                  )}
                </ul>
              )}

              {activeTab === 'inferences' && (
                <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                  {activeReport.inferences.length === 0 ? (
                    <li className="text-slate-500">—</li>
                  ) : (
                    activeReport.inferences.map((item, i) => (
                      <li key={i} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
                        <MarkdownView content={item} />
                      </li>
                    ))
                  )}
                </ul>
              )}

              {activeTab === 'hypotheses' && (
                <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                  {activeReport.hypotheses.length === 0 ? (
                    <li className="text-slate-500">—</li>
                  ) : (
                    activeReport.hypotheses.map((item, i) => (
                      <li key={i} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
                        <MarkdownView content={item} />
                      </li>
                    ))
                  )}
                </ul>
              )}

              {activeTab === 'synthesis' && (
                <MarkdownView content={activeReport.synthesis || activeReport.markdownContent} />
              )}

              {activeTab === 'sources' && (
                <div className="space-y-2.5">
                  {activeReport.sources.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">{t.research.noSources}</p>
                  ) : (
                    activeReport.sources.map((src, i) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-cyan-500/60 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            [{i + 1}] {src.title}
                          </p>
                          <p className="text-xs font-mono text-cyan-600 dark:text-cyan-400 truncate mt-0.5">
                            {src.url}
                          </p>
                        </div>
                        <ExternalLink className="h-4 w-4 text-slate-400 shrink-0" />
                      </a>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'editor' && (
                <div className="space-y-3">
                  <textarea
                    rows={16}
                    value={draftMarkdown}
                    onChange={(e) => setDraftMarkdown(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveEdits}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{t.common.save}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </article>
        )}
      </div>
    </div>
  );
}
