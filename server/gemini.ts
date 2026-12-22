import { GoogleGenAI } from '@google/genai';
import { RouterExhaustedError, VALID_MODEL_IDS, type GeminiModelId, type RoutingAttempt } from './modelRouter.ts';

export const ALLOWED_MODELS = VALID_MODEL_IDS;

export function getDefaultModel(): GeminiModelId {
  const configured = (process.env.GEMINI_MODEL || '').trim() as GeminiModelId;
  if (configured && VALID_MODEL_IDS.has(configured)) {
    return configured;
  }
  return 'gemini-4-hydrogen';
}

export function resolveModel(requested?: string): GeminiModelId {
  if (requested && VALID_MODEL_IDS.has(requested as GeminiModelId)) {
    return requested as GeminiModelId;
  }
  return getDefaultModel();
}

export function isAiConfigured(req?: { header?: (name: string) => string | undefined }): boolean {
  const headerKey = (req?.header?.('x-gemini-api-key') || '').trim();
  if (headerKey.length > 0) return true;
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return key.length > 0 && key !== 'MY_GEMINI_API_KEY';
}

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

export function getGeminiClient(req?: { header?: (name: string) => string | undefined }): GoogleGenAI {
  const headerKey = req?.header?.('x-gemini-api-key')?.trim();
  const envKey = process.env.GEMINI_API_KEY?.trim();
  const apiKey = headerKey || (envKey && envKey !== 'MY_GEMINI_API_KEY' ? envKey : '');
  if (!apiKey) {
    throw new AiServiceError(
      'API_KEY_MISSING',
      401,
      'Chưa cấu hình GEMINI_API_KEY. Vui lòng nhập API Key (BYOK) trong Cài đặt > AI Router hoặc cấu hình trên máy chủ.',
      'GEMINI_API_KEY is not configured. Please enter your API Key (BYOK) in Settings > AI Router or configure it on the server.'
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

export class AiServiceError extends Error {
  code: string;
  status: number;
  viMessage: string;
  enMessage: string;

  constructor(code: string, status: number, viMessage: string, enMessage: string) {
    super(enMessage);
    this.code = code;
    this.status = status;
    this.viMessage = viMessage;
    this.enMessage = enMessage;
  }
}

export function normalizeGeminiError(error: unknown, lang: 'vi' | 'en' = 'vi'): {
  status: number;
  code: string;
  message: string;
  attempts?: RoutingAttempt[];
} {
  if (error instanceof RouterExhaustedError) {
    return {
      status: error.status,
      code: error.code,
      message: lang === 'vi' ? error.viMessage : error.enMessage,
      attempts: error.attempts,
    };
  }

  if (error instanceof AiServiceError) {
    return {
      status: error.status,
      code: error.code,
      message: lang === 'vi' ? error.viMessage : error.enMessage,
    };
  }

  const rawMsg = (error instanceof Error ? error.message : String(error)).replace(
    /AIza[0-9A-Za-z_\-]{20,}/g,
    '[REDACTED_KEY]'
  );
  const lower = rawMsg.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('401') || lower.includes('403') || lower.includes('permission_denied')) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message:
        lang === 'vi'
          ? 'GEMINI_API_KEY không hợp lệ hoặc không có quyền truy cập. Vui lòng kiểm tra lại trong Settings > Secrets.'
          : 'GEMINI_API_KEY is invalid or lacks permission. Please verify it in Settings > Secrets.',
    };
  }

  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message:
        lang === 'vi'
          ? 'Đã chạm giới hạn tần suất hoặc quota của Gemini API. Vui lòng đợi giây lát rồi thử lại.'
          : 'Gemini API rate limit or quota reached. Please wait briefly and try again.',
    };
  }

  if (lower.includes('404') || lower.includes('not_found')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message:
        lang === 'vi'
          ? 'Model Gemini được chọn không khả dụng. Hãy thử chuyển sang model khác trong Cài đặt AI.'
          : 'Selected Gemini model was not found. Try switching models in AI Settings.',
    };
  }

  return {
    status: 500,
    code: 'AI_UPSTREAM_ERROR',
    message:
      lang === 'vi'
        ? `Không thể hoàn tất xử lý AI: ${rawMsg}`
        : `AI processing failed: ${rawMsg}`,
  };
}

export async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  let lastError: unknown;

  while (attempt <= maxRetries) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
      const isTransient =
        msg.includes('429') ||
        msg.includes('503') ||
        msg.includes('unavailable') ||
        msg.includes('timeout') ||
        msg.includes('econnreset') ||
        msg.includes('network');

      if (!isTransient || attempt === maxRetries) {
        throw err;
      }

      const delayMs = 700 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt += 1;
    }
  }

  throw lastError;
}

export interface GroundedSource {
  url: string;
  title: string;
}

export function extractUrlCitations(interaction: unknown): GroundedSource[] {
  const seen = new Map<string, GroundedSource>();
  const steps = (interaction as { steps?: Array<Record<string, unknown>> })?.steps ?? [];

  for (const step of steps) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann?.type === 'url_citation' && typeof ann.url === 'string' && ann.url.startsWith('http')) {
              const url = ann.url.trim();
              if (!seen.has(url)) {
                const title =
                  typeof ann.title === 'string' && ann.title.trim().length > 0
                    ? ann.title.trim()
                    : safeHostname(url);
                seen.set(url, { url, title });
              }
            }
          }
        }
      }
    }
  }

  return Array.from(seen.values());
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function parseJsonSafe<T>(raw: string | undefined, fallbackMsg: string): T {
  if (!raw) {
    throw new Error(fallbackMsg);
  }
  const trimmed = raw.trim();
  const fenced = trimmed.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(fenced) as T;
}

export function sanitizeDocumentText(text: string, maxChars = 120000): string {
  // Strip null bytes and control chars except newline/tab
  const cleaned = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ').trim();
  if (cleaned.length <= maxChars) {
    return cleaned;
  }
  return cleaned.slice(0, maxChars) + '\n\n[... nội dung tiếp theo đã được rút gọn để đảm bảo giới hạn xử lý ...]';
}
