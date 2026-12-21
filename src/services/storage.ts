import type {
  ChatMessage,
  ComparisonRecord,
  Conversation,
  DecisionRecord,
  DocumentRecord,
  KnowledgeItem,
  ModelEventLog,
  Project,
  ResearchReport,
  UsageLog,
} from '../types/nexus';

const DB_NAME = 'nexus_ai_workspace_v1';
const DB_VERSION = 2;

export type StoreName =
  | 'projects'
  | 'research_reports'
  | 'comparisons'
  | 'documents'
  | 'decisions'
  | 'knowledge_items'
  | 'conversations'
  | 'messages'
  | 'usage_logs'
  | 'model_events';

const ALL_STORES: StoreName[] = [
  'projects',
  'research_reports',
  'comparisons',
  'documents',
  'decisions',
  'knowledge_items',
  'conversations',
  'messages',
  'usage_logs',
  'model_events',
];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      for (const storeName of ALL_STORES) {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        }
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });

  return dbPromise;
}

export async function getAllRecords<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error(`Failed reading ${storeName}`));
  });
}

export async function putRecord<T extends { id: string }>(storeName: StoreName, item: T): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(item);
    req.onsuccess = () => resolve(item);
    req.onerror = () => reject(req.error ?? new Error(`Failed saving to ${storeName}`));
  });
}

export async function deleteRecordPermanently(storeName: StoreName, id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error(`Failed deleting from ${storeName}`));
  });
}

export async function softDeleteRecord<T extends { id: string; deletedAt: string | null }>(
  storeName: StoreName,
  item: T
): Promise<T> {
  const updated: T = { ...item, deletedAt: new Date().toISOString() };
  return putRecord(storeName, updated);
}

export async function restoreRecord<T extends { id: string; deletedAt: string | null }>(
  storeName: StoreName,
  item: T
): Promise<T> {
  const updated: T = { ...item, deletedAt: null };
  return putRecord(storeName, updated);
}

export interface WorkspaceBackup {
  version: number;
  exportedAt: string;
  data: {
    projects: Project[];
    research_reports: ResearchReport[];
    comparisons: ComparisonRecord[];
    documents: DocumentRecord[];
    decisions: DecisionRecord[];
    knowledge_items: KnowledgeItem[];
    conversations: Conversation[];
    messages: ChatMessage[];
    usage_logs: UsageLog[];
    model_events?: ModelEventLog[];
  };
}

export async function exportWorkspaceBackup(): Promise<WorkspaceBackup> {
  const [
    projects,
    research_reports,
    comparisons,
    documents,
    decisions,
    knowledge_items,
    conversations,
    messages,
    usage_logs,
    model_events,
  ] = await Promise.all([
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

  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    data: {
      projects,
      research_reports,
      comparisons,
      documents,
      decisions,
      knowledge_items,
      conversations,
      messages,
      usage_logs,
      model_events,
    },
  };
}

export async function importWorkspaceBackup(backup: WorkspaceBackup): Promise<void> {
  if (!backup || typeof backup !== 'object' || !backup.data) {
    throw new Error('Invalid backup structure');
  }

  const db = await openDb();
  for (const storeName of ALL_STORES) {
    const items = (backup.data[storeName] ?? []) as Array<{ id: string }>;
    if (!Array.isArray(items)) continue;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      for (const item of items) {
        if (item && typeof item.id === 'string') {
          store.put(item);
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error(`Import failed for ${storeName}`));
    });
  }
}

export function createId(prefix = 'nx'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}
