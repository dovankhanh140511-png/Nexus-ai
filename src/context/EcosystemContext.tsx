import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { auth, googleProvider, isQuotaError, testConnection } from '../lib/firebase';
import {
  createDefaultApps,
  createDefaultConsents,
  createSharedPacketFromNexus,
  fetchAppRegistry,
  fetchAuditLogs,
  fetchConsents,
  fetchSharedPackets,
  normalizeHttpsUrl,
  pingAppEndpoint,
  saveLocalAppUrl,
  syncUserProfile,
  updatePacketStatus,
  upsertAppConfig,
  upsertConsent,
} from '../services/ecosystemService';
import { createId } from '../services/storage';
import type {
  ConsentFlowId,
  EcosystemAppConfig,
  EcosystemAppId,
  ForgeOutputHint,
  IntegrationAuditLog,
  SendToForgeDraft,
  SharedPacket,
  SharedProfile,
  SharingConsent,
} from '../types/ecosystem';
import type { KnowledgeItem } from '../types/nexus';
import { useWorkspace } from './WorkspaceContext';

interface EcosystemContextValue {
  authReady: boolean;
  user: User | null;
  authLoading: boolean;
  dataLoading: boolean;
  quotaExceeded: boolean;
  ecosystemError: string | null;
  profile: SharedProfile | null;
  consents: Record<ConsentFlowId, SharingConsent>;
  apps: Record<EcosystemAppId, EcosystemAppConfig>;
  packets: SharedPacket[];
  auditLogs: IntegrationAuditLog[];
  pendingInboxCount: number;
  sendModalDraft: SendToForgeDraft | null;
  openSendToForge: (draft: SendToForgeDraft) => void;
  closeSendToForge: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  syncProfileNow: () => Promise<void>;
  toggleConsent: (
    flowId: ConsentFlowId,
    patch: { enabled: boolean; allowStructuredData: boolean; allowCitations: boolean }
  ) => Promise<void>;
  updateAppUrl: (appId: EcosystemAppId, url: string) => Promise<{ ok: boolean; error?: string }>;
  checkAppStatus: (appId: EcosystemAppId) => Promise<void>;
  sendPacketToForge: (draft: SendToForgeDraft, outputHint: ForgeOutputHint) => Promise<SharedPacket | null>;
  acceptPacketToKnowledge: (packet: SharedPacket, projectId?: string | null) => Promise<void>;
  rejectPacket: (packet: SharedPacket) => Promise<void>;
  revokePacket: (packet: SharedPacket) => Promise<void>;
  refreshEcosystemData: () => Promise<void>;
}

const EcosystemContext = createContext<EcosystemContextValue | null>(null);

function extractReadableError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed?.error) return parsed.error;
  } catch {
    // plain message
  }
  return raw;
}

