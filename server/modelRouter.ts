import type { GoogleGenAI } from '@google/genai';

export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-helium'
  | 'gemini-3.8-flash'
  | 'gemini-3.5-flash'
  | 'gemini-3.5-flash-lite'
  | 'gemini-2.5-flash-lite';

export type RoutingMode = 'auto' | 'manual';
export type TaskTier = 'deep' | 'balanced' | 'fast';
export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';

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
  supportsThinkingLevels: ThinkingLevel[];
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
  enabledModels: Record<string, boolean>;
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

export const DEFAULT_MODEL_ORDER: GeminiModelId[] = [
  'gemini-4-hydrogen',
  'gemini-helium',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite',
];

const TIER_PRIORITY: Record<TaskTier, GeminiModelId[]> = {
  deep: [
    'gemini-4-hydrogen',
    'gemini-helium',
    'gemini-3.8-flash',
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
  ],
  balanced: [
    'gemini-helium',
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
  ],
  fast: [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-helium',
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
  ],
};

// Initial registry reflects real API capabilities; 2.5 Flash-Lite starts disabled until live probe confirms availability
const registryState: ModelRegistryEntry[] = [
  {
    id: 'gemini-4-hydrogen',
    displayName: 'Gemini 4 Hydrogen',
    shortName: 'Hydrogen',
    tier: 'deep',
    descriptionVi: 'Tối ưu cho nghiên cứu chuyên sâu, phân tích đa tầng và hỗ trợ ra quyết định.',
    descriptionEn: 'Best for deep research, multi-layer reasoning, and strategic decision analysis.',
    supportsThinkingLevels: ['low', 'medium', 'high', 'xhigh'],
    supportsWebSearch: true,
    supportsStructuredOutput: true,
    defaultEnabled: true,
    availabilityStatus: 'untested',
    lastLatencyMs: null,
    lastCheckedAt: null,
    lastErrorMessage: null,
  },
  {
    id: 'gemini-helium',
    displayName: 'Gemini Helium',
    shortName: 'Helium',
    tier: 'balanced',
    descriptionVi: 'Cân bằng tốc độ, chi phí token và năng lực suy luận mạnh cho tác vụ hàng ngày.',
    descriptionEn: 'Fast balanced workhorse with lower token usage and strong multimodal capability.',
    supportsThinkingLevels: ['minimal', 'low', 'medium', 'high', 'xhigh'],
    supportsWebSearch: true,
    supportsStructuredOutput: true,
    defaultEnabled: true,
    availabilityStatus: 'untested',
    lastLatencyMs: null,
    lastCheckedAt: null,
    lastErrorMessage: null,
  },
  {
    id: 'gemini-3.8-flash',
    displayName: 'Gemini 3.8 Flash',
    shortName: '3.8 Flash',
    tier: 'deep',
    descriptionVi: 'Dòng Flash thế hệ cao cho tác vụ phức tạp, tổng hợp dài hạn và phân tích kỹ thuật.',
    descriptionEn: 'Advanced Flash model suited for complex synthesis and long-horizon analysis.',
    supportsThinkingLevels: ['low', 'medium', 'high'],
    supportsWebSearch: true,
    supportsStructuredOutput: true,
    defaultEnabled: true,
    availabilityStatus: 'untested',
    lastLatencyMs: null,
    lastCheckedAt: null,
    lastErrorMessage: null,
  },
  {
    id: 'gemini-3.5-flash',
    displayName: 'Gemini 3.5 Flash',
    shortName: '3.5 Flash',
    tier: 'balanced',
    descriptionVi: 'Model tốc độ cao phục vụ phân tích cân bằng và dự phòng khi dòng mới quá tải.',
    descriptionEn: 'High-speed balanced model for reliable fallback workloads.',
    supportsThinkingLevels: ['low', 'medium', 'high'],
    supportsWebSearch: true,
    supportsStructuredOutput: true,
    defaultEnabled: true,
    availabilityStatus: 'untested',
    lastLatencyMs: null,
    lastCheckedAt: null,
    lastErrorMessage: null,
  },
  {
    id: 'gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash-Lite',
    shortName: '3.5 Flash-Lite',
    tier: 'fast',
    descriptionVi: 'Độ trễ thấp, tiết kiệm token cho câu hỏi phụ, tóm tắt nhanh và tác vụ nhẹ.',
    descriptionEn: 'Ultra-lightweight model for sub-questions, quick summaries, and low-latency tasks.',
    supportsThinkingLevels: ['minimal', 'low', 'medium', 'high'],
    supportsWebSearch: true,
    supportsStructuredOutput: true,
    defaultEnabled: true,
    availabilityStatus: 'untested',
    lastLatencyMs: null,
    lastCheckedAt: null,
    lastErrorMessage: null,
  },
  {
    id: 'gemini-2.5-flash-lite',
    displayName: 'Gemini 2.5 Flash-Lite',
    shortName: '2.5 Flash-Lite',
    tier: 'fast',
    descriptionVi: 'Model thế hệ 2.5 — chỉ bật nếu API xác nhận còn khả dụng trên tài khoản hiện tại.',
    descriptionEn: 'Legacy 2.5 lightweight model — enable only if live API confirms availability.',
    supportsThinkingLevels: [],
    supportsWebSearch: true,
    supportsStructuredOutput: true,
    defaultEnabled: false,
    availabilityStatus: 'untested',
    lastLatencyMs: null,
    lastCheckedAt: null,
    lastErrorMessage: null,
  },
];

