import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getT } from '../i18n/translations';
import { fetchHealth, fetchModels, probeModelsApi } from '../services/apiClient';
import {
  createId,
  deleteRecordPermanently,
  getAllRecords,
  putRecord,
  restoreRecord,
  softDeleteRecord,
  type StoreName,
} from '../services/storage';
import type {
  AppNotification,
  ChatMessage,
  ComparisonRecord,
  Conversation,
  DecisionRecord,
  DocumentRecord,
  GeminiModelId,
  HealthStatus,
  KnowledgeItem,
  Language,
  ModelEventLog,
  ModelRegistryEntry,
  ModelRoutingConfig,
  ModuleId,
  Project,
  ResearchReport,
  RoutingAttempt,
  RoutingMeta,
  TaskTier,
  ThemeMode,
  ToastMessage,
  UsageLog,
} from '../types/nexus';

export const DEFAULT_MODEL_ORDER: GeminiModelId[] = [
  'gemini-4-hydrogen',
  'gemini-helium',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite',
];

export const DEFAULT_ENABLED_MODELS: Record<GeminiModelId, boolean> = {
  'gemini-4-hydrogen': true,
  'gemini-helium': true,
  'gemini-3.8-flash': true,
  'gemini-3.5-flash': true,
  'gemini-3.5-flash-lite': true,
  'gemini-2.5-flash-lite': false,
};

export const FALLBACK_MODEL_LABELS: Record<GeminiModelId, string> = {
  'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
  'gemini-helium': 'Gemini Helium',
  'gemini-3.8-flash': 'Gemini 3.8 Flash',
  'gemini-3.5-flash': 'Gemini 3.5 Flash',
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite',
  'gemini-2.5-flash-lite': 'Gemini 2.5 Flash-Lite',
};

const DEFAULT_ROUTING_CONFIG: ModelRoutingConfig = {
  mode: 'auto',
  primaryModelId: 'gemini-4-hydrogen',
  modelOrder: [...DEFAULT_MODEL_ORDER],
  enabledModels: { ...DEFAULT_ENABLED_MODELS },
};

const ROUTING_STORAGE_KEY = 'nexus_routing_config';

function loadRoutingConfig(): ModelRoutingConfig {
  try {
    const raw = localStorage.getItem(ROUTING_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ModelRoutingConfig>;
      const validSet = new Set<GeminiModelId>(DEFAULT_MODEL_ORDER);
      const order: GeminiModelId[] = [];
      if (Array.isArray(parsed.modelOrder)) {
        for (const id of parsed.modelOrder) {
          if (validSet.has(id as GeminiModelId) && !order.includes(id as GeminiModelId)) {
            order.push(id as GeminiModelId);
          }
        }
      }
      for (const id of DEFAULT_MODEL_ORDER) {
        if (!order.includes(id)) order.push(id);
      }

      const enabled: Record<GeminiModelId, boolean> = { ...DEFAULT_ENABLED_MODELS };
      if (parsed.enabledModels && typeof parsed.enabledModels === 'object') {
        for (const id of DEFAULT_MODEL_ORDER) {
          if (typeof parsed.enabledModels[id] === 'boolean') {
            enabled[id] = parsed.enabledModels[id];
          }
        }
      }

      const primary = validSet.has(parsed.primaryModelId as GeminiModelId)
        ? (parsed.primaryModelId as GeminiModelId)
        : 'gemini-4-hydrogen';

      return {
        mode: parsed.mode === 'manual' ? 'manual' : 'auto',
        primaryModelId: primary,
        modelOrder: order,
        enabledModels: enabled,
      };
    }
  } catch {
    // Ignore malformed local config and use safe default
  }

  const legacyModel = localStorage.getItem('nexus_model');
  if (legacyModel === 'gemini-helium' || legacyModel === 'gemini-4-hydrogen') {
    return {
      ...DEFAULT_ROUTING_CONFIG,
      primaryModelId: legacyModel,
    };
  }
  return { ...DEFAULT_ROUTING_CONFIG };
}

