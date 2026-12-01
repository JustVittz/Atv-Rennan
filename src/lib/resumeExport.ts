import { isResumeContactLine, isResumeSectionHeading, parseResumeDocument } from './resumeDocument';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const WORD_NAMESPACE = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function escapeXml(text: string) {
  return text
    .replace(/[^\u0009\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function documentXml(text: string) {
  const lines = text.split(/\r\n?|[\n\u2028\u2029]/u);
  const firstTextLine = lines.findIndex((line) => line.trim());
  const paragraphs = lines.map((line, index) => {
    const isHeading = isResumeSectionHeading(line);
    const isTitle = index === firstTextLine && !isHeading && !isResumeContactLine(line);
    const isLabel = isTitle || isHeading;
    const halfPoints = isTitle ? 36 : isHeading ? 24 : 22;
    const body = escapeXml(line).split('\t')
      .map((part) => `<w:t xml:space="preserve">${part}</w:t>`)
      .join('<w:tab/>');

    return `<w:p><w:pPr>${isLabel ? '<w:keepNext/>' : ''}
      <w:spacing w:after="${isTitle ? 120 : 40}" w:line="245" w:lineRule="auto"/>
      ${isHeading ? '<w:outlineLvl w:val="0"/>' : ''}</w:pPr>
      <w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>
      ${isLabel ? '<w:b/>' : ''}<w:sz w:val="${halfPoints}"/></w:rPr>${body}</w:r></w:p>`;
  });

  return `${XML_DECLARATION}
    <w:document xmlns:w="${WORD_NAMESPACE}"><w:body>${paragraphs.join('')}
      <w:sectPr><w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"
        w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>
    </w:body></w:document>`;
}

async function createDocx(text: string) {
  const { strToU8, zipSync } = await import('fflate');
  const contentTypes = `${XML_DECLARATION}
    <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Override PartName="/word/document.xml" ContentType="${DOCX_MIME}.main+xml"/>
    </Types>`;
  const relationships = `${XML_DECLARATION}
    <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rId1" Target="word/document.xml"
        Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"/>
    </Relationships>`;
  const archive = zipSync({
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(relationships),
    'word/document.xml': strToU8(documentXml(text)),
  });
  return new Blob([archive], { type: DOCX_MIME });
}

const PRINT_STYLES = `
  @page { size: A4; margin: 16mm 17mm; }
  body { margin: 0; background: #fff; color: #1b1d22; font: 10.5pt/1.4 Arial, sans-serif; }
  h1, h2, p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  h1 { font-size: 21pt; line-height: 1.15; margin-bottom: 5pt; break-after: avoid; }
  h2 { font-size: 11pt; line-height: 1.3; border-bottom: .6pt solid #c5c8d0;
    margin: 10pt 0 3pt; padding-bottom: 2pt; break-after: avoid; }
  p { widows: 2; orphans: 2; }
  .contact { color: #373b45; }
  .bullet { padding-left: .9em; text-indent: -.9em; }
  .space { min-height: .65em; }
`;

function appendText(parent: HTMLElement, tag: 'h1' | 'h2' | 'p', text: string, className = '') {
  const element = parent.ownerDocument.createElement(tag);
  element.textContent = text;
  element.className = className;
  parent.append(element);
}

function printResume(text: string) {
  const resume = parseResumeDocument(text);
  const frame = document.createElement('iframe');
  frame.title = 'Currículo para impressão';
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  Object.assign(frame.style, { position: 'fixed', left: '-10000px', width: '1px', height: '1px', border: '0' });
  document.body.append(frame);

  let cleanupTimer: number | undefined;
  const cleanup = () => {
    window.clearTimeout(cleanupTimer);
    frame.remove();
  };

  try {
    const printDocument = frame.contentDocument;
    const printWindow = frame.contentWindow;
    if (!printDocument || !printWindow) throw new Error('Não consegui preparar o currículo para impressão.');

    printDocument.documentElement.lang = 'pt-BR';
    printDocument.title = 'curriculo-ats';
    const style = printDocument.createElement('style');
    style.textContent = PRINT_STYLES;
    printDocument.head.append(style);

    if (resume.name) appendText(printDocument.body, 'h1', resume.name);
    for (const line of resume.contactLines) {
      appendText(printDocument.body, 'p', line, line.trim() ? 'contact' : 'space');
    }
    for (const section of resume.sections) {
      appendText(printDocument.body, 'h2', section.heading);
      for (const line of section.lines) appendText(printDocument.body, 'p', line.text, line.kind);
    }

    printWindow.addEventListener('afterprint', cleanup, { once: true });
    cleanupTimer = window.setTimeout(cleanup, 300_000);
    printWindow.focus();
    printWindow.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}

export async function downloadResume(text: string, format: 'docx' | 'txt' | 'pdf'): Promise<void> {
  if (format === 'pdf') {
    printResume(text);
    return;
  }

  const file = format === 'docx'
    ? await createDocx(text)
    : new Blob([text], { type: 'text/plain;charset=utf-8' });

  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = `curriculo-ats.${format}`;
  document.body.append(link);

  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
