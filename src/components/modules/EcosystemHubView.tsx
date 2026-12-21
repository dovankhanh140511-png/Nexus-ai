import {
  Activity,
  CheckCircle2,
  Clipboard,
  ExternalLink,
  History,
  Inbox,
  Layers,
  Link2,
  LogIn,
  LogOut,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  UserCircle2,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useEcosystem } from '../../context/EcosystemContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { FIREBASE_PUBLIC_CONFIG } from '../../lib/firebase';
import { CONSENT_FLOW_DEFINITIONS } from '../../services/ecosystemService';
import type { ConsentFlowId, EcosystemAppId, SharedPacket } from '../../types/ecosystem';

type HubTab = 'identity' | 'consents' | 'mailbox' | 'audit' | 'spec';

const APP_STYLES: Record<EcosystemAppId, { icon: typeof Sparkles; color: string; bg: string }> = {
  nexus: {
    icon: Sparkles,
    color: 'text-cyan-600 dark:text-cyan-400',
    bg: 'bg-cyan-50 dark:bg-cyan-500/12 border-cyan-200 dark:border-cyan-500/30',
  },
  forge: {
    icon: Layers,
    color: 'text-amber-600 dark:text-amber-400',
    bg: 'bg-amber-50 dark:bg-amber-500/12 border-amber-200 dark:border-amber-500/30',
  },
  athletix: {
    icon: Activity,
    color: 'text-emerald-600 dark:text-emerald-400',
    bg: 'bg-emerald-50 dark:bg-emerald-500/12 border-emerald-200 dark:border-emerald-500/30',
  },
};

