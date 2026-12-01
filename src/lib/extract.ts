export type ExtractResult =
  | { ok: true; text: string; pages: number | null }
  | { ok: false; reason: string };

export const MAX_RESUME_FILE_SIZE_MB = 8;
export const MAX_RESUME_PDF_PAGES = 15;

const MAX_BYTES = MAX_RESUME_FILE_SIZE_MB * 1024 * 1024;

function cleanText(raw: string) {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function readPdf(file: File, requireCompletePdf: boolean, signal?: AbortSignal): Promise<ExtractResult> {
  const pdfjs = await import('pdfjs-dist');
  signal?.throwIfAborted();
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  signal?.throwIfAborted();
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const data = new Uint8Array(await file.arrayBuffer());
  signal?.throwIfAborted();
  const loadingTask = pdfjs.getDocument({ data });
  let onAbort: (() => void) | undefined;
  const cancelled = signal && new Promise<never>((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
  });

  const whileActive = async <T>(operation: Promise<T>) => {
    const result = await (cancelled ? Promise.race([operation, cancelled]) : operation);
    signal?.throwIfAborted();
    return result;
  };

  try {
    const doc = await whileActive(loadingTask.promise);
    if (requireCompletePdf && doc.numPages > MAX_RESUME_PDF_PAGES) {
      return {
        ok: false,
        reason: `O PDF tem ${doc.numPages} páginas. Para gerar o currículo, use um PDF com até ${MAX_RESUME_PDF_PAGES} páginas, um DOCX ou um TXT.`,
      };
    }
    const pages = Math.min(doc.numPages, MAX_RESUME_PDF_PAGES);
    const chunks: string[] = [];

    for (let p = 1; p <= pages; p += 1) {
      signal?.throwIfAborted();
      const page = await whileActive(doc.getPage(p));
      const content = await whileActive(page.getTextContent());
      let line = '';
      let lastY: number | null = null;
      const lines: string[] = [];

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const y = item.transform[5] as number;
        if (lastY !== null && Math.abs(y - lastY) > 2.5) {
          if (line.trim()) lines.push(line.trim());
          line = '';
        }
        line += item.str;
        if (item.hasEOL) {
          if (line.trim()) lines.push(line.trim());
          line = '';
        }
        lastY = y;
      }
      if (line.trim()) lines.push(line.trim());
      chunks.push(lines.join('\n'));
    }

    const text = cleanText(chunks.join('\n\n'));
    if (text.replace(/\s/g, '').length < 60) {
      return {
        ok: false,
        reason:
          'Não consegui ler texto neste PDF. Ele parece ser uma imagem digitalizada — envie um PDF com texto selecionável ou um DOCX.',
      };
    }
    return { ok: true, text, pages: doc.numPages };
  } finally {
    if (onAbort) signal?.removeEventListener('abort', onAbort);
    await loadingTask.destroy();
    signal?.throwIfAborted();
  }
}

async function readDocx(file: File, signal?: AbortSignal): Promise<ExtractResult> {
  const { unzipSync, strFromU8 } = await import('fflate');
  signal?.throwIfAborted();
  const buffer = new Uint8Array(await file.arrayBuffer());
  signal?.throwIfAborted();
  const files = unzipSync(buffer, {
    filter: (entry) => entry.name === 'word/document.xml',
  });
  const docXml = files['word/document.xml'];
  if (!docXml) {
    return { ok: false, reason: 'Este arquivo .docx está corrompido ou protegido por senha.' };
  }
  const xml = new DOMParser().parseFromString(strFromU8(docXml), 'application/xml');
  const paragraphs = Array.from(xml.getElementsByTagName('w:p'));
  const text = paragraphs
    .map((paragraph) => {
      const runs = Array.from(paragraph.getElementsByTagName('w:t'));
      return runs.map((run) => run.textContent ?? '').join('');
    })
    .filter((line) => line.trim().length > 0)
    .join('\n');

  const cleaned = cleanText(text);
  if (cleaned.replace(/\s/g, '').length < 60) {
    return {
      ok: false,
      reason:
        'O documento está praticamente vazio. Confira se o currículo realmente tem conteúdo e envie novamente.',
    };
  }
  return { ok: true, text: cleaned, pages: null };
}

async function readPlain(file: File, signal?: AbortSignal): Promise<ExtractResult> {
  const raw = await file.text();
  signal?.throwIfAborted();
  const text = cleanText(raw);
  if (text.replace(/\s/g, '').length < 60) {
    return { ok: false, reason: 'O arquivo tem pouco texto para eu avaliar.' };
  }
  return { ok: true, text, pages: null };
}

export async function extractText(
  file: File,
  { requireCompletePdf = false, signal }: { requireCompletePdf?: boolean; signal?: AbortSignal } = {},
): Promise<ExtractResult> {
  signal?.throwIfAborted();
  if (file.size > MAX_BYTES) {
    return { ok: false, reason: 'O arquivo passa de 8 MB. Envie uma versão mais leve.' };
  }
  const ext = file.name.toLowerCase().split('.').pop() ?? '';

  try {
    if (ext === 'pdf') return await readPdf(file, requireCompletePdf, signal);
    if (ext === 'docx') return await readDocx(file, signal);
    if (ext === 'doc') {
      return {
        ok: false,
        reason: 'O formato .doc (Word antigo) não abre aqui. Salve como .docx ou PDF e envie de novo.',
      };
    }
    if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'heic', 'tif', 'tiff'].includes(ext)) {
      return {
        ok: false,
        reason:
          'Eu leio texto, não imagens. Envie o currículo em PDF (com texto), DOCX ou TXT.',
      };
    }
    if (['txt', 'md', 'markdown', 'rtf', 'csv'].includes(ext)) return await readPlain(file, signal);

    if (file.type.startsWith('text/')) return await readPlain(file, signal);

    return {
      ok: false,
      reason: `Não trabalho com arquivos .${ext || '???'}. Os formatos aceitos são PDF, DOCX e TXT.`,
    };
  } catch (error) {
    signal?.throwIfAborted();
    const message = error instanceof Error ? error.message : String(error);
    if (/password/i.test(message)) {
      return { ok: false, reason: 'Esse PDF tem senha. Remova a proteção e envie outra vez.' };
    }
    return {
      ok: false,
      reason:
        'Não consegui abrir este arquivo. Pode estar corrompido, protegido ou em um formato diferente do que a extensão diz.',
    };
  }
}