export function EcosystemProvider({ children }: { children: React.ReactNode }) {
  const { language, theme, notify, saveKnowledge } = useWorkspace();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [ecosystemError, setEcosystemError] = useState<string | null>(null);

  const [profile, setProfile] = useState<SharedProfile | null>(null);
  const [consents, setConsents] = useState<Record<ConsentFlowId, SharingConsent>>(() =>
    createDefaultConsents('anonymous')
  );
  const [apps, setApps] = useState<Record<EcosystemAppId, EcosystemAppConfig>>(() =>
    createDefaultApps('anonymous')
  );
  const [packets, setPackets] = useState<SharedPacket[]>([]);
  const [auditLogs, setAuditLogs] = useState<IntegrationAuditLog[]>([]);
  const [sendModalDraft, setSendModalDraft] = useState<SendToForgeDraft | null>(null);

  const langRef = useRef(language);
  const themeRef = useRef(theme);
  langRef.current = language;
  themeRef.current = theme;

  const handleError = useCallback(
    (err: unknown, fallbackTitle: string) => {
      if (isQuotaError(err)) {
        setQuotaExceeded(true);
      }
      const msg = extractReadableError(err);
      setEcosystemError(msg);
      notify({ title: fallbackTitle, description: msg, variant: 'error' }, true);
    },
    [notify]
  );

  const loadUserData = useCallback(
    async (uid: string, authUser?: User | null) => {
      setDataLoading(true);
      setEcosystemError(null);
      try {
        const [loadedConsents, loadedApps, loadedPackets, loadedLogs] = await Promise.all([
          fetchConsents(uid),
          fetchAppRegistry(uid),
          fetchSharedPackets(uid),
          fetchAuditLogs(uid),
        ]);
        setConsents(loadedConsents);
        setApps(loadedApps);
        setPackets(loadedPackets);
        setAuditLogs(loadedLogs);

        if (authUser) {
          const synced = await syncUserProfile(uid, {
            displayName: authUser.displayName || authUser.email?.split('@')[0] || 'User',
            email: authUser.email || '',
            photoURL: authUser.photoURL || '',
            preferredLanguage: langRef.current,
            preferredTheme: themeRef.current,
          });
          setProfile(synced);
        }
      } catch (err) {
        handleError(
          err,
          langRef.current === 'vi' ? 'Không thể tải dữ liệu Ecosystem' : 'Failed to load Ecosystem data'
        );
      } finally {
        setDataLoading(false);
      }
    },
    [handleError]
  );

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void loadUserData(firebaseUser.uid, firebaseUser);
      } else {
        setProfile(null);
        setConsents(createDefaultConsents('anonymous'));
        setApps(createDefaultApps('anonymous'));
        setPackets([]);
        setAuditLogs([]);
        setEcosystemError(null);
      }
    });
    return () => unsub();
  }, [loadUserData]);

  const signInWithGoogle = useCallback(async () => {
    setAuthLoading(true);
    setEcosystemError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      notify(
        {
          title: langRef.current === 'vi' ? 'Đã đăng nhập Ecosystem' : 'Signed in to Ecosystem',
          description:
            langRef.current === 'vi'
              ? 'Tài khoản Google dùng chung cho NEXUS AI, FORGE AI và ATHLETIX.'
              : 'Shared Google account active for NEXUS AI, FORGE AI, and ATHLETIX.',
          variant: 'success',
        },
        true
      );
    } catch (err) {
      handleError(
        err,
        langRef.current === 'vi' ? 'Đăng nhập Google thất bại' : 'Google sign-in failed'
      );
    } finally {
      setAuthLoading(false);
    }
  }, [handleError, notify]);

  const signOutUser = useCallback(async () => {
    setAuthLoading(true);
    try {
      await signOut(auth);
      notify(
        {
          title: langRef.current === 'vi' ? 'Đã đăng xuất Ecosystem' : 'Signed out of Ecosystem',
          description:
            langRef.current === 'vi'
              ? 'NEXUS AI vẫn hoạt động bình thường với dữ liệu cục bộ.'
              : 'NEXUS AI continues working normally with local storage.',
          variant: 'info',
        },
        false
      );
    } catch (err) {
      handleError(err, langRef.current === 'vi' ? 'Đăng xuất thất bại' : 'Sign-out failed');
    } finally {
      setAuthLoading(false);
    }
  }, [handleError, notify]);

  const syncProfileNow = useCallback(async () => {
    if (!user) return;
    try {
      const synced = await syncUserProfile(user.uid, {
        displayName: user.displayName || user.email?.split('@')[0] || 'User',
        email: user.email || '',
        photoURL: user.photoURL || '',
        preferredLanguage: language,
        preferredTheme: theme,
      });
      setProfile(synced);
      notify(
        {
          title: language === 'vi' ? 'Đã đồng bộ hồ sơ chung' : 'Shared profile synced',
          variant: 'success',
        },
        false
      );
    } catch (err) {
      handleError(err, language === 'vi' ? 'Đồng bộ hồ sơ thất bại' : 'Profile sync failed');
    }
  }, [user, language, theme, notify, handleError]);

  const toggleConsent = useCallback(
    async (
      flowId: ConsentFlowId,
      patch: { enabled: boolean; allowStructuredData: boolean; allowCitations: boolean }
    ) => {
      if (!user) {
        notify(
          {
            title: language === 'vi' ? 'Cần đăng nhập Google' : 'Google sign-in required',
            description:
              language === 'vi'
                ? 'Vui lòng đăng nhập để thay đổi quyền chia sẻ dữ liệu.'
                : 'Sign in to configure cross-app sharing permissions.',
            variant: 'warning',
          },
          false
        );
        return;
      }
      try {
        const updated = await upsertConsent(user.uid, { flowId, ...patch });
        setConsents((prev) => ({ ...prev, [flowId]: updated }));
        const logs = await fetchAuditLogs(user.uid);
        setAuditLogs(logs);
        notify(
          {
            title:
              language === 'vi'
                ? `Đã cập nhật quyền ${flowId}`
                : `Updated permission ${flowId}`,
            description: updated.enabled
              ? language === 'vi'
                ? 'Đã bật chia sẻ dữ liệu chủ động cho luồng này.'
                : 'Opt-in sharing enabled for this flow.'
              : language === 'vi'
                ? 'Đã tắt chia sẻ dữ liệu cho luồng này.'
                : 'Sharing disabled for this flow.',
            variant: 'info',
          },
          true
        );
      } catch (err) {
        handleError(err, language === 'vi' ? 'Không thể lưu quyền chia sẻ' : 'Failed to update consent');
      }
    },
    [user, language, notify, handleError]
  );

  const updateAppUrl = useCallback(
    async (appId: EcosystemAppId, rawUrl: string): Promise<{ ok: boolean; error?: string }> => {
      if (appId === 'nexus') {
        return { ok: true };
      }
      const norm = normalizeHttpsUrl(rawUrl);
      if (!norm.ok) {
        const errorText =
          language === 'vi'
            ? 'URL phải để trống hoặc bắt đầu bằng https:// hợp lệ.'
            : norm.reason || 'URL must be empty or a valid https:// address.';
        return { ok: false, error: errorText };
      }

      saveLocalAppUrl(appId, norm.url);
      setApps((prev) => ({
        ...prev,
        [appId]: {
          ...prev[appId],
          appUrl: norm.url,
          lastStatus: norm.url ? 'unconfigured' : 'unconfigured',
          lastLatencyMs: null,
          lastCheckedAt: '',
        },
      }));

      if (user) {
        try {
          const saved = await upsertAppConfig(user.uid, appId, {
            appUrl: norm.url,
            lastStatus: 'unconfigured',
            lastLatencyMs: null,
            lastCheckedAt: '',
            logChange: true,
          });
          setApps((prev) => ({ ...prev, [appId]: saved }));
          const logs = await fetchAuditLogs(user.uid);
          setAuditLogs(logs);
        } catch (err) {
          handleError(err, language === 'vi' ? 'Không thể lưu URL lên Firestore' : 'Failed to save app URL');
          return { ok: false, error: extractReadableError(err) };
        }
      }

      notify(
        {
          title:
            language === 'vi'
              ? `Đã lưu URL cho ${apps[appId].appName}`
              : `Saved URL for ${apps[appId].appName}`,
          description: norm.url || (language === 'vi' ? 'Đã xóa URL' : 'URL cleared'),
          variant: 'success',
        },
        false
      );
      return { ok: true };
    },
    [user, apps, language, notify, handleError]
  );

  const checkAppStatus = useCallback(
    async (appId: EcosystemAppId) => {
      const target = apps[appId];
      if (!target?.appUrl) {
        setApps((prev) => ({
          ...prev,
          [appId]: { ...prev[appId], lastStatus: 'unconfigured', lastLatencyMs: null },
        }));
        return;
      }

      setApps((prev) => ({
        ...prev,
        [appId]: { ...prev[appId], lastStatus: 'checking' },
      }));

      try {
        const res = await pingAppEndpoint(target.appUrl);
        const nextConfig: EcosystemAppConfig = {
          ...target,
          lastStatus: res.status,
          lastLatencyMs: res.latencyMs,
          lastCheckedAt: res.checkedAt,
        };
        setApps((prev) => ({ ...prev, [appId]: nextConfig }));

        if (user && appId !== 'nexus') {
          await upsertAppConfig(user.uid, appId, {
            appUrl: target.appUrl,
            lastStatus: res.status,
            lastLatencyMs: res.latencyMs,
            lastCheckedAt: res.checkedAt,
            logChange: false,
          });
        }

        notify(
          {
            title: `${target.appName}: ${
              res.status === 'online'
                ? language === 'vi'
                  ? 'Đang hoạt động'
                  : 'Online'
                : language === 'vi'
                  ? 'Không phản hồi'
                  : 'Unreachable'
            }`,
            description:
              res.status === 'online'
                ? `HTTP ${res.statusCode ?? '-'} · ${res.latencyMs ?? 0}ms`
                : res.error || (res.statusCode ? `HTTP ${res.statusCode}` : undefined),
            variant: res.status === 'online' ? 'success' : 'warning',
          },
          false
        );
      } catch (err) {
        setApps((prev) => ({
          ...prev,
          [appId]: {
            ...prev[appId],
            lastStatus: 'unreachable',
            lastCheckedAt: new Date().toISOString(),
          },
        }));
        handleError(err, language === 'vi' ? 'Kiểm tra trạng thái thất bại' : 'Reachability check failed');
      }
    },
    [apps, user, language, notify, handleError]
  );

  const sendPacketToForge = useCallback(
    async (draft: SendToForgeDraft, outputHint: ForgeOutputHint): Promise<SharedPacket | null> => {
      if (!user) {
        notify(
          {
            title: language === 'vi' ? 'Cần đăng nhập Google' : 'Google sign-in required',
            description:
              language === 'vi'
                ? 'Vui lòng đăng nhập ở mục Hệ sinh thái để gửi dữ liệu sang FORGE AI.'
                : 'Sign in under Ecosystem Hub to send data to FORGE AI.',
            variant: 'warning',
          },
          false
        );
        return null;
      }

      try {
        const packet = await createSharedPacketFromNexus(user.uid, consents.nexus_to_forge, {
          targetApp: 'forge',
          packetType: draft.packetType,
          forgeOutputHint: outputHint,
          title: draft.title,
          summary: draft.summary,
          contentMarkdown: draft.contentMarkdown,
          citations: draft.citations,
          metadata: draft.metadata,
        });
        setPackets((prev) => [packet, ...prev]);
        const logs = await fetchAuditLogs(user.uid);
        setAuditLogs(logs);
        notify(
          {
            title: language === 'vi' ? 'Đã gửi sang FORGE AI' : 'Sent to FORGE AI',
            description: `${packet.title} (${packet.citations.length} ${
              language === 'vi' ? 'nguồn trích dẫn' : 'citations'
            })`,
            variant: 'success',
          },
          true
        );
        return packet;
      } catch (err) {
        handleError(err, language === 'vi' ? 'Không thể gửi dữ liệu sang FORGE' : 'Failed to send to FORGE');
        return null;
      }
    },
    [user, consents.nexus_to_forge, language, notify, handleError]
  );

  const acceptPacketToKnowledge = useCallback(
    async (packet: SharedPacket, projectId: string | null = null) => {
      if (!user) return;
      try {
        const citationsBlock =
          packet.citations.length > 0
            ? `\n\n### ${language === 'vi' ? 'Nguồn tham chiếu gốc' : 'Original Citations'}\n` +
              packet.citations
                .map((c, idx) => {
                  const title = c.title || c.url || c.locationRef || `Ref ${idx + 1}`;
                  const extra = [c.url, c.locationRef].filter(Boolean).join(' · ');
                  return `- ${title}${extra ? ` (${extra})` : ''}`;
                })
                .join('\n')
            : '';

        const now = new Date().toISOString();
        const item: KnowledgeItem = {
          id: createId('kb'),
          projectId,
          sourceType: 'report',
          sourceId: packet.id,
          title: packet.title,
          category:
            packet.sourceApp === 'athletix'
              ? 'ATHLETIX Report'
              : packet.sourceApp === 'forge'
                ? 'FORGE AI'
                : 'Shared Ecosystem',
          tags: [packet.sourceApp, packet.packetType],
          content: `${packet.summary ? `> ${packet.summary}\n\n` : ''}${packet.contentMarkdown}${citationsBlock}`,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };

        await saveKnowledge(item);
        await updatePacketStatus(user.uid, packet, 'accepted');
        setPackets((prev) =>
          prev.map((p) => (p.id === packet.id ? { ...p, status: 'accepted', updatedAt: now } : p))
        );
        const logs = await fetchAuditLogs(user.uid);
        setAuditLogs(logs);

        notify(
          {
            title:
              language === 'vi'
                ? 'Đã nhập vào Kho Kiến thức'
                : 'Imported into Knowledge Base',
            description: packet.title,
            variant: 'success',
          },
          true
        );
      } catch (err) {
        handleError(err, language === 'vi' ? 'Không thể tiếp nhận gói dữ liệu' : 'Failed to accept packet');
      }
    },
    [user, language, saveKnowledge, notify, handleError]
  );

  const rejectPacket = useCallback(
    async (packet: SharedPacket) => {
      if (!user) return;
      try {
        await updatePacketStatus(user.uid, packet, 'rejected');
        const now = new Date().toISOString();
        setPackets((prev) =>
          prev.map((p) => (p.id === packet.id ? { ...p, status: 'rejected', updatedAt: now } : p))
        );
        const logs = await fetchAuditLogs(user.uid);
        setAuditLogs(logs);
        notify(
          { title: language === 'vi' ? 'Đã từ chối gói dữ liệu' : 'Packet rejected', variant: 'info' },
          false
        );
      } catch (err) {
        handleError(err, language === 'vi' ? 'Không thể từ chối gói' : 'Failed to reject packet');
      }
    },
    [user, language, notify, handleError]
  );

  const revokePacket = useCallback(
    async (packet: SharedPacket) => {
      if (!user) return;
      try {
        await updatePacketStatus(user.uid, packet, 'revoked');
        const now = new Date().toISOString();
        setPackets((prev) =>
          prev.map((p) => (p.id === packet.id ? { ...p, status: 'revoked', updatedAt: now } : p))
        );
        const logs = await fetchAuditLogs(user.uid);
        setAuditLogs(logs);
        notify(
          { title: language === 'vi' ? 'Đã thu hồi gói đã gửi' : 'Sent packet revoked', variant: 'warning' },
          false
        );
      } catch (err) {
        handleError(err, language === 'vi' ? 'Không thể thu hồi gói' : 'Failed to revoke packet');
      }
    },
    [user, language, notify, handleError]
  );

  const refreshEcosystemData = useCallback(async () => {
    if (!user) return;
    await loadUserData(user.uid, null);
  }, [user, loadUserData]);

  const pendingInboxCount = useMemo(
    () => packets.filter((p) => p.targetApp === 'nexus' && p.status === 'pending').length,
    [packets]
  );

  const openSendToForge = useCallback((draft: SendToForgeDraft) => setSendModalDraft(draft), []);
  const closeSendToForge = useCallback(() => setSendModalDraft(null), []);

  const value = useMemo<EcosystemContextValue>(
    () => ({
      authReady,
      user,
      authLoading,
      dataLoading,
      quotaExceeded,
      ecosystemError,
      profile,
      consents,
      apps,
      packets,
      auditLogs,
      pendingInboxCount,
      sendModalDraft,
      openSendToForge,
      closeSendToForge,
      signInWithGoogle,
      signOutUser,
      syncProfileNow,
      toggleConsent,
      updateAppUrl,
      checkAppStatus,
      sendPacketToForge,
      acceptPacketToKnowledge,
      rejectPacket,
      revokePacket,
      refreshEcosystemData,
    }),
    [
      authReady,
      user,
      authLoading,
      dataLoading,
      quotaExceeded,
      ecosystemError,
      profile,
      consents,
      apps,
      packets,
      auditLogs,
      pendingInboxCount,
      sendModalDraft,
      openSendToForge,
      closeSendToForge,
      signInWithGoogle,
      signOutUser,
      syncProfileNow,
      toggleConsent,
      updateAppUrl,
      checkAppStatus,
      sendPacketToForge,
      acceptPacketToKnowledge,
      rejectPacket,
      revokePacket,
      refreshEcosystemData,
    ]
  );

  return <EcosystemContext.Provider value={value}>{children}</EcosystemContext.Provider>;
}

export function useEcosystem() {
  const ctx = useContext(EcosystemContext);
  if (!ctx) {
    throw new Error('useEcosystem must be used inside EcosystemProvider');
  }
  return ctx;
}