export interface ModelErrorStats {
  totalRequests: number;
  totalFallbacks: number;
  count503: number;
  count429: number;
  count404: number;
  count5xx: number;
  countAuth: number;
  count400: number;
}

interface WorkspaceContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: ReturnType<typeof getT>;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  model: GeminiModelId;
  setModel: (model: GeminiModelId) => void;

  routingConfig: ModelRoutingConfig;
  updateRoutingConfig: (updater: (prev: ModelRoutingConfig) => ModelRoutingConfig) => void;
  modelRegistry: ModelRegistryEntry[];
  probingAll: boolean;
  probingIds: string[];
  lastActiveModelId: GeminiModelId | null;
  lastRoutingMeta: RoutingMeta | null;
  refreshModels: () => Promise<void>;
  probeModel: (modelId: GeminiModelId) => Promise<ModelRegistryEntry | null>;
  probeAllModels: () => Promise<void>;
  modelEvents: ModelEventLog[];
  modelErrorStats: ModelErrorStats;
  handleRoutingMeta: (module: ModuleId, action: string, meta?: RoutingMeta) => Promise<void>;
  recordModelError: (
    module: ModuleId,
    action: string,
    errorMessage: string,
    taskTier?: TaskTier,
    attempts?: RoutingAttempt[]
  ) => Promise<void>;
  formatModelLabel: (modelId?: string) => string;

  activeModule: ModuleId;
  setActiveModule: (mod: ModuleId) => void;
  selectedItemId: string | null;
  setSelectedItemId: (id: string | null) => void;
  navigateToItem: (mod: ModuleId, itemId: string | null) => void;

  health: HealthStatus | null;
  healthLoading: boolean;
  refreshHealth: () => Promise<void>;

  loadingData: boolean;
  projects: Project[];
  researchReports: ResearchReport[];
  comparisons: ComparisonRecord[];
  documents: DocumentRecord[];
  decisions: DecisionRecord[];
  knowledgeItems: KnowledgeItem[];
  conversations: Conversation[];
  messages: ChatMessage[];
  usageLogs: UsageLog[];

  trashItems: Array<{
    store: StoreName;
    id: string;
    title: string;
    deletedAt: string;
    raw: unknown;
  }>;

  saveProject: (project: Project) => Promise<Project>;
  saveResearch: (report: ResearchReport) => Promise<ResearchReport>;
  saveComparison: (comp: ComparisonRecord) => Promise<ComparisonRecord>;
  saveDocument: (doc: DocumentRecord) => Promise<DocumentRecord>;
  saveDecision: (dec: DecisionRecord) => Promise<DecisionRecord>;
  saveKnowledge: (item: KnowledgeItem) => Promise<KnowledgeItem>;
  saveConversation: (conv: Conversation) => Promise<Conversation>;
  saveMessage: (msg: ChatMessage) => Promise<ChatMessage>;
  recordUsage: (entry: Omit<UsageLog, 'id' | 'createdAt'>) => Promise<void>;

  softDelete: (store: StoreName, item: { id: string; deletedAt: string | null }) => Promise<void>;
  restoreFromTrash: (store: StoreName, item: { id: string; deletedAt: string | null }) => Promise<void>;
  purgeFromTrash: (store: StoreName, id: string) => Promise<void>;
  reloadAllData: () => Promise<void>;

  notifications: AppNotification[];
  markAllNotificationsRead: () => void;
  toasts: ToastMessage[];
  notify: (toast: Omit<ToastMessage, 'id'>, alsoLogNotification?: boolean) => void;
  dismissToast: (id: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('nexus_language');
    return saved === 'en' ? 'en' : 'vi';
  });

  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('nexus_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [routingConfig, setRoutingConfig] = useState<ModelRoutingConfig>(loadRoutingConfig);
  const [modelRegistry, setModelRegistry] = useState<ModelRegistryEntry[]>([]);
  const [probingAll, setProbingAll] = useState(false);
  const [probingIds, setProbingIds] = useState<string[]>([]);
  const [lastActiveModelId, setLastActiveModelId] = useState<GeminiModelId | null>(null);
  const [lastRoutingMeta, setLastRoutingMeta] = useState<RoutingMeta | null>(null);

  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);

  const [loadingData, setLoadingData] = useState(true);
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [allReports, setAllReports] = useState<ResearchReport[]>([]);
  const [allComparisons, setAllComparisons] = useState<ComparisonRecord[]>([]);
  const [allDocuments, setAllDocuments] = useState<DocumentRecord[]>([]);
  const [allDecisions, setAllDecisions] = useState<DecisionRecord[]>([]);
  const [allKnowledge, setAllKnowledge] = useState<KnowledgeItem[]>([]);
  const [allConversations, setAllConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [usageLogs, setUsageLogs] = useState<UsageLog[]>([]);
  const [modelEvents, setModelEvents] = useState<ModelEventLog[]>([]);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const t = getT(language);
  const model = routingConfig.primaryModelId;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.lang = language;
  }, [theme, language]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('nexus_language', lang);
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    localStorage.setItem('nexus_theme', next);
  }, []);

  const updateRoutingConfig = useCallback((updater: (prev: ModelRoutingConfig) => ModelRoutingConfig) => {
    setRoutingConfig((prev) => {
      const next = updater(prev);
      localStorage.setItem(ROUTING_STORAGE_KEY, JSON.stringify(next));
      localStorage.setItem('nexus_model', next.primaryModelId);
      return next;
    });
  }, []);

  const setModel = useCallback(
    (m: GeminiModelId) => {
      updateRoutingConfig((prev) => ({
        ...prev,
        primaryModelId: m,
        enabledModels: { ...prev.enabledModels, [m]: true },
      }));
    },
    [updateRoutingConfig]
  );

  const formatModelLabel = useCallback(
    (modelId?: string) => {
      if (!modelId) return '';
      const entry = modelRegistry.find((m) => m.id === modelId);
      if (entry) return entry.displayName;
      return FALLBACK_MODEL_LABELS[modelId as GeminiModelId] ?? modelId;
    },
    [modelRegistry]
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (toast: Omit<ToastMessage, 'id'>, alsoLogNotification = false) => {
      const id = createId('toast');
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((tItem) => tItem.id !== id));
      }, 5000);

      if (alsoLogNotification) {
        setNotifications((prev) => [
          {
            id: createId('notif'),
            title: toast.title,
            message: toast.description ?? '',
            type: toast.variant,
            read: false,
            createdAt: new Date().toISOString(),
          },
          ...prev.slice(0, 29),
        ]);
      }
    },
    []
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const refreshModels = useCallback(async () => {
    try {
      const res = await fetchModels();
      if (Array.isArray(res.models)) {
        setModelRegistry(res.models);
      }
    } catch {
      // Keep existing registry if transient network failure
    }
  }, []);

  const refreshHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const status = await fetchHealth();
      setHealth(status);
      if (Array.isArray(status.models)) {
        setModelRegistry(status.models);
      }
    } catch {
      setHealth({
        ok: false,
        aiConfigured: false,
        defaultModel: 'gemini-4-hydrogen',
        availableModels: ['gemini-4-hydrogen', 'gemini-helium'],
        timestamp: new Date().toISOString(),
      });
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const probeModel = useCallback(
    async (modelId: GeminiModelId): Promise<ModelRegistryEntry | null> => {
      setProbingIds((prev) => (prev.includes(modelId) ? prev : [...prev, modelId]));
      try {
        const res = await probeModelsApi({ modelId, language });
        if (Array.isArray(res.models)) {
          setModelRegistry(res.models);
        }
        const entry = res.probed ?? res.models?.find((m) => m.id === modelId) ?? null;
        if (entry) {
          if (entry.availabilityStatus === 'available') {
            notify({
              title: `${t.settings.aiRouter.probeSuccess}: ${entry.displayName}`,
              description: entry.lastLatencyMs != null ? `${entry.lastLatencyMs} ms` : undefined,
              variant: 'success',
            });
          } else {
            notify({
              title: `${t.settings.aiRouter.probeFailed}: ${entry.displayName}`,
              description: entry.lastErrorMessage || entry.availabilityStatus,
              variant: 'warning',
            });
          }
        }
        return entry;
      } catch (err) {
        notify({
          title: t.settings.aiRouter.probeFailed,
          description: err instanceof Error ? err.message : undefined,
          variant: 'error',
        });
        return null;
      } finally {
        setProbingIds((prev) => prev.filter((id) => id !== modelId));
      }
    },
    [language, notify, t.settings.aiRouter.probeFailed, t.settings.aiRouter.probeSuccess]
  );

  const probeAllModels = useCallback(async () => {
    setProbingAll(true);
    try {
      const res = await probeModelsApi({ language });
      if (Array.isArray(res.models)) {
        setModelRegistry(res.models);
        const okCount = res.models.filter((m) => m.availabilityStatus === 'available').length;
        notify(
          {
            title: `${okCount}/${res.models.length} model ${t.settings.aiRouter.statuses.available.toLowerCase()}`,
            variant: okCount > 0 ? 'success' : 'warning',
          },
          true
        );
      }
    } catch (err) {
      notify({
        title: t.settings.aiRouter.probeFailed,
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setProbingAll(false);
    }
  }, [language, notify, t.settings.aiRouter.probeFailed, t.settings.aiRouter.statuses.available]);

  const handleRoutingMeta = useCallback(
    async (module: ModuleId, action: string, meta?: RoutingMeta) => {
      if (!meta) return;
      setLastActiveModelId(meta.finalModel);
      setLastRoutingMeta(meta);

      const event: ModelEventLog = {
        id: createId('mev'),
        module,
        action,
        taskTier: meta.taskTier,
        requestedModel: meta.requestedModel,
        finalModel: meta.finalModel,
        finalDisplayName: meta.finalDisplayName,
        fallbackTriggered: meta.fallbackTriggered,
        attempts: meta.attempts,
        noticeMessage: meta.noticeMessage,
        status: 'success',
        totalLatencyMs: meta.totalLatencyMs,
        createdAt: new Date().toISOString(),
      };

      await putRecord('model_events', event);
      setModelEvents((prev) => [event, ...prev].slice(0, 500));

      if (meta.fallbackTriggered) {
        const notice =
          meta.noticeMessage ||
          (language === 'vi'
            ? `${formatModelLabel(meta.fallbackFrom || meta.requestedModel)} gặp sự cố. NEXUS đang chuyển sang ${meta.finalDisplayName}.`
            : `${formatModelLabel(meta.fallbackFrom || meta.requestedModel)} encountered an issue. NEXUS switched to ${meta.finalDisplayName}.`);

        notify(
          {
            title: language === 'vi' ? 'Đã tự động chuyển model AI' : 'Automatic model fallback',
            description: notice,
            variant: 'warning',
          },
          true
        );
      }

      // Sync live availability statuses observed by the server router
      void refreshModels();
    },
    [formatModelLabel, language, notify, refreshModels]
  );

  const recordModelError = useCallback(
    async (
      module: ModuleId,
      action: string,
      errorMessage: string,
      taskTier: TaskTier = 'balanced',
      attempts: RoutingAttempt[] = []
    ) => {
      const event: ModelEventLog = {
        id: createId('mev'),
        module,
        action,
        taskTier,
        requestedModel: routingConfig.primaryModelId,
        finalModel: attempts[attempts.length - 1]?.modelId || routingConfig.primaryModelId,
        fallbackTriggered: new Set(attempts.map((a) => a.modelId)).size > 1,
        attempts,
        status: 'error',
        totalLatencyMs: attempts.reduce((sum, a) => sum + (a.latencyMs || 0), 0),
        errorSummary: errorMessage,
        createdAt: new Date().toISOString(),
      };

      await putRecord('model_events', event);
      setModelEvents((prev) => [event, ...prev].slice(0, 500));
      void refreshModels();
    },
    [refreshModels, routingConfig.primaryModelId]
  );

  const modelErrorStats = useMemo<ModelErrorStats>(() => {
    const stats: ModelErrorStats = {
      totalRequests: modelEvents.length,
      totalFallbacks: 0,
      count503: 0,
      count429: 0,
      count404: 0,
      count5xx: 0,
      countAuth: 0,
      count400: 0,
    };

    for (const ev of modelEvents) {
      if (ev.fallbackTriggered) stats.totalFallbacks += 1;
      for (const att of ev.attempts || []) {
        if (att.action === 'success') continue;
        if (att.statusCode === 503) stats.count503 += 1;
        else if (att.statusCode === 429) stats.count429 += 1;
        else if (att.statusCode === 404) stats.count404 += 1;
        else if (att.statusCode === 500 || att.statusCode === 502 || att.statusCode === 504) stats.count5xx += 1;
        else if (att.statusCode === 401 || att.statusCode === 403) stats.countAuth += 1;
        else if (att.statusCode === 400) stats.count400 += 1;
      }
    }

    return stats;
  }, [modelEvents]);

  const reloadAllData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [p, r, c, d, dec, k, conv, msg, logs, mEvents] = await Promise.all([
        getAllRecords<Project>('projects'),
        getAllRecords<ResearchReport>('research_reports'),
        getAllRecords<ComparisonRecord>('comparisons'),
        getAllRecords<DocumentRecord>('documents'),
        getAllRecords<DecisionRecord>('decisions'),
        getAllRecords<KnowledgeItem>('knowledge_items'),
        getAllRecords<Conversation>('conversations'),
        getAllRecords<ChatMessage>('messages'),
        getAllRecords<UsageLog>('usage_logs'),
        getAllRecords<ModelEventLog>('model_events'),
      ]);

      const byUpdatedDesc = <T extends { updatedAt?: string; createdAt: string }>(arr: T[]) =>
        [...arr].sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));

      setAllProjects(byUpdatedDesc(p));
      setAllReports(byUpdatedDesc(r));
      setAllComparisons(byUpdatedDesc(c));
      setAllDocuments(byUpdatedDesc(d));
      setAllDecisions(byUpdatedDesc(dec));
      setAllKnowledge(byUpdatedDesc(k));
      setAllConversations(byUpdatedDesc(conv));
      setMessages([...msg].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      setUsageLogs([...logs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));

      const sortedEvents = [...mEvents].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setModelEvents(sortedEvents);
      if (sortedEvents[0]?.status === 'success') {
        const lastSuccessId = sortedEvents[0].finalModel as GeminiModelId;
        if (DEFAULT_MODEL_ORDER.includes(lastSuccessId)) {
          setLastActiveModelId(lastSuccessId);
        }
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
    void reloadAllData();
  }, [refreshHealth, reloadAllData]);

  const navigateToItem = useCallback((mod: ModuleId, itemId: string | null) => {
    setActiveModule(mod);
    setSelectedItemId(itemId);
  }, []);

  const saveProject = useCallback(async (project: Project) => {
    const saved = await putRecord('projects', project);
    setAllProjects((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)]);
    return saved;
  }, []);

  const saveResearch = useCallback(async (report: ResearchReport) => {
    const saved = await putRecord('research_reports', report);
    setAllReports((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)]);
    return saved;
  }, []);

  const saveComparison = useCallback(async (comp: ComparisonRecord) => {
    const saved = await putRecord('comparisons', comp);
    setAllComparisons((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)]);
    return saved;
  }, []);

  const saveDocument = useCallback(async (doc: DocumentRecord) => {
    const saved = await putRecord('documents', doc);
    setAllDocuments((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)]);
    return saved;
  }, []);

  const saveDecision = useCallback(async (dec: DecisionRecord) => {
    const saved = await putRecord('decisions', dec);
    setAllDecisions((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)]);
    return saved;
  }, []);

  const saveKnowledge = useCallback(async (item: KnowledgeItem) => {
    const saved = await putRecord('knowledge_items', item);
    setAllKnowledge((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)]);
    return saved;
  }, []);

  const saveConversation = useCallback(async (conv: Conversation) => {
    const saved = await putRecord('conversations', conv);
    setAllConversations((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)]);
    return saved;
  }, []);

  const saveMessage = useCallback(async (msg: ChatMessage) => {
    const saved = await putRecord('messages', msg);
    setMessages((prev) => [...prev.filter((x) => x.id !== saved.id), saved]);
    return saved;
  }, []);

  const recordUsage = useCallback(async (entry: Omit<UsageLog, 'id' | 'createdAt'>) => {
    const log: UsageLog = {
      ...entry,
      id: createId('log'),
      createdAt: new Date().toISOString(),
    };
    await putRecord('usage_logs', log);
    setUsageLogs((prev) => [log, ...prev]);
  }, []);

  const softDelete = useCallback(
    async (store: StoreName, item: { id: string; deletedAt: string | null }) => {
      await softDeleteRecord(store, item);
      await reloadAllData();
    },
    [reloadAllData]
  );

  const restoreFromTrash = useCallback(
    async (store: StoreName, item: { id: string; deletedAt: string | null }) => {
      await restoreRecord(store, item);
      await reloadAllData();
    },
    [reloadAllData]
  );

  const purgeFromTrash = useCallback(
    async (store: StoreName, id: string) => {
      await deleteRecordPermanently(store, id);
      await reloadAllData();
    },
    [reloadAllData]
  );

  const projects = allProjects.filter((x) => !x.deletedAt);
  const researchReports = allReports.filter((x) => !x.deletedAt);
  const comparisons = allComparisons.filter((x) => !x.deletedAt);
  const documents = allDocuments.filter((x) => !x.deletedAt);
  const decisions = allDecisions.filter((x) => !x.deletedAt);
  const knowledgeItems = allKnowledge.filter((x) => !x.deletedAt);
  const conversations = allConversations.filter((x) => !x.deletedAt);

  const trashItems = [
    ...allProjects.filter((x) => x.deletedAt).map((x) => ({ store: 'projects' as const, id: x.id, title: x.name, deletedAt: x.deletedAt!, raw: x })),
    ...allReports.filter((x) => x.deletedAt).map((x) => ({ store: 'research_reports' as const, id: x.id, title: x.topic, deletedAt: x.deletedAt!, raw: x })),
    ...allComparisons.filter((x) => x.deletedAt).map((x) => ({ store: 'comparisons' as const, id: x.id, title: x.title, deletedAt: x.deletedAt!, raw: x })),
    ...allDocuments.filter((x) => x.deletedAt).map((x) => ({ store: 'documents' as const, id: x.id, title: x.fileName, deletedAt: x.deletedAt!, raw: x })),
    ...allDecisions.filter((x) => x.deletedAt).map((x) => ({ store: 'decisions' as const, id: x.id, title: x.problem, deletedAt: x.deletedAt!, raw: x })),
    ...allKnowledge.filter((x) => x.deletedAt).map((x) => ({ store: 'knowledge_items' as const, id: x.id, title: x.title, deletedAt: x.deletedAt!, raw: x })),
    ...allConversations.filter((x) => x.deletedAt).map((x) => ({ store: 'conversations' as const, id: x.id, title: x.title, deletedAt: x.deletedAt!, raw: x })),
  ].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));

  return (
    <WorkspaceContext.Provider
      value={{
        language,
        setLanguage,
        t,
        theme,
        setTheme,
        model,
        setModel,
        routingConfig,
        updateRoutingConfig,
        modelRegistry,
        probingAll,
        probingIds,
        lastActiveModelId,
        lastRoutingMeta,
        refreshModels,
        probeModel,
        probeAllModels,
        modelEvents,
        modelErrorStats,
        handleRoutingMeta,
        recordModelError,
        formatModelLabel,
        activeModule,
        setActiveModule,
        selectedItemId,
        setSelectedItemId,
        navigateToItem,
        health,
        healthLoading,
        refreshHealth,
        loadingData,
        projects,
        researchReports,
        comparisons,
        documents,
        decisions,
        knowledgeItems,
        conversations,
        messages,
        usageLogs,
        trashItems,
        saveProject,
        saveResearch,
        saveComparison,
        saveDocument,
        saveDecision,
        saveKnowledge,
        saveConversation,
        saveMessage,
        recordUsage,
        softDelete,
        restoreFromTrash,
        purgeFromTrash,
        reloadAllData,
        notifications,
        markAllNotificationsRead,
        toasts,
        notify,
        dismissToast,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