const REGISTRY_MAP = new Map<GeminiModelId, ModelRegistryEntry>(
  registryState.map((entry) => [entry.id, entry])
);

export const VALID_MODEL_IDS = new Set<GeminiModelId>(DEFAULT_MODEL_ORDER);

export function getModelRegistrySnapshot(): ModelRegistryEntry[] {
  return registryState.map((entry) => ({ ...entry }));
}

export function getModelEntry(id: GeminiModelId): ModelRegistryEntry {
  return REGISTRY_MAP.get(id) ?? registryState[0];
}

export function updateModelStatus(
  id: GeminiModelId,
  patch: Partial<Pick<ModelRegistryEntry, 'availabilityStatus' | 'lastLatencyMs' | 'lastCheckedAt' | 'lastErrorMessage'>>
): void {
  const entry = REGISTRY_MAP.get(id);
  if (!entry) return;
  if (patch.availabilityStatus !== undefined) entry.availabilityStatus = patch.availabilityStatus;
  if (patch.lastLatencyMs !== undefined) entry.lastLatencyMs = patch.lastLatencyMs;
  if (patch.lastCheckedAt !== undefined) entry.lastCheckedAt = patch.lastCheckedAt;
  if (patch.lastErrorMessage !== undefined) entry.lastErrorMessage = patch.lastErrorMessage;
}

export function sanitizeThinkingLevel(
  modelId: GeminiModelId,
  desired?: ThinkingLevel
): ThinkingLevel | undefined {
  if (!desired) return undefined;
  const entry = REGISTRY_MAP.get(modelId);
  if (!entry || entry.supportsThinkingLevels.length === 0) return undefined;
  if (entry.supportsThinkingLevels.includes(desired)) return desired;
  // Graceful mapping when a level isn't supported on a given model
  if (desired === 'minimal') return entry.supportsThinkingLevels[0];
  if (desired === 'xhigh' && entry.supportsThinkingLevels.includes('high')) return 'high';
  return entry.supportsThinkingLevels.includes('medium')
    ? 'medium'
    : entry.supportsThinkingLevels[0];
}

