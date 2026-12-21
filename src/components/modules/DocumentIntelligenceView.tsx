import { BookmarkPlus, FileSearch, Layers, Send, Trash2, Upload } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useEcosystem } from '../../context/EcosystemContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { askDocumentsApi, uploadDocumentApi, type ApiErrorWithAttempts } from '../../services/apiClient';
import { createId } from '../../services/storage';
import type { DocumentRecord } from '../../types/nexus';
import { ExportMenu } from '../ui/ExportMenu';
import { MarkdownView } from '../ui/MarkdownView';

export function DocumentIntelligenceView() {
  const {
    t,
    language,
    model,
    routingConfig,
    handleRoutingMeta,
    recordModelError,
    formatModelLabel,
    projects,
    documents,
    selectedItemId,
    setSelectedItemId,
    saveDocument,
    saveKnowledge,
    softDelete,
    recordUsage,
    notify,
  } = useWorkspace();
  const { openSendToForge } = useEcosystem();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeDoc, setActiveDoc] = useState<DocumentRecord | null>(null);
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [docTab, setDocTab] = useState<'summary' | 'extracted' | 'qa'>('summary');

  const [qaMode, setQaMode] = useState<'qa' | 'compare'>('qa');
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [latestCompareResult, setLatestCompareResult] = useState<{
    question: string;
    answer: string;
    citations: Array<{ fileName: string; locationRef: string; excerpt: string }>;
    modelUsed?: string;
    fallbackFrom?: string;
  } | null>(null);

  useEffect(() => {
    if (selectedItemId) {
      const found = documents.find((d) => d.id === selectedItemId);
      if (found) {
        setActiveDoc(found);
        setSelectedCompareIds([found.id]);
        setSelectedItemId(null);
      }
    } else if (!activeDoc && documents.length > 0) {
      setActiveDoc(documents[0]);
      setSelectedCompareIds([documents[0].id]);
    }
  }, [selectedItemId, documents, activeDoc, setSelectedItemId]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 12 * 1024 * 1024) {
      setErrorMsg(language === 'vi' ? 'File vượt quá giới hạn 12 MB.' : 'File exceeds 12 MB size limit.');
      return;
    }

    setUploading(true);
    setErrorMsg(null);
    const start = Date.now();
    try {
      const res = await uploadDocumentApi({ file, language, model, routingConfig });
      await handleRoutingMeta('documents', 'extract_document', res.routingMeta);

      const now = new Date().toISOString();
      const docRecord: DocumentRecord = {
        id: createId('doc'),
        projectId: null,
        fileName: res.fileName,
        mimeType: res.mimeType,
        sizeBytes: res.sizeBytes,
        extractedText: res.extractedText,
        summary: res.summary,
        keyFindings: res.keyFindings,
        modelUsed: res.routingMeta?.finalModel || res.model,
        fallbackFrom: res.routingMeta?.fallbackTriggered
          ? res.routingMeta.fallbackFrom || res.routingMeta.requestedModel
          : undefined,
        qaHistory: [],
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      await saveDocument(docRecord);
      setActiveDoc(docRecord);
      setSelectedCompareIds((prev) => (prev.includes(docRecord.id) ? prev : [docRecord.id, ...prev]));
      setDocTab('summary');

      await recordUsage({
        module: 'documents',
        action: 'extract_document',
        model: res.model,
        status: 'success',
        latencyMs: Date.now() - start,
      });
      notify({ title: t.documents.title, description: docRecord.fileName, variant: 'success' }, true);
    } catch (err) {
      const apiErr = err as ApiErrorWithAttempts;
      const msg = apiErr instanceof Error ? apiErr.message : 'Upload failed';
      setErrorMsg(msg);
      await recordModelError('documents', 'extract_document', msg, 'balanced', apiErr.attempts);
      await recordUsage({
        module: 'documents',
        action: 'extract_document',
        model,
        status: 'error',
        latencyMs: Date.now() - start,
      });
      notify({ title: 'Document Error', description: msg, variant: 'error' }, true);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAsk = async () => {
    const targetIds = selectedCompareIds.length > 0 ? selectedCompareIds : activeDoc ? [activeDoc.id] : [];
    const targetDocs = documents.filter((d) => targetIds.includes(d.id));
    if (targetDocs.length === 0 || question.trim().length < 2) return;

    setAsking(true);
    setErrorMsg(null);
    const start = Date.now();
    try {
      const res = await askDocumentsApi({
        documents: targetDocs.map((d) => ({ fileName: d.fileName, extractedText: d.extractedText })),
        question: question.trim(),
        mode: qaMode,
        language,
        model,
        routingConfig,
      });

      const actionName = qaMode === 'compare' ? 'compare_documents' : 'qa_documents';
      await handleRoutingMeta('documents', actionName, res.routingMeta);
      const modelUsed = res.routingMeta?.finalModel || res.model;
      const fallbackFrom = res.routingMeta?.fallbackTriggered
        ? res.routingMeta.fallbackFrom || res.routingMeta.requestedModel
        : undefined;

      if (qaMode === 'compare' || targetDocs.length > 1) {
        setLatestCompareResult({
          question: question.trim(),
          answer: res.answer,
          citations: res.citations,
          modelUsed,
          fallbackFrom,
        });
      } else if (activeDoc) {
        const updated: DocumentRecord = {
          ...activeDoc,
          qaHistory: [
            {
              id: createId('qa'),
              question: question.trim(),
              answer: res.answer,
              citations: res.citations,
              modelUsed,
              fallbackFrom,
              createdAt: new Date().toISOString(),
            },
            ...activeDoc.qaHistory,
          ],
          updatedAt: new Date().toISOString(),
        };
        await saveDocument(updated);
        setActiveDoc(updated);
      }
      setQuestion('');

      await recordUsage({
        module: 'documents',
        action: actionName,
        model: res.model,
        status: 'success',
        latencyMs: Date.now() - start,
      });
    } catch (err) {
      const apiErr = err as ApiErrorWithAttempts;
      const msg = apiErr instanceof Error ? apiErr.message : 'Query failed';
      setErrorMsg(msg);
      await recordModelError(
        'documents',
        qaMode === 'compare' ? 'compare_documents' : 'qa_documents',
        msg,
        'balanced',
        apiErr.attempts
      );
      await recordUsage({
        module: 'documents',
        action: 'qa_documents',
        model,
        status: 'error',
        latencyMs: Date.now() - start,
      });
    } finally {
      setAsking(false);
    }
  };

  const toggleSelectDoc = (id: string) => {
    setSelectedCompareIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSaveToKnowledge = async () => {
    if (!activeDoc) return;
    const now = new Date().toISOString();
    const content = [
      `## ${t.documents.summaryTitle}\n${activeDoc.summary}`,
      `## ${t.documents.findingsTitle}\n${activeDoc.keyFindings.map((f) => `- [${f.locationRef}] ${f.point}`).join('\n')}`,
    ].join('\n\n');

    await saveKnowledge({
      id: createId('kb'),
      projectId: activeDoc.projectId,
      sourceType: 'document',
      sourceId: activeDoc.id,
      title: activeDoc.fileName,
      category: t.nav.documents,
      tags: ['document'],
      content,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    notify({ title: t.common.saveToKnowledge, description: activeDoc.fileName, variant: 'success' }, true);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left: Upload & Document List */}
      <div className="no-print xl:col-span-4 space-y-5">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {t.documents.title}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.documents.subtitle}</p>
          </div>

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-cyan-500 bg-slate-50/70 dark:bg-slate-900/50 flex flex-col items-center justify-center text-center gap-2 transition-colors disabled:opacity-60"
          >
            <Upload className="h-6 w-6 text-cyan-600 dark:text-cyan-400" />
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
              {uploading ? t.documents.uploading : t.documents.uploadZone}
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
            onChange={handleFileUpload}
            className="hidden"
          />

          {errorMsg && (
            <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              {docTab === 'qa' && question.trim().length >= 2 && (
                <button type="button" onClick={handleAsk} className="underline shrink-0">
                  {t.common.retry}
                </button>
              )}
            </div>
          )}
        </section>

        {/* Saved Docs List with Multi-Select */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.documents.savedDocs} ({documents.length})
            </h3>
            <span className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
              {selectedCompareIds.length} selected
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.documents.selectDocsHint}</p>

          {documents.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">{t.dashboard.noHistory}</p>
          ) : (
            <div className="space-y-1.5 max-h-80 overflow-y-auto">
              {documents.map((d) => (
                <div
                  key={d.id}
                  onClick={() => setActiveDoc(d)}
                  className={`group flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer ${
                    activeDoc?.id === d.id
                      ? 'border-cyan-500/60 bg-cyan-50/60 dark:bg-cyan-950/25'
                      : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selectedCompareIds.includes(d.id)}
                    onChange={() => toggleSelectDoc(d.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{d.fileName}</p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {(d.sizeBytes / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void softDelete('documents', d);
                      if (activeDoc?.id === d.id) setActiveDoc(null);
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

      {/* Right: Summary, Extracted Text & Q&A */}
      <div className="xl:col-span-8">
        {!activeDoc ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-12 text-center flex flex-col items-center justify-center min-h-[420px]">
            <FileSearch className="h-10 w-10 text-cyan-600 dark:text-cyan-400 mb-3" />
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">{t.documents.emptyState}</p>
          </div>
        ) : (
          <div className="print-area rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {activeDoc.fileName}
                  </h2>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {activeDoc.mimeType} · {(activeDoc.sizeBytes / 1024).toFixed(1)} KB
                    {activeDoc.modelUsed && (
                      <>
                        {' · '}
                        <span className={activeDoc.fallbackFrom ? 'text-amber-600 dark:text-amber-400' : 'text-cyan-600 dark:text-cyan-400'}>
                          Model: {formatModelLabel(activeDoc.modelUsed)}
                          {activeDoc.fallbackFrom
                            ? ` (${t.settings.aiRouter.fallbackFromLabel} ${formatModelLabel(activeDoc.fallbackFrom)})`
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
                        packetType: 'document_summary',
                        title: activeDoc.fileName,
                        summary: activeDoc.summary.slice(0, 1200),
                        contentMarkdown: `# ${activeDoc.fileName}\n\n## ${t.documents.summaryTitle}\n${activeDoc.summary}\n\n## ${t.documents.findingsTitle}\n${activeDoc.keyFindings.map((f) => `- [${f.locationRef}] ${f.point}`).join('\n')}`,
                        citations: activeDoc.keyFindings.map((f) => ({
                          title: f.point.slice(0, 120),
                          locationRef: `${activeDoc.fileName} · ${f.locationRef}`,
                        })),
                        metadata: {
                          sourceRecordId: activeDoc.id,
                          modelUsed: activeDoc.modelUsed,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-500/20 transition-colors whitespace-nowrap"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>{t.ecosystem.sendToForge}</span>
                  </button>
                  <ExportMenu
                    filename={`summary-${activeDoc.fileName}`}
                    title={activeDoc.fileName}
                    markdown={`# ${activeDoc.fileName}\n\n## ${t.documents.summaryTitle}\n${activeDoc.summary}\n\n## ${t.documents.findingsTitle}\n${activeDoc.keyFindings.map((f) => `- [${f.locationRef}] ${f.point}`).join('\n')}`}
                    docxSections={[
                      { heading: t.documents.summaryTitle, paragraphs: [activeDoc.summary] },
                      {
                        heading: t.documents.findingsTitle,
                        bullets: activeDoc.keyFindings.map((f) => `[${f.locationRef}] ${f.point}`),
                      },
                    ]}
                  />
                </div>
              </div>

              <div className="no-print flex flex-wrap items-center gap-2.5">
                <select
                  value={activeDoc.projectId ?? ''}
                  onChange={async (e) => {
                    const updated = { ...activeDoc, projectId: e.target.value || null, updatedAt: new Date().toISOString() };
                    setActiveDoc(updated);
                    await saveDocument(updated);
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

              <div className="no-print flex gap-1">
                {(
                  [
                    ['summary', t.documents.summaryTitle],
                    ['extracted', t.documents.extractedTitle],
                    ['qa', t.documents.qaTitle],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDocTab(key)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                      docTab === key
                        ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-5 sm:p-6">
              {docTab === 'summary' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
                      {t.documents.summaryTitle}
                    </h3>
                    <MarkdownView content={activeDoc.summary} />
                  </div>

                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.documents.findingsTitle}
                    </h3>
                    {activeDoc.keyFindings.map((f, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-sm"
                      >
                        <p className="font-mono text-[11px] text-cyan-600 dark:text-cyan-400 mb-1">
                          {f.locationRef}
                        </p>
                        <p className="text-slate-800 dark:text-slate-200">{f.point}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {docTab === 'extracted' && (
                <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 max-h-[60vh] overflow-y-auto">
                  {activeDoc.extractedText}
                </pre>
              )}

              {docTab === 'qa' && (
                <div className="space-y-5">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setQaMode('qa')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border ${
                        qaMode === 'qa'
                          ? 'border-cyan-500 bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {t.documents.modeQa}
                    </button>
                    <button
                      type="button"
                      onClick={() => setQaMode('compare')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border ${
                        qaMode === 'compare'
                          ? 'border-cyan-500 bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {t.documents.modeCompare} ({selectedCompareIds.length})
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleAsk();
                      }}
                      placeholder={t.documents.askPlaceholder}
                      className="flex-1 h-10 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      type="button"
                      onClick={handleAsk}
                      disabled={asking || question.trim().length < 2}
                      className="inline-flex items-center gap-1.5 px-4 h-10 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium disabled:opacity-50 whitespace-nowrap"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{asking ? t.common.loading : t.documents.askButton}</span>
                    </button>
                  </div>

                  {latestCompareResult && (
                    <div className="p-4 rounded-xl border border-cyan-500/40 bg-cyan-50/30 dark:bg-cyan-950/20 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                          {latestCompareResult.question}
                        </p>
                        {latestCompareResult.modelUsed && (
                          <span className={`font-mono text-[11px] ${latestCompareResult.fallbackFrom ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>
                            {formatModelLabel(latestCompareResult.modelUsed)}
                            {latestCompareResult.fallbackFrom
                              ? ` (${t.settings.aiRouter.fallbackFromLabel} ${formatModelLabel(latestCompareResult.fallbackFrom)})`
                              : ''}
                          </span>
                        )}
                      </div>
                      <MarkdownView content={latestCompareResult.answer} />
                      {latestCompareResult.citations.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                          <p className="text-[11px] font-semibold text-slate-500">{t.documents.citationsTitle}</p>
                          {latestCompareResult.citations.map((cit, i) => (
                            <div key={i} className="text-xs text-slate-600 dark:text-slate-400">
                              <span className="font-mono text-cyan-600 dark:text-cyan-400">
                                {cit.fileName} · {cit.locationRef}:
                              </span>{' '}
                              “{cit.excerpt}”
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-3">
                    {activeDoc.qaHistory.map((qa) => (
                      <div
                        key={qa.id}
                        className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{qa.question}</p>
                          {qa.modelUsed && (
                            <span className={`font-mono text-[11px] ${qa.fallbackFrom ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>
                              {formatModelLabel(qa.modelUsed)}
                              {qa.fallbackFrom
                                ? ` (${t.settings.aiRouter.fallbackFromLabel} ${formatModelLabel(qa.fallbackFrom)})`
                                : ''}
                            </span>
                          )}
                        </div>
                        <MarkdownView content={qa.answer} />
                        {qa.citations.length > 0 && (
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                            {qa.citations.map((cit, i) => (
                              <p key={i} className="text-xs text-slate-500 dark:text-slate-400">
                                <span className="font-mono text-cyan-600 dark:text-cyan-400">
                                  [{cit.locationRef}]
                                </span>{' '}
                                {cit.excerpt}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
