import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export function MarkdownView({ content, className = '' }: { content: string; className?: string }) {
  return (
    <div
      className={`text-sm leading-relaxed text-slate-700 dark:text-slate-200 space-y-3 max-w-[75ch] [&_h1]:text-xl [&_h1]:font-semibold [&_h1]:text-slate-900 [&_h1]:dark:text-white [&_h1]:mt-4 [&_h1]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-slate-900 [&_h2]:dark:text-white [&_h2]:mt-4 [&_h2]:mb-1.5 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-slate-900 [&_h3]:dark:text-slate-100 [&_h3]:mt-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1 [&_a]:text-cyan-600 [&_a]:dark:text-cyan-400 [&_a]:underline [&_code]:font-mono [&_code]:text-xs [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:bg-slate-100 [&_code]:dark:bg-slate-800 [&_pre]:p-3 [&_pre]:rounded-lg [&_pre]:bg-slate-100 [&_pre]:dark:bg-slate-900 [&_pre]:overflow-x-auto [&_table]:w-full [&_table]:text-xs [&_th]:text-left [&_th]:p-2 [&_th]:border-b [&_th]:border-slate-200 [&_th]:dark:border-slate-700 [&_td]:p-2 [&_td]:border-b [&_td]:border-slate-100 [&_td]:dark:border-slate-800 ${className}`}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
}
