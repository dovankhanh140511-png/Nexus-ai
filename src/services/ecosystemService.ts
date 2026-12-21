import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ECOSYSTEM_BOUNDS,
  type AppReachabilityStatus,
  type AuditAction,
  type ConsentFlowId,
  type EcosystemAppConfig,
  type EcosystemAppId,
  type ForgeOutputHint,
  type IntegrationAuditLog,
  type PacketStatus,
  type SharedCitation,
  type SharedPacket,
  type SharedPacketMetadata,
  type SharedProfile,
  type SharingConsent,
} from '../types/ecosystem';

const LOCAL_URLS_KEY = 'nexus_ecosystem_urls_v1';

export const CONSENT_FLOW_DEFINITIONS: Array<{
  flowId: ConsentFlowId;
  sourceApp: EcosystemAppId;
  targetApp: 'nexus' | 'forge';
}> = [
  { flowId: 'nexus_to_forge', sourceApp: 'nexus', targetApp: 'forge' },
  { flowId: 'forge_to_nexus', sourceApp: 'forge', targetApp: 'nexus' },
  { flowId: 'athletix_to_nexus', sourceApp: 'athletix', targetApp: 'nexus' },
  { flowId: 'athletix_to_forge', sourceApp: 'athletix', targetApp: 'forge' },
];

export const DEFAULT_APP_NAMES: Record<EcosystemAppId, string> = {
  nexus: 'NEXUS AI',
  forge: 'FORGE AI',
  athletix: 'ATHLETIX',
};

function clip(value: string | undefined | null, maxLen: number): string {
  if (!value) return '';
  return String(value).slice(0, maxLen);
}

