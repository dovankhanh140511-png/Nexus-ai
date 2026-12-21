import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function exportMarkdownFile(filename: string, markdown: string): void {
  const safeName = filename.replace(/[^a-zA-Z0-9_\-\u00C0-\u024F\u1E00-\u1EFF ]+/g, '_').trim() || 'nexus-report';
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  triggerBlobDownload(blob, `${safeName}.md`);
}

export interface DocxSection {
  heading?: string;
  paragraphs?: string[];
  bullets?: string[];
}

export async function exportDocxFile(
  filename: string,
  title: string,
  subtitle: string,
  sections: DocxSection[]
): Promise<void> {
  const children: Paragraph[] = [
    new Paragraph({
      text: title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 140 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: subtitle,
          italics: true,
          color: '64748B',
          size: 20,
        }),
      ],
      spacing: { after: 280 },
    }),
  ];

  for (const sec of sections) {
    if (sec.heading) {
      children.push(
        new Paragraph({
          text: sec.heading,
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 240, after: 120 },
        })
      );
    }

    for (const p of sec.paragraphs ?? []) {
      if (p.trim()) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: p.trim(), size: 22 })],
            spacing: { after: 120 },
          })
        );
      }
    }

    for (const b of sec.bullets ?? []) {
      if (b.trim()) {
        children.push(
          new Paragraph({
            text: b.trim(),
            bullet: { level: 0 },
            spacing: { after: 80 },
          })
        );
      }
    }
  }

  const doc = new Document({
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  const safeName = filename.replace(/[^a-zA-Z0-9_\-\u00C0-\u024F\u1E00-\u1EFF ]+/g, '_').trim() || 'nexus-export';
  triggerBlobDownload(blob, `${safeName}.docx`);
}

export function exportPdfViaPrint(): void {
  window.print();
}

function triggerBlobDownload(blob: Blob, fullFilename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fullFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
