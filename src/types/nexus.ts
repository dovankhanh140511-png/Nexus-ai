export type Language = 'vi' | 'en';
export type ThemeMode = 'dark' | 'light';

export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-helium'
  | 'gemini-3.8-flash'
  | 'gemini-3.5-flash'
  | 'gemini-3.5-flash-lite'
  | 'gemini-2.5-flash-lite';

export type RoutingMode = 'auto' | 'manual';
export type TaskTier = 'deep' | 'balanced' | 'fast';

export type ModelAvailabilityStatus =
  | 'untested'
  | 'available'
  | 'overloaded'
  | 'rate_limited'
  | 'unavailable'
  | 'auth_error'
  | 'error';

export interface ModelRegistryEntry {
  id: GeminiModelId;
  displayName: string;
  shortName: string;
  tier: TaskTier;
  descriptionVi: string;
  descriptionEn: string;
  supportsThinkingLevels: Array<'minimal' | 'low' | 'medium' | 'high' | 'xhigh'>;
  supportsWebSearch: boolean;
  supportsStructuredOutput: boolean;
  defaultEnabled: boolean;
  availabilityStatus: ModelAvailabilityStatus;
  lastLatencyMs: number | null;
  lastCheckedAt: string | null;
  lastErrorMessage: string | null;
}

export interface ModelRoutingConfig {
  mode: RoutingMode;
  primaryModelId: GeminiModelId;
  modelOrder: GeminiModelId[];
  enabledModels: Record<GeminiModelId, boolean>;
}

export interface RoutingAttempt {
  modelId: GeminiModelId;
  attemptNumber: number;
  statusCode: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  latencyMs: number;
  action: 'success' | 'retry' | 'fallback' | 'abort';
}

export interface RoutingMeta {
  mode: RoutingMode;
  taskTier: TaskTier;
  requestedModel: GeminiModelId;
  finalModel: GeminiModelId;
  finalDisplayName: string;
  fallbackTriggered: boolean;
  fallbackFrom?: GeminiModelId;
  noticeMessage?: string;
  attempts: RoutingAttempt[];
  totalLatencyMs: number;
}

export interface ModelEventLog {
  id: string;
  module: ModuleId;
  action: string;
  taskTier: TaskTier;
  requestedModel: string;
  finalModel: string;
  finalDisplayName?: string;
  fallbackTriggered: boolean;
  attempts: RoutingAttempt[];
  noticeMessage?: string;
  status: 'success' | 'error';
  totalLatencyMs: number;
  errorSummary?: string;
  createdAt: string;
}

export type ModuleId =
  | 'dashboard'
  | 'research'
  | 'compare'
  | 'documents'
  | 'decision'
  | 'knowledge'
  | 'projects'
  | 'ecosystem';

export interface ProjectTask {
  id: string;
  title: string;
  status: 'todo' | 'in_progress' | 'done';
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  status: 'active' | 'paused' | 'archived';
  tasks: ProjectTask[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ResearchSource {
  title: string;
  url: string;
}

export type ResearchDepth = 'quick' | 'standard' | 'deep';

export interface ResearchReport {
  id: string;
  projectId: string | null;
  topic: string;
  depth: ResearchDepth;
  useWebSearch: boolean;
  subQuestions: string[];
  overview: string;
  facts: string[];
  inferences: string[];
  hypotheses: string[];
  synthesis: string;
  sources: ResearchSource[];
  markdownContent: string;
  modelUsed?: string;
  fallbackFrom?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ComparisonCriterion {
  id: string;
  name: string;
  description: string;
  weight: number; // 1-10
}

export interface ComparisonSubjectResult {
  subject: string;
  summary: string;
  pros: string[];
  cons: string[];
  estimatedCost: string;
  valueAssessment: string;
  scores: Record<string, number>; // criterionId -> 1..10
  rationales: Record<string, string>; // criterionId -> explanation
}

export interface ComparisonRecord {
  id: string;
  projectId: string | null;
  title: string;
  category: string;
  userContext: string;
  subjects: string[];
  criteria: ComparisonCriterion[];
  subjectAnalysis: ComparisonSubjectResult[];
  recommendation: {
    bestOverall: string;
    bestValue: string;
    summary: string;
    scenarios: Array<{ need: string; suggested: string; reason: string }>;
  };
  modelUsed?: string;
  fallbackFrom?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface DocumentFinding {
  point: string;
  locationRef: string;
}

export interface DocumentRecord {
  id: string;
  projectId: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  extractedText: string;
  summary: string;
  keyFindings: DocumentFinding[];
  modelUsed?: string;
  fallbackFrom?: string;
  qaHistory: Array<{
    id: string;
    question: string;
    answer: string;
    citations: Array<{ fileName: string; locationRef: string; excerpt: string }>;
    modelUsed?: string;
    fallbackFrom?: string;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface DecisionCriterion {
  id: string;
  name: string;
  weight: number;
}

export interface DecisionOptionAnalysis {
  option: string;
  benefits: string[];
  costs: string[];
  risks: string[];
  scores: Record<string, number>;
  overallRationale: string;
}

export interface DecisionRecord {
  id: string;
  projectId: string | null;
  problem: string;
  goals: string[];
  constraints: string[];
  options: string[];
  criteria: DecisionCriterion[];
  optionsAnalysis: DecisionOptionAnalysis[];
  scenarios: {
    bestCase: { title: string; description: string; impact: string };
    baseCase: { title: string; description: string; impact: string };
    worstCase: { title: string; description: string; impact: string };
  };
  recommendation: {
    chosenOption: string;
    rationale: string;
    actionSteps: string[];
  };
  confidencePercent: number;
  missingInformation: string[];
  modelUsed?: string;
  fallbackFrom?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export type KnowledgeSourceType = 'report' | 'document' | 'comparison' | 'decision' | 'note';

export interface KnowledgeItem {
  id: string;
  projectId: string | null;
  sourceType: KnowledgeSourceType;
  sourceId: string | null;
  title: string;
  category: string;
  tags: string[];
  content: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  modelUsed?: string;
  fallbackFrom?: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  projectId: string | null;
  title: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface UsageLog {
  id: string;
  module: ModuleId;
  action: string;
  model: string;
  status: 'success' | 'error';
  latencyMs: number;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  createdAt: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info' | 'warning';
}

export interface HealthStatus {
  ok: boolean;
  aiConfigured: boolean;
  defaultModel: GeminiModelId;
  defaultRoutingMode?: RoutingMode;
  availableModels: GeminiModelId[];
  models?: ModelRegistryEntry[];
  timestamp: string;
}
