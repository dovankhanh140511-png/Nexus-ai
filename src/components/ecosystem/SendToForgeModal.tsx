import { AlertCircle, CheckCircle2, Layers, Link2, Send, ShieldAlert, X } from 'lucide-react';
import { useState } from 'react';
import { useEcosystem } from '../../context/EcosystemContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { ForgeOutputHint } from '../../types/ecosystem';

export function SendToForgeModal() {
  const {
    sendModalDraft,
    closeSendToForge,
    user,
    consents,
    sendPacketToForge,
    apps,
  } = useEcosystem();
  const { t, navigateToItem } = useWorkspace();

  const [outputHint, setOutputHint] = useState<ForgeOutputHint>('report');
  const [sending, setSending] = useState(false);

  if (!sendModalDraft) return null;

  const consent = consents.nexus_to_forge;
  const canSend = Boolean(user) && Boolean(consent?.enabled);
  const hints: Array<{ id: ForgeOutputHint; label: string }> = [
    { id: 'report', label: t.ecosystem.modal.hints.report },
    { id: 'slides', label: t.ecosystem.modal.hints.slides },
    { id: 'quiz', label: t.ecosystem.modal.hints.quiz },
    { id: 'study_guide', label: t.ecosystem.modal.hints.study_guide },
  ];

  const handleGoToConsents = () => {
    closeSendToForge();
    navigateToItem('ecosystem', null);
  };

  const handleSend = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      const sent = await sendPacketToForge(sendModalDraft, outputHint);
      if (sent) {
        closeSendToForge();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]" onClick={closeSendToForge} />
      <div className="relative z-10 w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Layers className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {t.ecosystem.modal.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
                nexus → forge · {sendModalDraft.packetType}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeSendToForge}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={t.common.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {!canSend && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-3.5 flex items-start gap-3">
              <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  {!user ? t.ecosystem.auth.signedOutTitle : t.ecosystem.modal.consentBlockedTitle}
                </p>
                <p className="text-xs text-amber-800/90 dark:text-amber-200/80">
                  {!user ? t.ecosystem.auth.signedOutDesc : t.ecosystem.modal.consentBlockedDesc}
                </p>
                <button
                  type="button"
                  onClick={handleGoToConsents}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 transition-colors"
                >
                  {t.ecosystem.modal.goToConsents}
                </button>
              </div>
            </div>
          )}

          {/* Output Format Hint */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">
              {t.ecosystem.modal.outputHintLabel}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {hints.map((h) => {
                const active = outputHint === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setOutputHint(h.id)}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors ${
                      active
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/12 text-amber-800 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    {h.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payload Preview */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5 space-y-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-2">
              {sendModalDraft.title}
            </p>
            {sendModalDraft.summary && (
              <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3">
                {sendModalDraft.summary}
              </p>
            )}
            <div className="pt-1 flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span>{sendModalDraft.contentMarkdown.length.toLocaleString()} chars</span>
              <span className="inline-flex items-center gap-1">
                <Link2 className="h-3 w-3" />
                {t.ecosystem.modal.previewCitations}: {consent?.allowCitations ? sendModalDraft.citations.length : 0}
              </span>
              {sendModalDraft.metadata.modelUsed && (
                <span>model: {sendModalDraft.metadata.modelUsed}</span>
              )}
            </div>
            {sendModalDraft.citations.length > 0 && consent?.allowCitations && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1 max-h-24 overflow-y-auto">
                {sendModalDraft.citations.slice(0, 6).map((c, idx) => (
                  <div key={idx} className="text-[11px] text-slate-600 dark:text-slate-400 truncate flex items-center gap-1.5">
                    <CheckCircle2 className="h-3 w-3 text-emerald-500 shrink-0" />
                    <span className="truncate">{c.title || c.url || c.locationRef}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {!apps.forge.appUrl && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>FORGE URL chưa được cấu hình, nhưng gói tin vẫn được lưu an toàn trong Firestore dùng chung để FORGE đọc khi mở.</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/50 dark:bg-slate-900/40">
          <button
            type="button"
            onClick={closeSendToForge}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {t.common.cancel}
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend || sending}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium transition-colors"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{sending ? t.common.loading : t.ecosystem.modal.sendNow}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
