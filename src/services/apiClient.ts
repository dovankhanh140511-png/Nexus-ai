import type {
  GeminiModelId,
  HealthStatus,
  Language,
  ModelRegistryEntry,
  ModelRoutingConfig,
  RoutingAttempt,
  RoutingMeta,
} from '../types/nexus';

import { getByokHeaders } from './byok';

export interface ApiErrorWithAttempts extends Error {
  status?: number;
  attempts?: RoutingAttempt[];
}

async function handleJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const payload = data as { error?: string; attempts?: RoutingAttempt[] };
    const err = new Error(payload.error || `Request failed (${res.status})`) as ApiErrorWithAttempts;
    err.status = res.status;
    if (Array.isArray(payload.attempts)) {
      err.attempts = payload.attempts;
    }
    throw err;
  }
  return data as T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch('/api/health', { headers: { ...getByokHeaders() } });
  return handleJsonResponse<HealthStatus>(res);
}

export async function fetchModels(): Promise<{
  ok: boolean;
  aiConfigured: boolean;
  models: ModelRegistryEntry[];
  timestamp: string;
}> {
  const res = await fetch('/api/ai/models', { headers: { ...getByokHeaders() } });
  return handleJsonResponse(res);
}

export async function probeModelsApi(params: {
  modelId?: GeminiModelId;
  language: Language;
}): Promise<{
  ok: boolean;
  probed?: ModelRegistryEntry;
  models: ModelRegistryEntry[];
  timestamp: string;
}> {
  const res = await fetch('/api/ai/models/probe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getByokHeaders() },
    body: JSON.stringify(params),
  });
  return handleJsonResponse(res);
}

export async function generateSubQuestions(params: {
  topic: string;
  depth: string;
  language: Language;
  model: GeminiModelId;
  routingConfig?: ModelRoutingConfig;
}): Promise<{ subQuestions: string[]; model?: string; routingMeta?: RoutingMeta }> {
  const res = await fetch('/api/ai/research/subquestions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getByokHeaders() },
    body: JSON.stringify(params),
  });
  return handleJsonResponse(res);
}

export async function runResearchApi(params: {
  topic: string;
  depth: string;
  useWebSearch: boolean;
  subQuestions: string[];
  language: Language;
  model: GeminiModelId;
  routingConfig?: ModelRoutingConfig;
}): Promise<{
  overview: string;
  facts: string[];
  inferences: string[];
  hypotheses: string[];
  synthesis: string;
  sources: Array<{ title: string; url: string }>;
  markdownContent: string;
  model: string;
  routingMeta?: RoutingMeta;
}> {
  const res = await fetch('/api/ai/research', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getByokHeaders() },
    body: JSON.stringify(params),
  });
  return handleJsonResponse(res);
}

export async function runCompareApi(params: {
  category: string;
  subjects: string[];
  userContext: string;
  criteriaHints: string;
  language: Language;
  model: GeminiModelId;
  routingConfig?: ModelRoutingConfig;
}): Promise<{
  title: string;
  criteria: Array<{ id: string; name: string; description: string; weight: number }>;
  subjectAnalysis: Array<{
    subject: string;
    summary: string;
    pros: string[];
    cons: string[];
    estimatedCost: string;
    valueAssessment: string;
    scores: Record<string, number>;
    rationales: Record<string, string>;
  }>;
  recommendation: {
    bestOverall: string;
    bestValue: string;
    summary: string;
    scenarios: Array<{ need: string; suggested: string; reason: string }>;
  };
  model: string;
  routingMeta?: RoutingMeta;
}> {
  const res = await fetch('/api/ai/compare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getByokHeaders() },
    body: JSON.stringify(params),
  });
  return handleJsonResponse(res);
}

export async function uploadDocumentApi(params: {
  file: File;
  language: Language;
  model: GeminiModelId;
  routingConfig?: ModelRoutingConfig;
}): Promise<{
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  extractedText: string;
  summary: string;
  keyFindings: Array<{ point: string; locationRef: string }>;
  model: string;
  routingMeta?: RoutingMeta;
}> {
  const form = new FormData();
  form.append('file', params.file);
  form.append('language', params.language);
  form.append('model', params.model);
  if (params.routingConfig) {
    form.append('routingConfig', JSON.stringify(params.routingConfig));
  }

  const res = await fetch('/api/ai/documents/extract', {
    method: 'POST',
    headers: { ...getByokHeaders() },
    body: form,
  });
  return handleJsonResponse(res);
}