export function sanitizeRoutingConfig(raw: unknown, fallbackModel?: string): ModelRoutingConfig {
  const defaultPrimary: GeminiModelId =
    fallbackModel && VALID_MODEL_IDS.has(fallbackModel as GeminiModelId)
      ? (fallbackModel as GeminiModelId)
      : 'gemini-4-hydrogen';

  const defaultEnabled: Record<string, boolean> = {};
  for (const e of registryState) {
    defaultEnabled[e.id] = e.defaultEnabled;
  }

  if (!raw || typeof raw !== 'object') {
    return {
      mode: 'auto',
      primaryModelId: defaultPrimary,
      modelOrder: [...DEFAULT_MODEL_ORDER],
      enabledModels: defaultEnabled,
    };
  }

  const obj = raw as Record<string, unknown>;
  const mode: RoutingMode = obj.mode === 'manual' ? 'manual' : 'auto';
  const primaryModelId: GeminiModelId =
    typeof obj.primaryModelId === 'string' && VALID_MODEL_IDS.has(obj.primaryModelId as GeminiModelId)
      ? (obj.primaryModelId as GeminiModelId)
      : defaultPrimary;

  const incomingOrder = Array.isArray(obj.modelOrder)
    ? obj.modelOrder.filter(
        (id): id is GeminiModelId => typeof id === 'string' && VALID_MODEL_IDS.has(id as GeminiModelId)
      )
    : [];
  const mergedOrder: GeminiModelId[] = [];
  for (const id of [...incomingOrder, ...DEFAULT_MODEL_ORDER]) {
    if (!mergedOrder.includes(id)) mergedOrder.push(id);
  }

  const enabledModels: Record<string, boolean> = { ...defaultEnabled };
  if (obj.enabledModels && typeof obj.enabledModels === 'object') {
    const incoming = obj.enabledModels as Record<string, unknown>;
    for (const id of DEFAULT_MODEL_ORDER) {
      if (typeof incoming[id] === 'boolean') {
        enabledModels[id] = incoming[id] as boolean;
      }
    }
  }

  return { mode, primaryModelId, modelOrder: mergedOrder, enabledModels };
}

export function buildCandidateChain(
  config: ModelRoutingConfig,
  taskTier: TaskTier,
  statusOverrides?: Map<GeminiModelId, ModelAvailabilityStatus>
): GeminiModelId[] {
  const getStatus = (id: GeminiModelId): ModelAvailabilityStatus =>
    statusOverrides?.get(id) ?? getModelEntry(id).availabilityStatus;

  const isEnabled = (id: GeminiModelId): boolean => config.enabledModels[id] !== false;

  if (config.mode === 'manual') {
    const ordered: GeminiModelId[] = [config.primaryModelId];
    for (const id of config.modelOrder) {
      if (id !== config.primaryModelId && isEnabled(id) && getStatus(id) !== 'unavailable') {
        ordered.push(id);
      }
    }
    return ordered;
  }

  // Auto mode: task complexity order filtered by enabled & non-404 status
  const preferred = TIER_PRIORITY[taskTier];
  const combined: GeminiModelId[] = [];
  for (const id of [...preferred, ...config.modelOrder]) {
    if (!combined.includes(id) && isEnabled(id) && getStatus(id) !== 'unavailable') {
      combined.push(id);
    }
  }

  // Keep user-preferred enabled models even if 0 passed (fallback safety for non-empty chain)
  if (combined.length === 0) {
    return [config.primaryModelId];
  }

  return combined;
}

export interface ClassifiedError {
  statusCode: number | null;
  errorCode: string;
  policy: 'retry_then_fallback' | 'retry_delay_then_fallback' | 'fallback_now' | 'abort';
  maxRetries: number;
  retryDelayMs: number | null;
  quotaExhausted: boolean;
  safeMessage: string;
  availabilityStatus: ModelAvailabilityStatus;
}

function sanitizeErrorMessage(raw: string): string {
  // Never leak accidental API key fragments in logs or UI messages
  return raw.replace(/AIza[0-9A-Za-z_\-]{20,}/g, '[REDACTED_KEY]').slice(0, 260);
}

