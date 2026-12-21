import {
  CheckCircle2,
  Circle,
  Clock,
  FolderKanban,
  MessageSquarePlus,
  Plus,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { streamChatApi, type ApiErrorWithAttempts } from '../../services/apiClient';
import { createId } from '../../services/storage';
import type { ChatMessage, Conversation, Project, ProjectTask, RoutingMeta } from '../../types/nexus';
import { MarkdownView } from '../ui/MarkdownView';

export function ProjectWorkspaceView() {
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
    comparisons,
    documents,
    decisions,
    knowledgeItems,
    conversations,
    messages,
    selectedItemId,
    setSelectedItemId,
    saveProject,
    saveConversation,
    saveMessage,
    softDelete,
    navigateToItem,
    recordUsage,
    notify,
  } = useWorkspace();

  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [creatingProject, setCreatingProject] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const [projectTab, setProjectTab] = useState<'overview' | 'chat' | 'assets' | 'notes'>('overview');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [draftNotes, setDraftNotes] = useState('');

  // Project Chat state
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [streamingMeta, setStreamingMeta] = useState<RoutingMeta | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedItemId) {
      const found = projects.find((p) => p.id === selectedItemId);
      if (found) {
        setActiveProject(found);
        setDraftNotes(found.notes);
        setCreatingProject(false);
        setSelectedItemId(null);
      }
    } else if (!activeProject && !creatingProject && projects.length > 0) {
      setActiveProject(projects[0]);
      setDraftNotes(projects[0].notes);
    }
  }, [selectedItemId, projects, activeProject, creatingProject, setSelectedItemId]);

  const projectConversations = useMemo(() => {
    if (!activeProject) return [];
    return conversations.filter((c) => c.projectId === activeProject.id);
  }, [conversations, activeProject]);

  useEffect(() => {
    if (projectConversations.length > 0 && !projectConversations.some((c) => c.id === activeConvId)) {
      setActiveConvId(projectConversations[0].id);
    } else if (projectConversations.length === 0) {
      setActiveConvId(null);
    }
  }, [projectConversations, activeConvId]);

  const activeMessages = useMemo(() => {
    if (!activeConvId) return [];
    return messages.filter((m) => m.conversationId === activeConvId);
  }, [messages, activeConvId]);

  const linkedAssets = useMemo(() => {
    if (!activeProject) {
      return { reports: [], comps: [], docs: [], decs: [], kbs: [] };
    }
    return {
      reports: researchReports.filter((r) => r.projectId === activeProject.id),
      comps: comparisons.filter((c) => c.projectId === activeProject.id),
      docs: documents.filter((d) => d.projectId === activeProject.id),
      decs: decisions.filter((d) => d.projectId === activeProject.id),
      kbs: knowledgeItems.filter((k) => k.projectId === activeProject.id),
    };
  }, [activeProject, researchReports, comparisons, documents, decisions, knowledgeItems]);

  const handleCreateProject = async () => {
    if (!newName.trim()) return;
    const now = new Date().toISOString();
    const project: Project = {
      id: createId('prj'),
      name: newName.trim(),
      description: newDesc.trim(),
      status: 'active',
      tasks: [],
      notes: '',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await saveProject(project);
    setActiveProject(project);
    setDraftNotes('');
    setCreatingProject(false);
    setNewName('');
    setNewDesc('');
    notify({ title: t.projects.newProject, description: project.name, variant: 'success' }, true);
  };

  const handleAddTask = async () => {
    if (!activeProject || !newTaskTitle.trim()) return;
    const task: ProjectTask = {
      id: createId('tsk'),
      title: newTaskTitle.trim(),
      status: 'todo',
      createdAt: new Date().toISOString(),
    };
    const updated: Project = {
      ...activeProject,
      tasks: [task, ...activeProject.tasks],
      updatedAt: new Date().toISOString(),
    };
    await saveProject(updated);
    setActiveProject(updated);
    setNewTaskTitle('');
  };

  const handleCycleTaskStatus = async (taskId: string) => {
    if (!activeProject) return;
    const nextMap: Record<ProjectTask['status'], ProjectTask['status']> = {
      todo: 'in_progress',
      in_progress: 'done',
      done: 'todo',
    };
    const updated: Project = {
      ...activeProject,
      tasks: activeProject.tasks.map((tk) => (tk.id === taskId ? { ...tk, status: nextMap[tk.status] } : tk)),
      updatedAt: new Date().toISOString(),
    };
    await saveProject(updated);
    setActiveProject(updated);
  };

  const handleRemoveTask = async (taskId: string) => {
    if (!activeProject) return;
    const updated: Project = {
      ...activeProject,
      tasks: activeProject.tasks.filter((tk) => tk.id !== taskId),
      updatedAt: new Date().toISOString(),
    };
    await saveProject(updated);
    setActiveProject(updated);
  };

  const handleSaveNotes = async () => {
    if (!activeProject) return;
    const updated: Project = {
      ...activeProject,
      notes: draftNotes,
      updatedAt: new Date().toISOString(),
    };
    await saveProject(updated);
    setActiveProject(updated);
    notify({ title: t.common.save, variant: 'success' });
  };

  const handleNewConversation = async () => {
    if (!activeProject) return null;
    const now = new Date().toISOString();
    const conv: Conversation = {
      id: createId('conv'),
      projectId: activeProject.id,
      title: `${activeProject.name} · ${projectConversations.length + 1}`,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await saveConversation(conv);
    setActiveConvId(conv.id);
    return conv.id;
  };

  const handleSendChat = async () => {
    if (!activeProject || !chatInput.trim() || streaming) return;

    let convId = activeConvId;
    if (!convId) {
      convId = await handleNewConversation();
    }
    if (!convId) return;

    const userText = chatInput.trim();
    setChatInput('');

    const userMsg: ChatMessage = {
      id: createId('msg'),
      conversationId: convId,
      role: 'user',
      content: userText,
      createdAt: new Date().toISOString(),
    };
    await saveMessage(userMsg);

    const historyForApi = [...activeMessages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const summaryContext = [
      `Notes:\n${activeProject.notes}`,
      linkedAssets.reports.map((r) => `Research "${r.topic}": ${r.overview}`).join('\n'),
      linkedAssets.docs.map((d) => `Document "${d.fileName}": ${d.summary}`).join('\n'),
      linkedAssets.decs.map((d) => `Decision "${d.problem}": ${d.recommendation.chosenOption}`).join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n');

    setStreaming(true);
    setStreamingText('');
    setStreamingMeta(null);
    setChatError(null);
    let accumulated = '';
    let resolvedMeta: RoutingMeta | undefined;
    const start = Date.now();

    try {
      const streamResult = await streamChatApi(
        {
          messages: historyForApi,
          projectContext: {
            name: activeProject.name,
            description: activeProject.description,
            summaryContext,
          },
          language,
          model,
          routingConfig,
        },
        (delta) => {
          accumulated += delta;
          setStreamingText(accumulated);
          chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        },
        (meta) => {
          resolvedMeta = meta;
          setStreamingMeta(meta);
          void handleRoutingMeta('projects', 'project_chat_stream', meta);
        }
      );

      const finalMeta = resolvedMeta || streamResult.routingMeta;
      const finalModel = finalMeta?.finalModel || streamResult.model || model;
      const fallbackFrom = finalMeta?.fallbackTriggered
        ? finalMeta.fallbackFrom || finalMeta.requestedModel
        : undefined;

      if (accumulated.trim()) {
        await saveMessage({
          id: createId('msg'),
          conversationId: convId,
          role: 'assistant',
          content: accumulated,
          modelUsed: finalModel,
          fallbackFrom,
          createdAt: new Date().toISOString(),
        });
      }

      await recordUsage({
        module: 'projects',
        action: 'project_chat_stream',
        model: finalModel,
        status: 'success',
        latencyMs: Date.now() - start,
      });
    } catch (err) {
      const apiErr = err as ApiErrorWithAttempts;
      const msg = apiErr instanceof Error ? apiErr.message : 'Streaming failed';
      setChatError(msg);
      await recordModelError('projects', 'project_chat_stream', msg, 'balanced', apiErr.attempts);
      notify({
        title: 'Chat Error',
        description: msg,
        variant: 'error',
      });
      await recordUsage({
        module: 'projects',
        action: 'project_chat_stream',
        model,
        status: 'error',
        latencyMs: Date.now() - start,
      });
    } finally {
      setStreaming(false);
      setStreamingText('');
      setStreamingMeta(null);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left: Project List */}
      <div className="no-print xl:col-span-4 space-y-4">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t.projects.title}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.projects.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCreatingProject(true);
                setActiveProject(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.projects.newProject}</span>
            </button>
          </div>

          <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
            {projects.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">{t.dashboard.noProjects}</p>
            ) : (
              projects.map((p) => (
                <div
                  key={p.id}
                  onClick={() => {
                    setActiveProject(p);
                    setDraftNotes(p.notes);
                    setCreatingProject(false);
                  }}
                  className={`group flex items-center justify-between gap-2 p-3 rounded-lg border cursor-pointer ${
                    activeProject?.id === p.id && !creatingProject
                      ? 'border-cyan-500/60 bg-cyan-50/60 dark:bg-cyan-950/25'
                      : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{p.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {t.projects.status[p.status]} ·{' '}
                      <span className="font-mono tabular-nums">{p.tasks.length} tasks</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void softDelete('projects', p);
                      if (activeProject?.id === p.id) setActiveProject(null);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Right: Project Workspace */}
      <div className="xl:col-span-8">
        {creatingProject ? (
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t.projects.newProject}
            </h3>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t.projects.namePlaceholder}
              className="w-full h-10 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
            <textarea
              rows={3}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder={t.projects.descPlaceholder}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-slate-100"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreatingProject(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={handleCreateProject}
                disabled={!newName.trim()}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium disabled:opacity-50"
              >
                {t.common.create}
              </button>
            </div>
          </section>
        ) : !activeProject ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-12 text-center flex flex-col items-center justify-center min-h-[420px]">
            <FolderKanban className="h-10 w-10 text-cyan-600 dark:text-cyan-400 mb-3" />
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">{t.projects.emptyState}</p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
            {/* Project Header */}
            <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    {activeProject.name}
                  </h2>
                  {activeProject.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{activeProject.description}</p>
                  )}
                </div>

                <select
                  value={activeProject.status}
                  onChange={async (e) => {
                    const updated: Project = {
                      ...activeProject,
                      status: e.target.value as Project['status'],
                      updatedAt: new Date().toISOString(),
                    };
                    await saveProject(updated);
                    setActiveProject(updated);
                  }}
                  className="h-8 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200 shrink-0"
                >
                  <option value="active">{t.projects.status.active}</option>
                  <option value="paused">{t.projects.status.paused}</option>
                  <option value="archived">{t.projects.status.archived}</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['overview', t.projects.tabs.overview],
                    ['chat', t.projects.tabs.chat],
                    ['assets', t.projects.tabs.assets],
                    ['notes', t.projects.tabs.notes],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setProjectTab(key)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      projectTab === key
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
              {projectTab === 'overview' && (
                <div className="space-y-4">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.projects.tasksTitle}
                  </h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleAddTask();
                      }}
                      placeholder={t.projects.addTaskPlaceholder}
                      className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={handleAddTask}
                      className="px-3.5 h-9 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeProject.tasks.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">—</p>
                    ) : (
                      activeProject.tasks.map((tk) => (
                        <div key={tk.id} className="py-2.5 flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => handleCycleTaskStatus(tk.id)}
                            className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                          >
                            {tk.status === 'done' ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                            ) : tk.status === 'in_progress' ? (
                              <Clock className="h-4 w-4 text-amber-500 shrink-0" />
                            ) : (
                              <Circle className="h-4 w-4 text-slate-400 shrink-0" />
                            )}
                            <span
                              className={`text-sm truncate ${
                                tk.status === 'done'
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {tk.title}
                            </span>
                          </button>

                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {t.projects.taskStatus[tk.status]}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveTask(tk.id)}
                              className="p-1 text-slate-400 hover:text-rose-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {projectTab === 'chat' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {projectConversations.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setActiveConvId(c.id)}
                          className={`px-2.5 py-1 rounded-md text-xs border ${
                            activeConvId === c.id
                              ? 'border-cyan-500 bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {c.title}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleNewConversation}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      <span>{t.projects.newChat}</span>
                    </button>
                  </div>

                  <div className="h-[380px] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-4">
                    {activeMessages.length === 0 && !streamingText && (
                      <p className="text-xs text-slate-500 text-center py-12">{t.projects.chatPlaceholder}</p>
                    )}

                    {activeMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm ${
                            m.role === 'user'
                              ? 'bg-cyan-600 text-white'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {m.role === 'user' ? (
                            <p className="whitespace-pre-wrap">{m.content}</p>
                          ) : (
                            <div className="space-y-1.5">
                              <MarkdownView content={m.content} />
                              {m.modelUsed && (
                                <p
                                  className={`text-[10px] font-mono ${
                                    m.fallbackFrom
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-slate-400 dark:text-slate-500'
                                  }`}
                                >
                                  Model: {formatModelLabel(m.modelUsed)}
                                  {m.fallbackFrom
                                    ? ` (${t.settings.aiRouter.fallbackFromLabel} ${formatModelLabel(m.fallbackFrom)})`
                                    : ''}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}

                    {streamingText && (
                      <div className="flex justify-start">
                        <div className="max-w-[85%] rounded-xl px-4 py-2.5 text-sm bg-white dark:bg-slate-900 border border-cyan-500/40 text-slate-800 dark:text-slate-200 space-y-1.5">
                          <MarkdownView content={streamingText} />
                          {streamingMeta && (
                            <p
                              className={`text-[10px] font-mono ${
                                streamingMeta.fallbackTriggered
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              Model: {streamingMeta.finalDisplayName}
                              {streamingMeta.fallbackTriggered
                                ? ` (${t.settings.aiRouter.fallbackFromLabel} ${formatModelLabel(streamingMeta.fallbackFrom || streamingMeta.requestedModel)})`
                                : ''}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                    <div ref={chatBottomRef} />
                  </div>

                  {chatError && (
                    <div className="p-2.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
                      {chatError}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendChat();
                        }
                      }}
                      placeholder={t.projects.chatPlaceholder}
                      className="flex-1 h-10 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      type="button"
                      onClick={handleSendChat}
                      disabled={streaming || !chatInput.trim()}
                      className="inline-flex items-center gap-1.5 px-4 h-10 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{t.projects.send}</span>
                    </button>
                  </div>
                </div>
              )}

              {projectTab === 'assets' && (
                <div className="space-y-4 text-sm">
                  {[
                    { title: t.nav.research, items: linkedAssets.reports.map((r) => ({ id: r.id, label: r.topic })), mod: 'research' as const },
                    { title: t.nav.compare, items: linkedAssets.comps.map((c) => ({ id: c.id, label: c.title })), mod: 'compare' as const },
                    { title: t.nav.documents, items: linkedAssets.docs.map((d) => ({ id: d.id, label: d.fileName })), mod: 'documents' as const },
                    { title: t.nav.decision, items: linkedAssets.decs.map((d) => ({ id: d.id, label: d.problem })), mod: 'decision' as const },
                    { title: t.nav.knowledge, items: linkedAssets.kbs.map((k) => ({ id: k.id, label: k.title })), mod: 'knowledge' as const },
                  ].map((group) => (
                    <div key={group.mod} className="space-y-1.5">
                      <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {group.title} ({group.items.length})
                      </h4>
                      {group.items.length === 0 ? (
                        <p className="text-xs text-slate-400">—</p>
                      ) : (
                        <div className="space-y-1">
                          {group.items.map((it) => (
                            <button
                              key={it.id}
                              type="button"
                              onClick={() => navigateToItem(group.mod, it.id)}
                              className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-cyan-500/60 text-xs font-medium text-slate-800 dark:text-slate-200"
                            >
                              {it.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {projectTab === 'notes' && (
                <div className="space-y-3">
                  <textarea
                    rows={14}
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveNotes}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{t.common.save}</span>
                    </button>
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
