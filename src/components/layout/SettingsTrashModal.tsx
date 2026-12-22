import {
  Activity,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { FALLBACK_MODEL_LABELS, useWorkspace } from '../../context/WorkspaceContext';
import { getStoredByokKey, setStoredByokKey, testByokKey } from '../../services/byok';
import { exportWorkspaceBackup, importWorkspaceBackup, type WorkspaceBackup } from '../../services/storage';
import type { GeminiModelId, ModelAvailabilityStatus, ModelRegistryEntry } from '../../types/nexus';

interface SettingsTrashModalProps {
  open: boolean;
  activeTab: 'settings' | 'ai' | 'trash';
  onChangeTab: (tab: 'settings' | 'ai' | 'trash') => void;
  onClose: () => void;
}

function getStatusColorClass(status: ModelAvailabilityStatus): string {
  switch (status) {
    case 'available':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'overloaded':
    case 'rate_limited':
      return 'text-amber-600 dark:text-amber-400';
    case 'unavailable':
    case 'auth_error':
    case 'error':
      return 'text-rose-600 dark:text-rose-400';
    default:
      return 'text-slate-500 dark:text-slate-400';
  }
}

export function SettingsTrashModal({ open, activeTab, onChangeTab, onClose }: SettingsTrashModalProps) {
  const {
    t,
    language,
    setLanguage,
    theme,
    setTheme,
    routingConfig,
    updateRoutingConfig,
    modelRegistry,
    probingAll,
    probingIds,
    lastActiveModelId,
    probeModel,
    probeAllModels,
    modelEvents,
    modelErrorStats,
    formatModelLabel,
    trashItems,
    restoreFromTrash,
    purgeFromTrash,
    reloadAllData,
    notify,
  } = useWorkspace();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [savedByokKey, setSavedByokKey] = useState<string>(() => getStoredByokKey());
  const [byokInput, setByokInput] = useState<string>(() => getStoredByokKey());
  const [showByokKey, setShowByokKey] = useState(false);
  const [testingByok, setTestingByok] = useState(false);
  const [byokTestResult, setByokTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const handleSaveByok = () => {
    const trimmed = byokInput.trim();
    setStoredByokKey(trimmed);
    setSavedByokKey(trimmed);
    setByokInput(trimmed);
    setByokTestResult(null);
    if (trimmed) {
      notify(
        language === 'vi'
          ? 'Đã lưu Gemini API Key cá nhân (BYOK) trên trình duyệt.'
          : 'Saved personal Gemini API Key (BYOK) in browser.',
        'success'
      );
    } else {
      notify(
        language === 'vi'
          ? 'Đã xóa key cá nhân. Hệ thống sẽ dùng key mặc định của máy chủ.'
          : 'Cleared personal key. Using server default key.',
        'info'
      );
    }
  };

  const handleClearByok = () => {
    setStoredByokKey('');
    setSavedByokKey('');
    setByokInput('');
    setByokTestResult(null);
    notify(
      language === 'vi' ? 'Đã xóa Gemini API Key cá nhân.' : 'Cleared personal Gemini API Key.',
      'info'
    );
  };

  const handleTestByok = async () => {
    const candidate = byokInput.trim();
    if (!candidate) {
      setByokTestResult({
        ok: false,
        message:
          language === 'vi'
            ? 'Vui lòng nhập API Key trước khi kiểm tra.'
            : 'Please enter an API Key before testing.',
      });
      return;
    }
    setTestingByok(true);
    setByokTestResult(null);
    try {
      const res = await testByokKey(candidate, language);
      if (res.ok) {
        setByokTestResult({
          ok: true,
          message:
            language === 'vi'
              ? `Key hoạt động tốt (${res.model ?? 'Gemini'}, ${res.latencyMs ?? 0} ms).`
              : `Key is valid (${res.model ?? 'Gemini'}, ${res.latencyMs ?? 0} ms).`,
        });
      } else {
        setByokTestResult({
          ok: false,
          message: res.error || (language === 'vi' ? 'Key không hợp lệ.' : 'Invalid API Key.'),
        });
      }
    } catch (err) {
      setByokTestResult({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : language === 'vi'
              ? 'Không thể kiểm tra API Key.'
              : 'Unable to test API Key.',
      });
    } finally {
      setTestingByok(false);
    }
  };

  const orderedEntries = useMemo(() => {
    const map = new Map<GeminiModelId, ModelRegistryEntry>();
    for (const entry of modelRegistry) map.set(entry.id, entry);
    return routingConfig.modelOrder.map((id) => {
      const found = map.get(id);
      if (found) return found;
      return {
        id,
        displayName: FALLBACK_MODEL_LABELS[id] ?? id,
        shortName: FALLBACK_MODEL_LABELS[id] ?? id,
        tier: id === 'gemini-4-hydrogen' ? 'deep' : id.includes('lite') ? 'fast' : 'balanced',
        descriptionVi: '',
        descriptionEn: '',
        supportsThinkingLevels: [],
        supportsWebSearch: true,
        supportsStructuredOutput: true,
        defaultEnabled: id !== 'gemini-2.5-flash-lite',
        availabilityStatus: 'untested' as ModelAvailabilityStatus,
        lastLatencyMs: null,
        lastCheckedAt: null,
        lastErrorMessage: null,
      } satisfies ModelRegistryEntry;
    });
  }, [modelRegistry, routingConfig.modelOrder]);

  if (!open) return null;

  const fallbackChain = routingConfig.modelOrder.filter(
    (id) => id !== routingConfig.primaryModelId && routingConfig.enabledModels[id]
  );

  const moveModel = (id: GeminiModelId, direction: -1 | 1) => {
    updateRoutingConfig((prev) => {
      const nextOrder = [...prev.modelOrder];
      const idx = nextOrder.indexOf(id);
      const target = idx + direction;
      if (idx < 0 || target < 0 || target >= nextOrder.length) return prev;
      [nextOrder[idx], nextOrder[target]] = [nextOrder[target], nextOrder[idx]];
      return { ...prev, modelOrder: nextOrder };
    });
  };

  const toggleModelEnabled = (id: GeminiModelId) => {
    updateRoutingConfig((prev) => {
      const nextEnabled = !prev.enabledModels[id];
      const enabledCount = Object.values(prev.enabledModels).filter(Boolean).length;
      if (!nextEnabled && enabledCount <= 1) {
        return prev;
      }
      return {
        ...prev,
        enabledModels: {
          ...prev.enabledModels,
          [id]: nextEnabled,
        },
      };
    });
  };

  const setPrimaryModel = (id: GeminiModelId) => {
    updateRoutingConfig((prev) => ({
      ...prev,
      primaryModelId: id,
      enabledModels: {
        ...prev.enabledModels,
        [id]: true,
      },
    }));
  };

  const handleExportBackup = async () => {
    const backup = await exportWorkspaceBackup();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexus-ai-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify({ title: t.settings.backupSuccess, variant: 'success' }, true);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as WorkspaceBackup;
      await importWorkspaceBackup(parsed);
      await reloadAllData();
      notify({ title: t.settings.restoreSuccess, variant: 'success' }, true);
    } catch {
      notify({ title: t.settings.restoreError, variant: 'error' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const routerT = t.settings.aiRouter;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={`relative z-10 w-full rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[88vh] ${
          activeTab === 'ai' ? 'max-w-4xl' : 'max-w-xl'
        }`}
      >
        {/* Tab Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => onChangeTab('settings')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                activeTab === 'settings'
                  ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t.header.settingsAndBackup}
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('ai')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-1.5 ${
                activeTab === 'ai'
                  ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span>{t.settings.aiTab}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('trash')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                activeTab === 'trash'
                  ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t.header.trashBin} ({trashItems.length})
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* General Settings Tab */}
        {activeTab === 'settings' && (
          <div className="p-5 space-y-5 overflow-y-auto">
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {t.settings.storageNotice}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  {t.settings.languageLabel}
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setLanguage('vi')}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium border ${
                      language === 'vi'
                        ? 'border-cyan-500 bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Tiếng Việt
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage('en')}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium border ${
                      language === 'en'
                        ? 'border-cyan-500 bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  {t.settings.themeLabel}
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium border ${
                      theme === 'dark'
                        ? 'border-cyan-500 bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Dark Slate
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium border ${
                      theme === 'light'
                        ? 'border-cyan-500 bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Light Mode
                  </button>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t.settings.modelLabel}
                </label>
                <button
                  type="button"
                  onClick={() => onChangeTab('ai')}
                  className="text-xs text-cyan-600 dark:text-cyan-400 hover:underline"
                >
                  {t.settings.aiTab} →
                </button>
              </div>
              <select
                value={routingConfig.primaryModelId}
                onChange={(e) => setPrimaryModel(e.target.value as GeminiModelId)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {orderedEntries.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.displayName} ({entry.id})
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.settings.exportBackup}</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t.settings.importBackup}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportBackup}
                className="hidden"
              />
            </div>
          </div>
        )}

        {/* AI Router Settings Tab */}
        {activeTab === 'ai' && (
          <div className="p-5 space-y-5 overflow-y-auto">
            {/* BYOK - Personal Gemini API Key */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                    {language === 'vi' ? 'BYOK — Gemini API Key cá nhân' : 'BYOK — Personal Gemini API Key'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {language === 'vi'
                      ? 'Key chỉ lưu trong localStorage của trình duyệt và gửi qua header cho các yêu cầu AI; nếu để trống, hệ thống sẽ dùng key mặc định trên máy chủ.'
                      : 'Stored only in this browser’s localStorage and sent via header for AI requests; falls back to the server key when empty.'}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 ${
                    savedByokKey
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                      : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300/60 dark:border-slate-700'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {savedByokKey
                    ? language === 'vi'
                      ? 'Đang dùng Key cá nhân (BYOK)'
                      : 'Using personal key (BYOK)'
                    : language === 'vi'
                      ? 'Đang dùng Key mặc định hệ thống'
                      : 'Using server default key'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <input
                    type={showByokKey ? 'text' : 'password'}
                    value={byokInput}
                    onChange={(e) => {
                      setByokInput(e.target.value);
                      if (byokTestResult) setByokTestResult(null);
                    }}
                    placeholder={
                      language === 'vi'
                        ? 'AIzaSy... (Nhập Gemini API Key của bạn)'
                        : 'AIzaSy... (Enter your Gemini API Key)'
                    }
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full h-9 pl-3 pr-9 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowByokKey((v) => !v)}
                    title={showByokKey ? (language === 'vi' ? 'Ẩn Key' : 'Hide Key') : language === 'vi' ? 'Hiện Key' : 'Show Key'}
                    aria-label={showByokKey ? 'Hide API Key' : 'Show API Key'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showByokKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSaveByok}
                    className="h-9 px-3.5 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-700 text-white whitespace-nowrap"
                  >
                    {language === 'vi' ? 'Lưu Key' : 'Save Key'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTestByok()}
                    disabled={testingByok || !byokInput.trim()}
                    className="h-9 px-3 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                  >
                    {testingByok && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Test Key
                  </button>
                  {(savedByokKey || byokInput) && (
                    <button
                      type="button"
                      onClick={handleClearByok}
                      className="h-9 px-2.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-500/10 whitespace-nowrap"
                    >
                      {language === 'vi' ? 'Xóa' : 'Clear'}
                    </button>
                  )}
                </div>
              </div>

              {byokTestResult && (
                <div
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs ${
                    byokTestResult.ok
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20'
                  }`}
                >
                  {byokTestResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{byokTestResult.message}</span>
                </div>
              )}
            </div>

            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {routerT.activeModel}
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {formatModelLabel(lastActiveModelId || routingConfig.primaryModelId)}
                </p>
                <p className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {lastActiveModelId || routingConfig.primaryModelId}
                </p>
              </div>
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {routerT.primaryModel}
                </p>
                <p className="mt-1 text-sm font-semibold text-cyan-700 dark:text-cyan-300 truncate">
                  {formatModelLabel(routingConfig.primaryModelId)}
                </p>
                <p className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {routingConfig.mode.toUpperCase()}
                </p>
              </div>
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {routerT.fallbackList}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-800 dark:text-slate-200 leading-relaxed line-clamp-2">
                  {fallbackChain.length > 0
                    ? fallbackChain.map((id) => formatModelLabel(id)).join(' → ')
                    : '—'}
                </p>
              </div>
            </div>

            {/* Routing Mode + Probe Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {routerT.modeLabel}
                </p>
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => updateRoutingConfig((prev) => ({ ...prev, mode: 'auto' }))}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      routingConfig.mode === 'auto'
                        ? 'bg-white dark:bg-slate-800 text-cyan-700 dark:text-cyan-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {routerT.modeAuto}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateRoutingConfig((prev) => ({ ...prev, mode: 'manual' }))}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      routingConfig.mode === 'manual'
                        ? 'bg-white dark:bg-slate-800 text-cyan-700 dark:text-cyan-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {routerT.modeManual}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {routingConfig.mode === 'auto' ? routerT.modeAutoHint : routerT.modeManualHint}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={probingIds.includes(routingConfig.primaryModelId) || probingAll}
                  onClick={() => void probeModel(routingConfig.primaryModelId)}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  {probingIds.includes(routingConfig.primaryModelId) ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>{routerT.testConnection}</span>
                </button>
                <button
                  type="button"
                  disabled={probingAll}
                  onClick={() => void probeAllModels()}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${probingAll ? 'animate-spin' : ''}`} />
                  <span>{probingAll ? routerT.refreshing : routerT.refreshAvailability}</span>
                </button>
              </div>
            </div>

            {/* Models Table / List */}
            <div>
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2.5">
                {routerT.modelsTableTitle}
              </h3>
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
                {orderedEntries.map((entry, idx) => {
                  const isPrimary = routingConfig.primaryModelId === entry.id;
                  const isEnabled = Boolean(routingConfig.enabledModels[entry.id]);
                  const isProbing = probingAll || probingIds.includes(entry.id);
                  const statusLabel = routerT.statuses[entry.availabilityStatus] ?? entry.availabilityStatus;

                  return (
                    <div
                      key={entry.id}
                      className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isEnabled
                          ? 'bg-white dark:bg-slate-900'
                          : 'bg-slate-50/70 dark:bg-slate-950/50 opacity-75'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="font-mono tabular-nums text-xs text-slate-400 pt-0.5 w-4 shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {entry.displayName}
                            </span>
                            {isPrimary && (
                              <span className="text-[11px] font-medium text-cyan-700 dark:text-cyan-300">
                                [{routerT.primaryBadge}]
                              </span>
                            )}
                            <span className={`text-[11px] font-medium ${getStatusColorClass(entry.availabilityStatus)}`}>
                              · {statusLabel}
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {entry.id}
                            {' · '}
                            {entry.lastLatencyMs != null ? `${entry.lastLatencyMs} ms` : routerT.noLatency}
                            {entry.tier ? ` · tier:${entry.tier}` : ''}
                          </p>
                          {entry.lastErrorMessage && (
                            <p className="mt-0.5 text-[11px] text-rose-600 dark:text-rose-400 truncate max-w-lg">
                              {entry.lastErrorMessage}
                            </p>
                          )}
                          {entry.id === 'gemini-2.5-flash-lite' && !entry.lastErrorMessage && (
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {routerT.error404Note}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 pl-7 sm:pl-0">
                        <button
                          type="button"
                          onClick={() => moveModel(entry.id, -1)}
                          disabled={idx === 0}
                          title={routerT.moveUp}
                          className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveModel(entry.id, 1)}
                          disabled={idx === orderedEntries.length - 1}
                          title={routerT.moveDown}
                          className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>

                        {!isPrimary && (
                          <button
                            type="button"
                            onClick={() => setPrimaryModel(entry.id)}
                            title={routerT.setPrimary}
                            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Star className="h-3.5 w-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isProbing}
                          onClick={() => void probeModel(entry.id)}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                        >
                          {isProbing ? routerT.testing : 'Test'}
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleModelEnabled(entry.id)}
                          className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors ${
                            isEnabled
                              ? 'border-cyan-500/60 bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
                              : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {isEnabled ? routerT.enabled : routerT.disabled}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Real Error Statistics from IndexedDB */}
            <div>
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2.5">
                {routerT.errorStatsTitle}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                {[
                  { label: routerT.statFallbacks, value: modelErrorStats.totalFallbacks },
                  { label: routerT.stat503, value: modelErrorStats.count503 },
                  { label: routerT.stat429, value: modelErrorStats.count429 },
                  { label: routerT.stat404, value: modelErrorStats.count404 },
                  { label: routerT.stat5xx, value: modelErrorStats.count5xx },
                  { label: routerT.statAuth, value: modelErrorStats.countAuth },
                  { label: routerT.stat400, value: modelErrorStats.count400 },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60"
                  >
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{stat.label}</p>
                    <p className="mt-0.5 text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Routing & Fallback Event History */}
            <div>
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2.5">
                {routerT.eventsTitle}
              </h3>
              {modelEvents.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  {routerT.noEvents}
                </p>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 max-h-60 overflow-y-auto">
                  {modelEvents.slice(0, 40).map((ev) => (
                    <div key={ev.id} className="p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {ev.module} · {ev.action}{' '}
                          <span
                            className={
                              ev.status === 'error'
                                ? 'text-rose-600 dark:text-rose-400'
                                : ev.fallbackTriggered
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }
                          >
                            ({formatModelLabel(ev.finalModel)}
                            {ev.fallbackTriggered
                              ? ` · ${routerT.fallbackFromLabel} ${formatModelLabel(ev.requestedModel)}`
                              : ''}
                            )
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                          {ev.totalLatencyMs} ms · {ev.attempts.length} {routerT.attemptCount} ·{' '}
                          {new Date(ev.createdAt).toLocaleString()}
                        </span>
                      </div>
                      {ev.noticeMessage && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">{ev.noticeMessage}</p>
                      )}
                      {ev.errorSummary && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400">{ev.errorSummary}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Trash Bin Tab */}
        {activeTab === 'trash' && (
          <div className="p-5 max-h-[60vh] overflow-y-auto space-y-2.5">
            {trashItems.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                {t.common.emptyTrash}
              </p>
            ) : (
              trashItems.map((item) => (
                <div
                  key={`${item.store}-${item.id}`}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{item.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {item.store} · {new Date(item.deletedAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => restoreFromTrash(item.store, item.raw as { id: string; deletedAt: string | null })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-500/15 hover:bg-cyan-100 dark:hover:bg-cyan-500/25"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{t.common.restore}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => purgeFromTrash(item.store, item.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t.common.deleteForever}</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
