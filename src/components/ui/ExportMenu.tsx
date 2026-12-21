import { Check, Copy, Download, FileText, Printer } from 'lucide-react';
import { useState } from 'react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  copyToClipboard,
  exportDocxFile,
  exportMarkdownFile,
  exportPdfViaPrint,
  type DocxSection,
} from '../../services/exportService';

interface ExportMenuProps {
  filename: string;
  title: string;
  subtitle?: string;
  markdown: string;
  docxSections: DocxSection[];
}

export function ExportMenu({ filename, title, subtitle = 'NEXUS AI Workspace Export', markdown, docxSections }: ExportMenuProps) {
  const { t, notify } = useWorkspace();
  const [copied, setCopied] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(markdown);
    if (ok) {
      setCopied(true);
      notify({ title: t.common.copied, variant: 'success' });
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleMarkdown = () => {
    exportMarkdownFile(filename, markdown);
    notify({ title: t.common.exportMd, description: `${filename}.md`, variant: 'success' }, true);
  };

  const handleDocx = async () => {
    setExportingDocx(true);
    try {
      await exportDocxFile(filename, title, subtitle, docxSections);
      notify({ title: t.common.exportDocx, description: `${filename}.docx`, variant: 'success' }, true);
    } catch (err) {
      notify({
        title: 'DOCX Export Error',
        description: err instanceof Error ? err.message : 'Failed to build DOCX',
        variant: 'error',
      });
    } finally {
      setExportingDocx(false);
    }
  };

  const handlePdf = () => {
    exportPdfViaPrint();
  };

  return (
    <div className="no-print flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
        <span>{copied ? t.common.copied : t.common.copy}</span>
      </button>

      <button
        type="button"
        onClick={handleMarkdown}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        <span>.MD</span>
      </button>

      <button
        type="button"
        onClick={handleDocx}
        disabled={exportingDocx}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
      >
        <FileText className="h-3.5 w-3.5" />
        <span>{exportingDocx ? '...' : '.DOCX'}</span>
      </button>

      <button
        type="button"
        onClick={handlePdf}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
      >
        <Printer className="h-3.5 w-3.5" />
        <span>PDF</span>
      </button>
    </div>
  );
}