export async function askDocumentsApi(params: {
  documents: Array<{ fileName: string; extractedText: string }>;
  question: string;
  mode: 'qa' | 'compare';
  language: Language;
  model: GeminiModelId;
  routingConfig?: ModelRoutingConfig;
}): Promise<{
  answer: string;
  citations: Array<{ fileName: string; locationRef: string; excerpt: string }>;
  model: string;
  routingMeta?: RoutingMeta;
}> {
  const res = await fetch('/api/ai/documents/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getByokHeaders() },
    body: JSON.stringify(params),
  });
  return handleJsonResponse(res);
}

export async function runDecisionApi(params: {
  problem: string;
  goals: string[];
  constraints: string[];
  options: string[];
  language: Language;
  model: GeminiModelId;
  routingConfig?: ModelRoutingConfig;
}): Promise<{
  criteria: Array<{ id: string; name: string; weight: number }>;
  optionsAnalysis: Array<{
    option: string;
    benefits: string[];
    costs: string[];
    risks: string[];
    scores: Record<string, number>;
    overallRationale: string;
  }>;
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
  model: string;
  routingMeta?: RoutingMeta;
}> {
  const res = await fetch('/api/ai/decision', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getByokHeaders() },
    body: JSON.stringify(params),
  });
  return handleJsonResponse(res);
}

export async function askKnowledgeApi(params: {
  question: string;
  savedItems: Array<{ id: string; title: string; category: string; content: string }>;
  language: Language;
  model: GeminiModelId;
  routingConfig?: ModelRoutingConfig;
}): Promise<{
  fromSavedKnowledge: { answer: string; referencedIds: string[]; referencedTitles: string[] };
  fromExternalKnowledge: { answer: string; disclaimer: string };
  synthesis: string;
  model: string;
  routingMeta?: RoutingMeta;
}> {
  const res = await fetch('/api/ai/knowledge/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getByokHeaders() },
    body: JSON.stringify(params),
  });
  return handleJsonResponse(res);
}

export async function streamChatApi(
  params: {
    messages: Array<{ role: 'user' | 'assistant'; content: string }>;
    projectContext?: { name: string; description: string; summaryContext: string };
    language: Language;
    model: GeminiModelId;
    routingConfig?: ModelRoutingConfig;
  },
  onDelta: (chunk: string) => void,
  onRouting?: (meta: RoutingMeta) => void
): Promise<{ model?: string; routingMeta?: RoutingMeta }> {
  const res = await fetch('/api/ai/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getByokHeaders() },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const payload = err as { error?: string; attempts?: RoutingAttempt[] };
    const errorObj = new Error(payload.error || `Stream failed (${res.status})`) as ApiErrorWithAttempts;
    errorObj.status = res.status;
    if (Array.isArray(payload.attempts)) errorObj.attempts = payload.attempts;
    throw errorObj;
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('ReadableStream not supported');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let capturedMeta: RoutingMeta | undefined;
  let capturedModel: string | undefined;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n\n');
    buffer = lines.pop() ?? '';

    for (const block of lines) {
      const dataLine = block
        .split('\n')
        .find((l) => l.startsWith('data: '));
      if (!dataLine) continue;
      const payload = JSON.parse(dataLine.slice(6)) as {
        type: 'routing' | 'delta' | 'done' | 'error';
        routingMeta?: RoutingMeta;
        model?: string;
        text?: string;
        message?: string;
        attempts?: RoutingAttempt[];
      };
      if (payload.type === 'routing' && payload.routingMeta) {
        capturedMeta = payload.routingMeta;
        capturedModel = payload.routingMeta.finalModel;
        onRouting?.(payload.routingMeta);
      } else if (payload.type === 'delta' && payload.text) {
        onDelta(payload.text);
      } else if (payload.type === 'done' && payload.model) {
        capturedModel = payload.model;
      } else if (payload.type === 'error') {
        const errorObj = new Error(payload.message || 'Streaming error') as ApiErrorWithAttempts;
        if (Array.isArray(payload.attempts)) errorObj.attempts = payload.attempts;
        throw errorObj;
      }
    }
  }

  return { model: capturedModel, routingMeta: capturedMeta };
}