export function EcosystemHubView() {
  const {
    authReady,
    user,
    authLoading,
    dataLoading,
    quotaExceeded,
    profile,
    consents,
    apps,
    packets,
    auditLogs,
    pendingInboxCount,
    signInWithGoogle,
    signOutUser,
    syncProfileNow,
    toggleConsent,
    updateAppUrl,
    checkAppStatus,
    acceptPacketToKnowledge,
    rejectPacket,
    revokePacket,
    refreshEcosystemData,
  } = useEcosystem();
  const { t, notify, projects } = useWorkspace();

  const [tab, setTab] = useState<HubTab>('identity');
  const [urlDrafts, setUrlDrafts] = useState<Record<EcosystemAppId, string>>({
    nexus: apps.nexus.appUrl,
    forge: apps.forge.appUrl,
    athletix: apps.athletix.appUrl,
  });
  const [urlErrors, setUrlErrors] = useState<Partial<Record<EcosystemAppId, string>>>({});
  const [mailboxView, setMailboxView] = useState<'inbox' | 'sent'>('inbox');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [savingFlow, setSavingFlow] = useState<ConsentFlowId | null>(null);

  const inboxPackets = useMemo(() => packets.filter((p) => p.targetApp === 'nexus'), [packets]);
  const sentPackets = useMemo(() => packets.filter((p) => p.sourceApp === 'nexus' && p.targetApp === 'forge'), [packets]);

  const handleSaveUrl = async (appId: EcosystemAppId) => {
    setUrlErrors((prev) => ({ ...prev, [appId]: undefined }));
    const res = await updateAppUrl(appId, urlDrafts[appId] ?? '');
    if (!res.ok) {
      setUrlErrors((prev) => ({ ...prev, [appId]: res.error }));
    }
  };

  const handleToggleConsent = async (
    flowId: ConsentFlowId,
    next: { enabled: boolean; allowStructuredData: boolean; allowCitations: boolean }
  ) => {
    setSavingFlow(flowId);
    try {
      await toggleConsent(flowId, next);
    } finally {
      setSavingFlow(null);
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify({ title: t.common.copied, description: label, variant: 'success' }, false);
    } catch {
      notify({ title: 'Copy failed', variant: 'error' }, false);
    }
  };

  const sharedConfigSnippet = JSON.stringify(
    {
      projectId: FIREBASE_PUBLIC_CONFIG.projectId,
      authDomain: FIREBASE_PUBLIC_CONFIG.authDomain,
      firestoreDatabaseId: FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId,
      authProvider: 'GoogleAuthProvider (signInWithPopup)',
      collections: {
        profile: '/users/{userId}/private/profile',
        consents: '/users/{userId}/consents/{flowId}',
        appRegistry: '/users/{userId}/app_registry/{appId}',
        sharedPackets: '/users/{userId}/shared_packets/{packetId}',
        auditLogs: '/users/{userId}/audit_logs/{logId}',
      },
      athletixIsolation: 'targetApp in shared_packets MUST ONLY be "nexus" or "forge"',
      note: 'Do NOT put Gemini API keys in client code or Firestore documents.',
    },
    null,
    2
  );

  const forgePrompt = `Integrate FORGE AI with the shared AI Ecosystem Firebase project:
- projectId: "${FIREBASE_PUBLIC_CONFIG.projectId}"
- firestoreDatabaseId: "${FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId}" (ALWAYS pass explicitly to getFirestore(app, firestoreDatabaseId))
- Auth: GoogleAuthProvider via signInWithPopup ONLY. Do NOT share Gemini API keys on the frontend.
- Read incoming packets from /users/{uid}/shared_packets where ownerId == uid and targetApp == "forge" and status == "pending" (limit 50).
- Support forgeOutputHint: "report" | "slides" | "quiz" | "study_guide" and preserve all original citations (title, url, locationRef) when generating outputs.
- When user accepts/rejects a packet, updateDoc status only ("pending" -> "accepted" | "rejected") and append an entry to /users/{uid}/audit_logs.
- To send learning materials back to NEXUS AI, check /users/{uid}/consents/forge_to_nexus.enabled == true before creating a packet with sourceApp: "forge", targetApp: "nexus".
- Never send packets with targetApp: "athletix". Keep FORGE UI independent and add a compact App Switcher.`;

  const athletixPrompt = `Integrate ATHLETIX with the shared AI Ecosystem Firebase project WITHOUT modifying or exposing the AI Coach engine:
- projectId: "${FIREBASE_PUBLIC_CONFIG.projectId}"
- firestoreDatabaseId: "${FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId}" (ALWAYS pass explicitly to getFirestore(app, firestoreDatabaseId))
- Auth: GoogleAuthProvider via signInWithPopup ONLY. Sync basic displayName/photoURL/preferences to /users/{uid}/private/profile.
- STRICT ISOLATION: Do NOT expose training state, workout plans, or AI Coach controls to NEXUS AI or FORGE AI. Do NOT listen to or accept commands from shared_packets.
- Only provide explicit user-initiated export buttons:
  1. "Send Performance Report to NEXUS AI" (requires /users/{uid}/consents/athletix_to_nexus.enabled == true; sourceApp: "athletix", targetApp: "nexus", packetType: "athletix_performance_report").
  2. "Export Training Report to FORGE AI" (requires /users/{uid}/consents/athletix_to_forge.enabled == true; sourceApp: "athletix", targetApp: "forge", packetType: "athletix_training_report").
- Append every export to /users/{uid}/audit_logs. Keep ATHLETIX UI and AI Coach completely independent.`;

  const tabs: Array<{ id: HubTab; label: string; icon: typeof Shield; count?: number }> = [
    { id: 'identity', label: t.ecosystem.tabs.identity, icon: UserCircle2 },
    { id: 'consents', label: t.ecosystem.tabs.consents, icon: Shield },
    { id: 'mailbox', label: t.ecosystem.tabs.mailbox, icon: Inbox, count: pendingInboxCount },
    { id: 'audit', label: t.ecosystem.tabs.audit, icon: History },
    { id: 'spec', label: t.ecosystem.tabs.spec, icon: Link2 },
  ];

  const renderPacketCard = (packet: SharedPacket, isInbox: boolean) => {
    const srcStyle = APP_STYLES[packet.sourceApp] || APP_STYLES.nexus;
    const SrcIcon = srcStyle.icon;
    const statusLabel = t.ecosystem.mailbox.statuses[packet.status];
    return (
      <div
        key={packet.id}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
              <span className={`inline-flex items-center gap-1 font-semibold ${srcStyle.color}`}>
                <SrcIcon className="h-3.5 w-3.5" />
                {packet.sourceApp.toUpperCase()}
              </span>
              <span>→</span>
              <span>{packet.targetApp.toUpperCase()}</span>
              <span>·</span>
              <span>{packet.packetType}</span>
              {packet.forgeOutputHint !== 'none' && (
                <>
                  <span>·</span>
                  <span className="text-amber-600 dark:text-amber-400">{packet.forgeOutputHint}</span>
                </>
              )}
            </div>
            <h4 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {packet.title}
            </h4>
          </div>
          <span
            className={`text-[11px] font-mono px-2 py-0.5 rounded-md border shrink-0 ${
              packet.status === 'pending'
                ? 'border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : packet.status === 'accepted'
                  ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
            }`}
          >
            {statusLabel}
          </span>
        </div>

        {packet.summary && (
          <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{packet.summary}</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Link2 className="h-3 w-3" />
              {packet.citations.length} {t.ecosystem.mailbox.citationsCount}
            </span>
            {packet.createdAt && (
              <span>{new Date(packet.createdAt).toLocaleString()}</span>
            )}
          </div>

          {packet.status === 'pending' && (
            <div className="flex items-center gap-2">
              {isInbox ? (
                <>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="h-8 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] px-2 text-slate-700 dark:text-slate-300"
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
                    onClick={() => acceptPacketToKnowledge(packet, selectedProjectId || null)}
                    className="inline-flex items-center gap-1 h-8 px-3 rounded-md bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{t.ecosystem.mailbox.acceptToKb}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => rejectPacket(packet)}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>{t.ecosystem.mailbox.reject}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => revokePacket(packet)}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-md border border-rose-200 dark:border-rose-500/30 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>{t.ecosystem.mailbox.revoke}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.ecosystem.title}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t.ecosystem.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {user && (
            <button
              type="button"
              onClick={refreshEcosystemData}
              disabled={dataLoading}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
              <span>{t.common.retry}</span>
            </button>
          )}
        </div>
      </div>

      {quotaExceeded && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-4 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            Firestore daily quota exceeded. Quota resets at midnight Pacific. Local IndexedDB features in NEXUS AI remain unaffected.
          </div>
        </div>
      )}

      {/* Horizontal Tab Bar */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                active
                  ? 'border-cyan-600 dark:border-cyan-400 text-cyan-700 dark:text-cyan-300'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-cyan-600 text-white">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Identity & Apps */}
      {tab === 'identity' && (
        <div className="space-y-6">
          {/* Shared Identity Card */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
            {!authReady ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.common.loading}</p>
            ) : !user ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.ecosystem.auth.signedOutTitle}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {t.ecosystem.auth.signedOutDesc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  disabled={authLoading}
                  className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-700 disabled:opacity-60 text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{authLoading ? t.common.loading : t.ecosystem.auth.signInGoogle}</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'User'}
                      className="h-11 w-11 rounded-full border border-slate-200 dark:border-slate-700 object-cover shrink-0"
                    />
                  ) : (
                    <div className="h-11 w-11 rounded-full bg-cyan-100 dark:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 flex items-center justify-center font-semibold shrink-0">
                      {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {profile?.displayName || user.displayName || 'User'}
                      </p>
                      <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                        Verified
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
                      {user.email}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {t.ecosystem.auth.syncedNote}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={syncProfileNow}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{t.ecosystem.auth.syncProfile}</span>
                  </button>
                  <button
                    type="button"
                    onClick={signOutUser}
                    disabled={authLoading}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{t.ecosystem.auth.signOut}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3-App Registry & Reachability */}
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.ecosystem.apps.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t.ecosystem.apps.subtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {(['nexus', 'forge', 'athletix'] as EcosystemAppId[]).map((appId) => {
                const cfg = apps[appId];
                const style = APP_STYLES[appId];
                const Icon = style.icon;
                const isSelf = appId === 'nexus';
                const statusText = t.ecosystem.apps.statuses[cfg.lastStatus];

                return (
                  <div
                    key={appId}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className={`h-9 w-9 rounded-lg border flex items-center justify-center ${style.bg}`}>
                          <Icon className={`h-4 w-4 ${style.color}`} />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                            {cfg.appName}
                          </h4>
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {statusText}
                            {typeof cfg.lastLatencyMs === 'number' && cfg.lastStatus === 'online'
                              ? ` · ${cfg.lastLatencyMs}ms`
                              : ''}
                          </p>
                        </div>
                      </div>
                      {!isSelf && cfg.appUrl && cfg.appUrl.startsWith('https://') && (
                        <a
                          href={cfg.appUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title={t.ecosystem.openApp}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {t.ecosystem.apps.descriptions[appId]}
                    </p>

                    <div className="mt-auto space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {isSelf ? (
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {cfg.appUrl}
                        </p>
                      ) : (
                        <>
                          <input
                            type="url"
                            value={urlDrafts[appId] ?? ''}
                            onChange={(e) =>
                              setUrlDrafts((prev) => ({ ...prev, [appId]: e.target.value }))
                            }
                            placeholder={t.ecosystem.apps.urlPlaceholder}
                            className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                          />
                          {urlErrors[appId] && (
                            <p className="text-[11px] text-rose-600 dark:text-rose-400">{urlErrors[appId]}</p>
                          )}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveUrl(appId)}
                              className="h-8 px-3 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90"
                            >
                              {t.ecosystem.apps.saveUrl}
                            </button>
                            <button
                              type="button"
                              onClick={() => checkAppStatus(appId)}
                              disabled={!cfg.appUrl || cfg.lastStatus === 'checking'}
                              className="inline-flex items-center gap-1 h-8 px-3 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                            >
                              <RefreshCw className={`h-3 w-3 ${cfg.lastStatus === 'checking' ? 'animate-spin' : ''}`} />
                              <span>{t.ecosystem.apps.checkStatus}</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Sharing Consents */}
      {tab === 'consents' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 p-4 flex items-start gap-3">
            <Shield className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <p className="text-xs text-emerald-900 dark:text-emerald-200">
              {t.ecosystem.consents.isolationNotice}
            </p>
          </div>

          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.ecosystem.consents.title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.ecosystem.consents.subtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {CONSENT_FLOW_DEFINITIONS.map((def) => {
              const c = consents[def.flowId];
              const copy = t.ecosystem.consents.flows[def.flowId];
              const busy = savingFlow === def.flowId;
              return (
                <div
                  key={def.flowId}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono">
                        {copy.title}
                      </h4>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{copy.desc}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!user || busy}
                      onClick={() =>
                        handleToggleConsent(def.flowId, {
                          enabled: !c.enabled,
                          allowStructuredData: c.allowStructuredData,
                          allowCitations: c.allowCitations,
                        })
                      }
                      className={`h-8 px-3 rounded-md text-xs font-medium shrink-0 transition-colors disabled:opacity-50 ${
                        c.enabled
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {c.enabled ? t.ecosystem.consents.enabled : t.ecosystem.consents.disabled}
                    </button>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-400">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={c.allowStructuredData}
                        disabled={!user || busy}
                        onChange={(e) =>
                          handleToggleConsent(def.flowId, {
                            enabled: c.enabled,
                            allowStructuredData: e.target.checked,
                            allowCitations: c.allowCitations,
                          })
                        }
                        className="rounded border-slate-300 dark:border-slate-600 accent-cyan-600"
                      />
                      <span>{t.ecosystem.consents.structuredData}</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={c.allowCitations}
                        disabled={!user || busy}
                        onChange={(e) =>
                          handleToggleConsent(def.flowId, {
                            enabled: c.enabled,
                            allowStructuredData: c.allowStructuredData,
                            allowCitations: e.target.checked,
                          })
                        }
                        className="rounded border-slate-300 dark:border-slate-600 accent-cyan-600"
                      />
                      <span>{t.ecosystem.consents.citations}</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Mailbox (Inbox & Sent) */}
      {tab === 'mailbox' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMailboxView('inbox')}
              className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium border ${
                mailboxView === 'inbox'
                  ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              <Inbox className="h-3.5 w-3.5" />
              <span>{t.ecosystem.mailbox.inbox}</span>
              <span className="font-mono tabular-nums">({inboxPackets.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMailboxView('sent')}
              className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium border ${
                mailboxView === 'sent'
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/12 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              <Send className="h-3.5 w-3.5" />
              <span>{t.ecosystem.mailbox.sent}</span>
              <span className="font-mono tabular-nums">({sentPackets.length})</span>
            </button>
          </div>

          {!user ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {t.ecosystem.auth.signedOutTitle}
            </div>
          ) : mailboxView === 'inbox' ? (
            inboxPackets.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {t.ecosystem.mailbox.emptyInbox}
              </div>
            ) : (
              <div className="space-y-3">{inboxPackets.map((p) => renderPacketCard(p, true))}</div>
            )
          ) : sentPackets.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {t.ecosystem.mailbox.emptySent}
            </div>
          ) : (
            <div className="space-y-3">{sentPackets.map((p) => renderPacketCard(p, false))}</div>
          )}
        </div>
      )}

      {/* TAB 4: Audit Log */}
      {tab === 'audit' && (
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.ecosystem.audit.title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.ecosystem.audit.subtitle}</p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
            {auditLogs.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {t.ecosystem.audit.empty}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 font-medium">
                      <th className="py-2.5 px-4">Thời gian</th>
                      <th className="py-2.5 px-4">Hành động</th>
                      <th className="py-2.5 px-4">Luồng</th>
                      <th className="py-2.5 px-4">Tiêu đề / Chi tiết</th>
                      <th className="py-2.5 px-4 text-right">Trích dẫn</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 px-4 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {log.createdAt ? new Date(log.createdAt).toLocaleString() : '-'}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {log.action}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {log.sourceApp} → {log.targetApp}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                          <div className="font-medium truncate max-w-sm">{log.title}</div>
                          {log.detail && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-sm">
                              {log.detail}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600 dark:text-slate-400">
                          {log.citationCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Integration Spec Pack */}
      {tab === 'spec' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{t.ecosystem.spec.securityReminder}</span>
          </div>

          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.ecosystem.spec.title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.ecosystem.spec.subtitle}</p>
          </div>

          {/* Shared Firebase Public Config */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Shared Firebase Identifiers & Paths (No API Keys)
              </span>
              <button
                type="button"
                onClick={() => copyText(sharedConfigSnippet, 'Firebase Config')}
                className="inline-flex items-center gap-1.5 text-xs text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                <Clipboard className="h-3.5 w-3.5" />
                <span>{t.ecosystem.spec.copyConfig}</span>
              </button>
            </div>
            <pre className="p-4 text-[11px] font-mono text-slate-700 dark:text-slate-300 overflow-x-auto leading-relaxed">
              {sharedConfigSnippet}
            </pre>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* FORGE AI Prompt */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  FORGE AI Integration Prompt
                </span>
                <button
                  type="button"
                  onClick={() => copyText(forgePrompt, 'FORGE AI Prompt')}
                  className="inline-flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 hover:underline"
                >
                  <Clipboard className="h-3.5 w-3.5" />
                  <span>{t.ecosystem.spec.copyForgePrompt}</span>
                </button>
              </div>
              <pre className="p-4 text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed flex-1">
                {forgePrompt}
              </pre>
            </div>

            {/* ATHLETIX Prompt */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  ATHLETIX Integration Prompt (Isolated)
                </span>
                <button
                  type="button"
                  onClick={() => copyText(athletixPrompt, 'ATHLETIX Prompt')}
                  className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  <Clipboard className="h-3.5 w-3.5" />
                  <span>{t.ecosystem.spec.copyAthletixPrompt}</span>
                </button>
              </div>
              <pre className="p-4 text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed flex-1">
                {athletixPrompt}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
