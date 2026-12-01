import { Fragment, useEffect, useId, useRef, useState } from 'react';
import type { GeneratedResume, ResumeFitItem } from '../lib/api';
import { parseResumeDocument } from '../lib/resumeDocument';
import { downloadResume } from '../lib/resumeExport';
import { FileIcon } from './Icons';

const DOWNLOADS = [
  { format: 'docx', label: 'Baixar DOCX' },
  { format: 'pdf', label: 'Imprimir / salvar PDF' },
  { format: 'txt', label: 'Baixar TXT' },
] as const;

const STATUS_LABELS = {
  supported: 'Evidenciado',
  partial: 'Parcial',
  unverified: 'A confirmar',
  condition: 'Condição da vaga',
};

const STATUS_PRIORITY = { unverified: 0, partial: 1, condition: 2, supported: 3 };

type DocumentLines = ReturnType<typeof parseResumeDocument>['sections'][number]['lines'];
type DownloadFormat = typeof DOWNLOADS[number]['format'];

function ResumeDocumentLines({ lines }: { lines: DocumentLines }) {
  const blocks = [];
  for (let index = 0; index < lines.length;) {
    const line = lines[index];
    if (line.kind === 'bullet') {
      const start = index;
      while (lines[index]?.kind === 'bullet') index += 1;
      blocks.push(
        <ul className="resume-paper__bullets" role="list" key={start}>
          {lines.slice(start, index).map((bullet, offset) => <li key={offset}>{bullet.text}</li>)}
        </ul>,
      );
      continue;
    }
    blocks.push(line.kind === 'space'
      ? <div className="resume-paper__space" aria-hidden="true" key={index} />
      : <p key={index}>{line.text}</p>);
    index += 1;
  }
  return blocks;
}

function ResumeDocumentPreview({ text }: { text: string }) {
  const { name, contactLines, sections } = parseResumeDocument(text);
  const SectionHeading = name ? 'h4' : 'h3';

  return (
    <article className="resume-paper" aria-label="Prévia do currículo">
      {name || contactLines.length || sections.length ? (
        <>
          {(name || contactLines.length > 0) && (
            <header className="resume-paper__header">
              {name && <h3>{name}</h3>}
              {contactLines.map((line, index) => <p key={index}>{line}</p>)}
            </header>
          )}
          {sections.map(({ heading, lines }, index) => heading ? (
            <section key={index}>
              <SectionHeading>{heading}</SectionHeading>
              <ResumeDocumentLines lines={lines} />
            </section>
          ) : (
            <Fragment key={index}><ResumeDocumentLines lines={lines} /></Fragment>
          ))}
        </>
      ) : <p className="resume-paper__empty">Edite o texto para preencher o currículo.</p>}
    </article>
  );
}

function ResumeFitList({ items }: { items: ResumeFitItem[] }) {
  return (
    <ul className="resume-review__requirements" role="list">
      {items.map(({ requirement, status, evidence, note }, index) => (
        <li key={index} className={`resume-review__requirement resume-review__requirement--${status}`}>
          <p className="resume-review__status">{STATUS_LABELS[status]}</p>
          <p className="resume-review__requirement-name">{requirement}</p>
          {evidence && <p className="resume-review__evidence">{evidence}</p>}
          {note && <p>{note}</p>}
        </li>
      ))}
    </ul>
  );
}

export function ResumeReview({ result, onEdit }: {
  result: GeneratedResume;
  onEdit: (text: string) => void;
}) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [downloading, setDownloading] = useState<DownloadFormat | null>(null);
  const [downloadError, setDownloadError] = useState('');
  const downloadInProgress = useRef(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const { fit } = result;
  const { text } = result.resume;
  const canDownload = Boolean(text.trim()) && downloading === null;
  const requirements = (fit?.items ?? [])
    .filter(({ status }) => status !== 'condition')
    .sort((a, b) => STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status]);
  const conditions = fit?.items.filter(({ status }) => status === 'condition') ?? [];

  useEffect(() => {
    if (editing) editor.current?.focus();
  }, [editing]);

  const download = async (format: DownloadFormat) => {
    if (!text.trim() || downloadInProgress.current) return;
    downloadInProgress.current = true;
    setDownloading(format);
    setDownloadError('');

    try {
      await downloadResume(text, format);
    } catch {
      setDownloadError('Não consegui preparar o arquivo. Tente novamente.');
    } finally {
      downloadInProgress.current = false;
      setDownloading(null);
    }
  };

  return (
    <div className="resume-generator__result">
      <div className="resume-review__toolbar">
        <div className="resume-generator__actions" aria-label="Controles do currículo" role="group">
          <button type="button" className="btn ghost" aria-controls={`${id}-document`} onClick={() => setEditing((open) => !open)}>
            {editing ? 'Ver prévia' : 'Editar texto'}
          </button>
          {DOWNLOADS.map(({ format, label }) => (
            <button
              key={format}
              type="button"
              className={`btn ${format === 'docx' ? 'resume-generator__primary' : 'ghost'}`}
              disabled={!canDownload}
              onClick={() => void download(format)}
            >
              {format === 'docx' && <FileIcon size={17} />}
              {label}
            </button>
          ))}
        </div>
        {downloading && <p className="resume-generator__status" role="status">Preparando {downloading.toUpperCase()}…</p>}
        {downloadError && <p className="resume-generator__error" role="alert">{downloadError}</p>}
      </div>

      <div id={`${id}-document`}>
        {editing ? (
          <label className="resume-generator__field">
            <span>Texto do currículo</span>
            <textarea
              ref={editor}
              className="resume-generator__editor"
              rows={Math.max(12, text.split('\n').length + 2)}
              value={text}
              onChange={(event) => onEdit(event.target.value)}
            />
          </label>
        ) : <ResumeDocumentPreview text={text} />}
      </div>

      <section className="resume-review__fit" aria-labelledby={`${id}-fit`}>
        <header>
          <h3 id={`${id}-fit`}>Aderência à vaga</h3>
          {fit?.target && <p className="resume-review__target">{fit.target}</p>}
          {fit && <p>O diagnóstico usa os dados enviados na geração.</p>}
        </header>
        {requirements.length > 0 && <ResumeFitList items={requirements} />}
        {conditions.length > 0 && (
          <section className="resume-review__conditions" aria-labelledby={`${id}-conditions`}>
            <h4 id={`${id}-conditions`}>Condições da vaga</h4>
            <ResumeFitList items={conditions} />
          </section>
        )}
        {!requirements.length && !conditions.length && (
          <p>{fit
            ? 'A descrição enviada não trouxe requisitos específicos para comparar.'
            : 'O diagnóstico por requisito está indisponível nesta versão.'}
          </p>
        )}
      </section>
    </div>
  );
}