function toIsoString(ts: unknown): string | null {
  if (!ts) return null;
  if (ts instanceof Timestamp) return ts.toDate().toISOString();
  if (typeof ts === 'string') return ts;
  if (typeof (ts as { toDate?: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toISOString();
  }
  return null;
}

export function normalizeHttpsUrl(raw: string): { ok: boolean; url: string; reason?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, url: '' };
  if (trimmed.length > ECOSYSTEM_BOUNDS.APP_URL_MAX) {
    return { ok: false, url: '', reason: 'URL exceeds 500 characters.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, url: '', reason: 'Only HTTPS URLs are allowed.' };
    }
    return { ok: true, url: parsed.toString().replace(/\/+$/, '') };
  } catch {
    return { ok: false, url: '', reason: 'Invalid URL format.' };
  }
}

export function sanitizeCitations(citations: SharedCitation[]): SharedCitation[] {
  return citations.slice(0, ECOSYSTEM_BOUNDS.CITATIONS_MAX).map((c) => {
    const out: SharedCitation = {};
    if (c.title) out.title = clip(c.title, ECOSYSTEM_BOUNDS.CITATION_TITLE_MAX);
    if (c.url) out.url = clip(c.url, ECOSYSTEM_BOUNDS.CITATION_URL_MAX);
    if (c.locationRef) out.locationRef = clip(c.locationRef, ECOSYSTEM_BOUNDS.CITATION_REF_MAX);
    return out;
  });
}

export function sanitizeMetadata(meta: SharedPacketMetadata): SharedPacketMetadata {
  const out: SharedPacketMetadata = {};
  if (meta.sourceRecordId) out.sourceRecordId = clip(meta.sourceRecordId, 128);
  if (meta.depth) out.depth = clip(meta.depth, 32);
  if (meta.category) out.category = clip(meta.category, 100);
  if (meta.modelUsed) out.modelUsed = clip(meta.modelUsed, 80);
  if (meta.exportedByApp) out.exportedByApp = clip(meta.exportedByApp, 32);
  return out;
}

export function createDefaultConsents(ownerId: string): Record<ConsentFlowId, SharingConsent> {
  const map = {} as Record<ConsentFlowId, SharingConsent>;
  for (const def of CONSENT_FLOW_DEFINITIONS) {
    map[def.flowId] = {
      ownerId,
      flowId: def.flowId,
      sourceApp: def.sourceApp,
      targetApp: def.targetApp,
      enabled: false, // Strictly OFF by default per user decision
      allowStructuredData: true,
      allowCitations: true,
      createdAt: null,
      updatedAt: null,
    };
  }
  return map;
}

export function loadLocalAppUrls(): Record<EcosystemAppId, string> {
  try {
    const raw = localStorage.getItem(LOCAL_URLS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<EcosystemAppId, string>>;
      return {
        nexus: typeof window !== 'undefined' ? window.location.origin : '',
        forge: typeof parsed.forge === 'string' ? parsed.forge : '',
        athletix: typeof parsed.athletix === 'string' ? parsed.athletix : '',
      };
    }
  } catch {
    // ignore storage parse failure
  }
  return {
    nexus: typeof window !== 'undefined' ? window.location.origin : '',
    forge: '',
    athletix: '',
  };
}

export function saveLocalAppUrl(appId: EcosystemAppId, url: string): void {
  try {
    const current = loadLocalAppUrls();
    current[appId] = url;
    localStorage.setItem(LOCAL_URLS_KEY, JSON.stringify(current));
  } catch {
    // ignore quota errors
  }
}

export function createDefaultApps(ownerId: string): Record<EcosystemAppId, EcosystemAppConfig> {
  const local = loadLocalAppUrls();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return {
    nexus: {
      ownerId,
      appId: 'nexus',
      appName: DEFAULT_APP_NAMES.nexus,
      appUrl: origin,
      lastStatus: 'online',
      lastLatencyMs: 0,
      lastCheckedAt: new Date().toISOString(),
    },
    forge: {
      ownerId,
      appId: 'forge',
      appName: DEFAULT_APP_NAMES.forge,
      appUrl: local.forge,
      lastStatus: local.forge ? 'unconfigured' : 'unconfigured',
      lastLatencyMs: null,
      lastCheckedAt: '',
    },
    athletix: {
      ownerId,
      appId: 'athletix',
      appName: DEFAULT_APP_NAMES.athletix,
      appUrl: local.athletix,
      lastStatus: 'unconfigured',
      lastLatencyMs: null,
      lastCheckedAt: '',
    },
  };
}

// --- Firestore Operations ---

export async function writeAuditLog(
  uid: string,
  entry: {
    action: AuditAction;
    sourceApp: EcosystemAppId | 'ecosystem';
    targetApp: EcosystemAppId | 'ecosystem';
    packetId?: string;
    packetType?: string;
    title: string;
    citationCount?: number;
    detail?: string;
  }
): Promise<void> {
  const path = `users/${uid}/audit_logs`;
  try {
    await addDoc(collection(db, 'users', uid, 'audit_logs'), {
      ownerId: uid,
      action: entry.action,
      sourceApp: entry.sourceApp,
      targetApp: entry.targetApp,
      packetId: clip(entry.packetId || '', ECOSYSTEM_BOUNDS.PACKET_ID_MAX),
      packetType: clip(entry.packetType || '', ECOSYSTEM_BOUNDS.PACKET_TYPE_MAX),
      title: clip(entry.title || 'Ecosystem Event', ECOSYSTEM_BOUNDS.TITLE_MAX) || 'Ecosystem Event',
      citationCount: Math.min(50, Math.max(0, Math.round(entry.citationCount || 0))),
      detail: clip(entry.detail || '', ECOSYSTEM_BOUNDS.DETAIL_MAX),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function syncUserProfile(
  uid: string,
  payload: {
    displayName: string;
    email: string;
    photoURL: string;
    preferredLanguage: 'vi' | 'en';
    preferredTheme: 'dark' | 'light';
  }
): Promise<SharedProfile> {
  const path = `users/${uid}/private/profile`;
  const ref = doc(db, 'users', uid, 'private', 'profile');
  try {
    const snap = await getDoc(ref);
    const clean = {
      displayName: clip(payload.displayName || 'User', ECOSYSTEM_BOUNDS.DISPLAY_NAME_MAX),
      email: clip(payload.email || '', ECOSYSTEM_BOUNDS.EMAIL_MAX),
      photoURL: clip(payload.photoURL || '', ECOSYSTEM_BOUNDS.PHOTO_URL_MAX),
      preferredLanguage: payload.preferredLanguage,
      preferredTheme: payload.preferredTheme,
    };

    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(uid, {
        action: 'profile_synced',
        sourceApp: 'nexus',
        targetApp: 'ecosystem',
        title: clean.displayName || 'Profile initialized',
        detail: `Synced basic profile (${clean.preferredLanguage}, ${clean.preferredTheme}).`,
      });
    } else {
      await updateDoc(ref, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      ownerId: uid,
      ...clean,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchProfile(uid: string): Promise<SharedProfile | null> {
  const path = `users/${uid}/private/profile`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      ownerId: String(d.ownerId || uid),
      displayName: String(d.displayName || ''),
      email: String(d.email || ''),
      photoURL: String(d.photoURL || ''),
      preferredLanguage: d.preferredLanguage === 'en' ? 'en' : 'vi',
      preferredTheme: d.preferredTheme === 'light' ? 'light' : 'dark',
      createdAt: toIsoString(d.createdAt),
      updatedAt: toIsoString(d.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchConsents(uid: string): Promise<Record<ConsentFlowId, SharingConsent>> {
  const path = `users/${uid}/consents`;
  const result = createDefaultConsents(uid);
  try {
    const q = query(collection(db, 'users', uid, 'consents'), where('ownerId', '==', uid), limit(20));
    const snap = await getDocs(q);
    for (const dSnap of snap.docs) {
      const d = dSnap.data();
      const flowId = d.flowId as ConsentFlowId;
      if (flowId in result) {
        result[flowId] = {
          ownerId: uid,
          flowId,
          sourceApp: d.sourceApp as EcosystemAppId,
          targetApp: d.targetApp as 'nexus' | 'forge',
          enabled: Boolean(d.enabled),
          allowStructuredData: Boolean(d.allowStructuredData),
          allowCitations: Boolean(d.allowCitations),
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        };
      }
    }
    return result;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertConsent(
  uid: string,
  consent: {
    flowId: ConsentFlowId;
    enabled: boolean;
    allowStructuredData: boolean;
    allowCitations: boolean;
  }
): Promise<SharingConsent> {
  const def = CONSENT_FLOW_DEFINITIONS.find((f) => f.flowId === consent.flowId);
  if (!def) {
    throw new Error(`Invalid consent flowId: ${consent.flowId}`);
  }
  const path = `users/${uid}/consents/${consent.flowId}`;
  const ref = doc(db, 'users', uid, 'consents', consent.flowId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        flowId: def.flowId,
        sourceApp: def.sourceApp,
        targetApp: def.targetApp,
        enabled: consent.enabled,
        allowStructuredData: consent.allowStructuredData,
        allowCitations: consent.allowCitations,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        enabled: consent.enabled,
        allowStructuredData: consent.allowStructuredData,
        allowCitations: consent.allowCitations,
        updatedAt: serverTimestamp(),
      });
    }

    await writeAuditLog(uid, {
      action: 'consent_updated',
      sourceApp: def.sourceApp,
      targetApp: def.targetApp,
      title: `${def.flowId}: ${consent.enabled ? 'ENABLED' : 'DISABLED'}`,
      detail: `structured=${consent.allowStructuredData}, citations=${consent.allowCitations}`,
    });

    return {
      ownerId: uid,
      flowId: def.flowId,
      sourceApp: def.sourceApp,
      targetApp: def.targetApp,
      enabled: consent.enabled,
      allowStructuredData: consent.allowStructuredData,
      allowCitations: consent.allowCitations,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchAppRegistry(uid: string): Promise<Record<EcosystemAppId, EcosystemAppConfig>> {
  const path = `users/${uid}/app_registry`;
  const result = createDefaultApps(uid);
  try {
    const q = query(collection(db, 'users', uid, 'app_registry'), where('ownerId', '==', uid), limit(10));
    const snap = await getDocs(q);
    for (const dSnap of snap.docs) {
      const d = dSnap.data();
      const appId = d.appId as EcosystemAppId;
      if (appId in result) {
        const url = typeof d.appUrl === 'string' ? d.appUrl : '';
        if (appId !== 'nexus' && url) saveLocalAppUrl(appId, url);
        result[appId] = {
          ownerId: uid,
          appId,
          appName: String(d.appName || DEFAULT_APP_NAMES[appId]),
          appUrl: appId === 'nexus' && typeof window !== 'undefined' ? window.location.origin : url,
          lastStatus: (d.lastStatus as AppReachabilityStatus) || 'unconfigured',
          lastLatencyMs: typeof d.lastLatencyMs === 'number' ? d.lastLatencyMs : null,
          lastCheckedAt: String(d.lastCheckedAt || ''),
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        };
      }
    }
    return result;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertAppConfig(
  uid: string,
  appId: EcosystemAppId,
  patch: {
    appUrl: string;
    lastStatus: AppReachabilityStatus;
    lastLatencyMs: number | null;
    lastCheckedAt: string;
    logChange?: boolean;
  }
): Promise<EcosystemAppConfig> {
  const norm = normalizeHttpsUrl(patch.appUrl);
  if (!norm.ok) {
    throw new Error(norm.reason || 'Invalid HTTPS URL');
  }
  const path = `users/${uid}/app_registry/${appId}`;
  const ref = doc(db, 'users', uid, 'app_registry', appId);
  const appName = clip(DEFAULT_APP_NAMES[appId], ECOSYSTEM_BOUNDS.APP_NAME_MAX);
  try {
    const snap = await getDoc(ref);
    const fields = {
      appName,
      appUrl: clip(norm.url, ECOSYSTEM_BOUNDS.APP_URL_MAX),
      lastStatus: patch.lastStatus,
      lastLatencyMs: patch.lastLatencyMs === null ? null : Math.min(60000, Math.max(0, Math.round(patch.lastLatencyMs))),
      lastCheckedAt: clip(patch.lastCheckedAt, 64),
    };

    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        appId,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    }

    if (patch.logChange) {
      await writeAuditLog(uid, {
        action: 'app_url_updated',
        sourceApp: 'nexus',
        targetApp: appId,
        title: `${appName} URL updated`,
        detail: norm.url ? `Configured ${norm.url}` : 'Cleared URL',
      });
    }

    saveLocalAppUrl(appId, norm.url);

    return {
      ownerId: uid,
      appId,
      ...fields,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function pingAppEndpoint(url: string): Promise<{
  ok: boolean;
  status: 'online' | 'unreachable';
  statusCode: number | null;
  latencyMs: number | null;
  checkedAt: string;
  error?: string;
}> {
  const res = await fetch('/api/ecosystem/ping', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  const data = await res.json();
  return {
    ok: Boolean(data.ok),
    status: data.status === 'online' ? 'online' : 'unreachable',
    statusCode: typeof data.statusCode === 'number' ? data.statusCode : null,
    latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : null,
    checkedAt: typeof data.checkedAt === 'string' ? data.checkedAt : new Date().toISOString(),
    error: typeof data.error === 'string' ? data.error : undefined,
  };
}

export async function fetchSharedPackets(uid: string): Promise<SharedPacket[]> {
  const path = `users/${uid}/shared_packets`;
  try {
    const q = query(
      collection(db, 'users', uid, 'shared_packets'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        id: dSnap.id,
        ownerId: String(d.ownerId || uid),
        sourceApp: d.sourceApp as EcosystemAppId,
        targetApp: d.targetApp as 'nexus' | 'forge',
        packetType: d.packetType as SharedPacket['packetType'],
        forgeOutputHint: (d.forgeOutputHint as ForgeOutputHint) || 'none',
        title: String(d.title || ''),
        summary: String(d.summary || ''),
        contentMarkdown: String(d.contentMarkdown || ''),
        citations: Array.isArray(d.citations) ? (d.citations as SharedCitation[]) : [],
        metadata: (d.metadata as SharedPacketMetadata) || {},
        status: (d.status as PacketStatus) || 'pending',
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      };
    });
  } catch (err) {
    // Fallback query without composite index requirement if index is not yet created
    try {
      const qFallback = query(
        collection(db, 'users', uid, 'shared_packets'),
        where('ownerId', '==', uid),
        limit(50)
      );
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((dSnap) => {
          const d = dSnap.data();
          return {
            id: dSnap.id,
            ownerId: String(d.ownerId || uid),
            sourceApp: d.sourceApp as EcosystemAppId,
            targetApp: d.targetApp as 'nexus' | 'forge',
            packetType: d.packetType as SharedPacket['packetType'],
            forgeOutputHint: (d.forgeOutputHint as ForgeOutputHint) || 'none',
            title: String(d.title || ''),
            summary: String(d.summary || ''),
            contentMarkdown: String(d.contentMarkdown || ''),
            citations: Array.isArray(d.citations) ? (d.citations as SharedCitation[]) : [],
            metadata: (d.metadata as SharedPacketMetadata) || {},
            status: (d.status as PacketStatus) || 'pending',
            createdAt: toIsoString(d.createdAt),
            updatedAt: toIsoString(d.updatedAt),
          };
        })
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    } catch (innerErr) {
      handleFirestoreError(innerErr || err, OperationType.LIST, path);
    }
  }
}

export async function createSharedPacketFromNexus(
  uid: string,
  consent: SharingConsent | undefined,
  draft: {
    targetApp: string; // typed loosely so runtime isolation guard rejects 'athletix'
    packetType: 'research_report' | 'document_summary' | 'comparison_matrix' | 'decision_analysis';
    forgeOutputHint: ForgeOutputHint;
    title: string;
    summary: string;
    contentMarkdown: string;
    citations: SharedCitation[];
    metadata: SharedPacketMetadata;
  }
): Promise<SharedPacket> {
  // Strict ATHLETIX Coach isolation
  if (draft.targetApp !== 'forge') {
    throw new Error('ATHLETIX_ISOLATION: NEXUS AI cannot send control or data packets to ATHLETIX.');
  }
  if (!consent?.enabled) {
    throw new Error('CONSENT_REQUIRED: Sharing permission nexus_to_forge is disabled.');
  }

  const safeCitations = consent.allowCitations ? sanitizeCitations(draft.citations) : [];
  const safeMarkdown = consent.allowStructuredData
    ? clip(draft.contentMarkdown, ECOSYSTEM_BOUNDS.MARKDOWN_MAX)
    : '';
  const safeTitle = clip(draft.title.trim() || 'Untitled NEXUS Packet', ECOSYSTEM_BOUNDS.TITLE_MAX);
  const safeSummary = clip(draft.summary, ECOSYSTEM_BOUNDS.SUMMARY_MAX);
  const safeMeta = sanitizeMetadata({ ...draft.metadata, exportedByApp: 'nexus' });

  const path = `users/${uid}/shared_packets`;
  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'shared_packets'), {
      ownerId: uid,
      sourceApp: 'nexus',
      targetApp: 'forge',
      packetType: draft.packetType,
      forgeOutputHint: draft.forgeOutputHint,
      title: safeTitle,
      summary: safeSummary,
      contentMarkdown: safeMarkdown,
      citations: safeCitations,
      metadata: safeMeta,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await writeAuditLog(uid, {
      action: 'packet_sent',
      sourceApp: 'nexus',
      targetApp: 'forge',
      packetId: docRef.id,
      packetType: draft.packetType,
      title: safeTitle,
      citationCount: safeCitations.length,
      detail: `outputHint=${draft.forgeOutputHint}, structured=${consent.allowStructuredData}`,
    });

    const now = new Date().toISOString();
    return {
      id: docRef.id,
      ownerId: uid,
      sourceApp: 'nexus',
      targetApp: 'forge',
      packetType: draft.packetType,
      forgeOutputHint: draft.forgeOutputHint,
      title: safeTitle,
      summary: safeSummary,
      contentMarkdown: safeMarkdown,
      citations: safeCitations,
      metadata: safeMeta,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePacketStatus(
  uid: string,
  packet: SharedPacket,
  nextStatus: 'accepted' | 'rejected' | 'revoked'
): Promise<void> {
  if (packet.status !== 'pending') {
    throw new Error(`Packet is already in terminal state: ${packet.status}`);
  }
  const path = `users/${uid}/shared_packets/${packet.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'shared_packets', packet.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

    const action: AuditAction =
      nextStatus === 'accepted'
        ? 'packet_accepted'
        : nextStatus === 'rejected'
          ? 'packet_rejected'
          : 'packet_revoked';

    await writeAuditLog(uid, {
      action,
      sourceApp: packet.sourceApp,
      targetApp: packet.targetApp,
      packetId: packet.id,
      packetType: packet.packetType,
      title: packet.title,
      citationCount: packet.citations.length,
      detail: `Status transitioned pending -> ${nextStatus}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchAuditLogs(uid: string): Promise<IntegrationAuditLog[]> {
  const path = `users/${uid}/audit_logs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'audit_logs'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        id: dSnap.id,
        ownerId: String(d.ownerId || uid),
        action: d.action as AuditAction,
        sourceApp: d.sourceApp as EcosystemAppId | 'ecosystem',
        targetApp: d.targetApp as EcosystemAppId | 'ecosystem',
        packetId: String(d.packetId || ''),
        packetType: String(d.packetType || ''),
        title: String(d.title || ''),
        citationCount: Number(d.citationCount || 0),
        detail: String(d.detail || ''),
        createdAt: toIsoString(d.createdAt),
      };
    });
  } catch (err) {
    try {
      const qFallback = query(collection(db, 'users', uid, 'audit_logs'), where('ownerId', '==', uid), limit(100));
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((dSnap) => {
          const d = dSnap.data();
          return {
            id: dSnap.id,
            ownerId: String(d.ownerId || uid),
            action: d.action as AuditAction,
            sourceApp: d.sourceApp as EcosystemAppId | 'ecosystem',
            targetApp: d.targetApp as EcosystemAppId | 'ecosystem',
            packetId: String(d.packetId || ''),
            packetType: String(d.packetType || ''),
            title: String(d.title || ''),
            citationCount: Number(d.citationCount || 0),
            detail: String(d.detail || ''),
            createdAt: toIsoString(d.createdAt),
          };
        })
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    } catch (innerErr) {
      handleFirestoreError(innerErr || err, OperationType.LIST, path);
    }
  }
}