function parseRetryDelayMs(raw: string): number | null {
  const secMatch = raw.match(/retry(?:\s+after|\s+in|Delay["']?\s*:\s*["']?)\s*(\d+(?:\.\d+)?)\s*s/i);
  if (secMatch) {
    const ms = Math.round(Number(secMatch[1]) * 1000);
    if (Number.isFinite(ms) && ms > 0) {
      return Math.min(ms, 3000);
    }
  }
  const msMatch = raw.match(/retry.*?(\d+)\s*ms/i);
  if (msMatch) {
    const ms = Number(msMatch[1]);
    if (Number.isFinite(ms) && ms > 0) {
      return Math.min(ms, 3000);
    }
  }
  return null;
}

export function classifyGeminiError(error: unknown): ClassifiedError {
  const rawObj = error as { status?: number; statusCode?: number; code?: string | number; message?: string };
  const rawMsg = error instanceof Error ? error.message : String(error);
  const safeMessage = sanitizeErrorMessage(rawMsg);
  const lower = safeMessage.toLowerCase();

  let statusCode: number | null = null;
  if (typeof rawObj?.status === 'number') statusCode = rawObj.status;
  else if (typeof rawObj?.statusCode === 'number') statusCode = rawObj.statusCode;
  else if (typeof rawObj?.code === 'number') statusCode = rawObj.code;
  else {
    const match = safeMessage.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (match) statusCode = Number(match[1]);
  }

  // Auth / Permission — do not blindly switch models
  if (
    statusCode === 401 ||
    statusCode === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated')
  ) {
    return {
      statusCode: statusCode ?? 403,
      errorCode: 'API_KEY_INVALID',
      policy: 'abort',
      maxRetries: 0,
      retryDelayMs: null,
      quotaExhausted: false,
      safeMessage,
      availabilityStatus: 'auth_error',
    };
  }

  // Bad request / invalid parameter — do not mask with fallback
  if (statusCode === 400 || lower.includes('invalid_argument')) {
    return {
      statusCode: 400,
      errorCode: 'INVALID_REQUEST',
      policy: 'abort',
      maxRetries: 0,
      retryDelayMs: null,
      quotaExhausted: false,
      safeMessage,
      availabilityStatus: 'error',
    };
  }

  // Model not found / deprecated — no retry, skip immediately to next model
  if (statusCode === 404 || lower.includes('not_found') || lower.includes('no longer available')) {
    return {
      statusCode: 404,
      errorCode: 'MODEL_NOT_FOUND',
      policy: 'fallback_now',
      maxRetries: 0,
      retryDelayMs: null,
      quotaExhausted: false,
      safeMessage,
      availabilityStatus: 'unavailable',
    };
  }

  // 429 Rate Limit / Quota
  if (statusCode === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    const retryDelayMs = parseRetryDelayMs(safeMessage);
    const quotaExhausted =
      lower.includes('exceeded your current quota') ||
      lower.includes('daily limit') ||
      lower.includes('quota exhausted') ||
      (lower.includes('quota') && !retryDelayMs);

    return {
      statusCode: 429,
      errorCode: quotaExhausted ? 'QUOTA_EXHAUSTED' : 'RATE_LIMITED',
      policy: quotaExhausted ? 'fallback_now' : 'retry_delay_then_fallback',
      maxRetries: quotaExhausted ? 0 : 1,
      retryDelayMs,
      quotaExhausted,
      safeMessage,
      availabilityStatus: 'rate_limited',
    };
  }

  // 503 Service Unavailable / Overloaded — retry up to 2 times with exponential backoff, then fallback
  if (statusCode === 503 || lower.includes('high demand') || lower.includes('unavailable') || lower.includes('overloaded')) {
    return {
      statusCode: 503,
      errorCode: 'SERVICE_OVERLOADED',
      policy: 'retry_then_fallback',
      maxRetries: 2,
      retryDelayMs: null,
      quotaExhausted: false,
      safeMessage,
      availabilityStatus: 'overloaded',
    };
  }

  // 500, 502, 504 — limited retry then fallback
  if (statusCode === 500 || statusCode === 502 || statusCode === 504 || lower.includes('timeout') || lower.includes('econnreset') || lower.includes('network')) {
    return {
      statusCode: statusCode ?? 500,
      errorCode: 'UPSTREAM_TRANSIENT',
      policy: 'retry_then_fallback',
      maxRetries: 1,
      retryDelayMs: null,
      quotaExhausted: false,
      safeMessage,
      availabilityStatus: 'error',
    };
  }

  return {
    statusCode,
    errorCode: 'UNKNOWN_ERROR',
    policy: 'fallback_now',
    maxRetries: 0,
    retryDelayMs: null,
    quotaExhausted: false,
    safeMessage,
    availabilityStatus: 'error',
  };
}

export function buildFallbackNotice(
  fromId: GeminiModelId,
  toId: GeminiModelId,
  lastError: ClassifiedError | null,
  lang: 'vi' | 'en'
): string {
  const fromEntry = getModelEntry(fromId);
  const toEntry = getModelEntry(toId);
  if (lang === 'en') {
    if (lastError?.statusCode === 503) {
      return `${fromEntry.shortName} is overloaded (503). NEXUS switched to ${toEntry.displayName}.`;
    }
    if (lastError?.statusCode === 429) {
      return `${fromEntry.shortName} hit rate limit/quota (429). NEXUS switched to ${toEntry.displayName}.`;
    }
    if (lastError?.statusCode === 404) {
      return `${fromEntry.shortName} is unavailable (404). NEXUS switched to ${toEntry.displayName}.`;
    }
    return `${fromEntry.shortName} encountered an error. NEXUS switched to ${toEntry.displayName}.`;
  }

  if (lastError?.statusCode === 503) {
    return `${fromEntry.shortName} đang quá tải. NEXUS đang chuyển sang ${toEntry.displayName}.`;
  }
  if (lastError?.statusCode === 429) {
    return `${fromEntry.shortName} chạm giới hạn tần suất/quota (429). NEXUS đang chuyển sang ${toEntry.displayName}.`;
  }
  if (lastError?.statusCode === 404) {
    return `${fromEntry.shortName} không khả dụng (404). NEXUS đang chuyển sang ${toEntry.displayName}.`;
  }
  return `${fromEntry.shortName} tạm thời gián đoạn. NEXUS đang chuyển sang ${toEntry.displayName}.`;
}

export class RouterExhaustedError extends Error {
  status: number;
  code: string;
  attempts: RoutingAttempt[];
  viMessage: string;
  enMessage: string;

  constructor(
    status: number,
    code: string,
    attempts: RoutingAttempt[],
    viMessage: string,
    enMessage: string
  ) {
    super(enMessage);
    this.status = status;
    this.code = code;
    this.attempts = attempts;
    this.viMessage = viMessage;
    this.enMessage = enMessage;
  }
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface ExecuteRouterOptions<T> {
  routingConfig: ModelRoutingConfig;
  taskTier: TaskTier;
  lang?: 'vi' | 'en';
  executor: (modelId: GeminiModelId) => Promise<T>;
  validateResult?: (result: T) => void;
  sleepFn?: (ms: number) => Promise<void>;
  updateCache?: boolean;
  statusOverrides?: Map<GeminiModelId, ModelAvailabilityStatus>;
}

export async function executeWithRouter<T>(options: ExecuteRouterOptions<T>): Promise<{
  result: T;
  routingMeta: RoutingMeta;
}> {
  const {
    routingConfig,
    taskTier,
    lang = 'vi',
    executor,
    validateResult,
    sleepFn = defaultSleep,
    updateCache = true,
    statusOverrides,
  } = options;

  const candidates = buildCandidateChain(routingConfig, taskTier, statusOverrides);
  const requestedModel = candidates[0];
  const attempts: RoutingAttempt[] = [];
  const overallStart = Date.now();
  let firstFailure: ClassifiedError | null = null;

  for (let i = 0; i < candidates.length; i++) {
    const modelId = candidates[i];
    const isLastModel = i === candidates.length - 1;
    let attemptNum = 0;

    while (true) {
      attemptNum += 1;
      const start = Date.now();
      try {
        const result = await executor(modelId);
        if (validateResult) {
          validateResult(result);
        }
        const latencyMs = Date.now() - start;

        attempts.push({
          modelId,
          attemptNumber: attemptNum,
          statusCode: 200,
          errorCode: null,
          errorMessage: null,
          latencyMs,
          action: 'success',
        });

        if (updateCache) {
          updateModelStatus(modelId, {
            availabilityStatus: 'available',
            lastLatencyMs: latencyMs,
            lastCheckedAt: new Date().toISOString(),
            lastErrorMessage: null,
          });
        }

        const fallbackTriggered = modelId !== requestedModel;
        const routingMeta: RoutingMeta = {
          mode: routingConfig.mode,
          taskTier,
          requestedModel,
          finalModel: modelId,
          finalDisplayName: getModelEntry(modelId).displayName,
          fallbackTriggered,
          fallbackFrom: fallbackTriggered ? requestedModel : undefined,
          noticeMessage: fallbackTriggered
            ? buildFallbackNotice(requestedModel, modelId, firstFailure, lang)
            : undefined,
          attempts,
          totalLatencyMs: Date.now() - overallStart,
        };

        return { result, routingMeta };
      } catch (err) {
        const latencyMs = Date.now() - start;
        const classified = classifyGeminiError(err);
        if (!firstFailure) firstFailure = classified;

        if (updateCache) {
          updateModelStatus(modelId, {
            availabilityStatus: classified.availabilityStatus,
            lastLatencyMs: latencyMs,
            lastCheckedAt: new Date().toISOString(),
            lastErrorMessage: classified.safeMessage,
          });
        }

        if (classified.policy === 'abort') {
          attempts.push({
            modelId,
            attemptNumber: attemptNum,
            statusCode: classified.statusCode,
            errorCode: classified.errorCode,
            errorMessage: classified.safeMessage,
            latencyMs,
            action: 'abort',
          });

          const viMsg =
            classified.statusCode === 401 || classified.statusCode === 403
              ? 'Lỗi xác thực hoặc quyền truy cập GEMINI_API_KEY. Vui lòng kiểm tra trong Settings > Secrets.'
              : `Yêu cầu không hợp lệ hoặc cấu hình tham số lỗi (${classified.statusCode}): ${classified.safeMessage}`;
          const enMsg =
            classified.statusCode === 401 || classified.statusCode === 403
              ? 'GEMINI_API_KEY authentication or permission error. Please verify it in Settings > Secrets.'
              : `Invalid request or configuration (${classified.statusCode}): ${classified.safeMessage}`;

          throw new RouterExhaustedError(
            classified.statusCode ?? 400,
            classified.errorCode,
            attempts,
            viMsg,
            enMsg
          );
        }

        const canRetry =
          (classified.policy === 'retry_then_fallback' ||
            classified.policy === 'retry_delay_then_fallback') &&
          attemptNum <= classified.maxRetries;

        if (canRetry) {
          attempts.push({
            modelId,
            attemptNumber: attemptNum,
            statusCode: classified.statusCode,
            errorCode: classified.errorCode,
            errorMessage: classified.safeMessage,
            latencyMs,
            action: 'retry',
          });

          const baseDelay =
            classified.policy === 'retry_delay_then_fallback' && classified.retryDelayMs
              ? classified.retryDelayMs
              : 600 * Math.pow(2, attemptNum - 1);
          await sleepFn(baseDelay);
          continue;
        }

        // Exhausted retries for this model -> fallback or stop if last
        attempts.push({
          modelId,
          attemptNumber: attemptNum,
          statusCode: classified.statusCode,
          errorCode: classified.errorCode,
          errorMessage: classified.safeMessage,
          latencyMs,
          action: isLastModel ? 'abort' : 'fallback',
        });
        break;
      }
    }
  }

  const triedSummary = Array.from(new Set(attempts.map((a) => `${a.modelId} (${a.statusCode ?? a.errorCode})`))).join(', ');
  throw new RouterExhaustedError(
    firstFailure?.statusCode ?? 503,
    'ALL_MODELS_FAILED',
    attempts,
    `Tất cả model khả dụng đều thất bại (${triedSummary}). Vui lòng thử lại sau.`,
    `All available models failed (${triedSummary}). Please retry shortly.`
  );
}

export async function probeSingleModel(
  ai: GoogleGenAI,
  modelId: GeminiModelId,
  timeoutMs = 15000
): Promise<ModelRegistryEntry> {
  const start = Date.now();
  const checkedAt = new Date().toISOString();

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      await Promise.race([
        ai.interactions.create({
          model: modelId,
          input: 'Reply with OK only.',
          store: false,
        }),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener('abort', () => {
            reject(new Error(`503 Probe timed out after ${timeoutMs}ms`));
          });
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }

    const latencyMs = Date.now() - start;
    updateModelStatus(modelId, {
      availabilityStatus: 'available',
      lastLatencyMs: latencyMs,
      lastCheckedAt: checkedAt,
      lastErrorMessage: null,
    });
  } catch (err) {
    const latencyMs = Date.now() - start;
    const classified = classifyGeminiError(err);
    updateModelStatus(modelId, {
      availabilityStatus: classified.availabilityStatus,
      lastLatencyMs: latencyMs,
      lastCheckedAt: checkedAt,
      lastErrorMessage: classified.safeMessage,
    });
  }

  return { ...getModelEntry(modelId) };
}

export async function probeAllModels(
  ai: GoogleGenAI,
  timeoutMs = 15000
): Promise<ModelRegistryEntry[]> {
  await Promise.allSettled(
    DEFAULT_MODEL_ORDER.map((id) => probeSingleModel(ai, id, timeoutMs))
  );
  return getModelRegistrySnapshot();
}
