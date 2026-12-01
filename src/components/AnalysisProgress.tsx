import { useEffect, useRef, useState } from 'react';
import { MAX_RESUME_PDF_PAGES } from '../lib/extract';
import { CheckIcon, FileIcon } from './Icons';
import '../analysis-progress.css';

export interface AnalysisProgressState {
  fileName: string;
  startedAt: number;
  extraction: { words: number; pages: number | null } | null;
}

interface AnalysisProgressProps {
  progress: AnalysisProgressState;
  onCancel: () => void;
}

const count = new Intl.NumberFormat('pt-BR');

export function AnalysisProgress({ progress, onCancel }: AnalysisProgressProps) {
  const { fileName, startedAt, extraction } = progress;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [now, setNow] = useState(() => performance.now());

  useEffect(() => {
    headingRef.current?.focus();
    const clock = window.setInterval(() => setNow(performance.now()), 1000);
    return () => window.clearInterval(clock);
  }, []);

  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const elapsed = seconds < 60
    ? `${seconds} s`
    : `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} s`;
  const stageDescription = extraction ? 'Aguardando a resposta da IA' : 'Extraindo o texto do arquivo';
  const pdfPages = extraction?.pages;
  const pageDescription = pdfPages == null
    ? ''
    : pdfPages > MAX_RESUME_PDF_PAGES
      ? `${count.format(MAX_RESUME_PDF_PAGES)} de ${count.format(pdfPages)} páginas lidas`
      : `${count.format(pdfPages)} ${pdfPages === 1 ? 'página lida' : 'páginas lidas'}`;

  return (
    <section className="analysis-progress" aria-labelledby="analysis-progress-heading">
      <header className="analysis-progress-head">
        <span className="analysis-progress-icon" aria-hidden="true"><FileIcon size={22} /></span>
        <div className="analysis-progress-heading-group">
          <h2 id="analysis-progress-heading" ref={headingRef} tabIndex={-1}>Análise em andamento</h2>
          <p className="analysis-progress-file">{fileName}</p>
        </div>
        <span className="analysis-progress-time"><span>Tempo decorrido</span> {elapsed}</span>
      </header>

      <ol className="analysis-progress-steps" aria-label="Etapas da análise">
        <li aria-current={extraction ? undefined : 'step'}>
          <span className="analysis-progress-marker" aria-hidden="true">
            {extraction ? <CheckIcon size={15} /> : <span className="spinner" />}
          </span>
          <div>
            <strong>{extraction ? 'Texto extraído' : 'Lendo o arquivo'}</strong>
            <p>
              {extraction
                ? `${count.format(extraction.words)} ${extraction.words === 1 ? 'palavra extraída' : 'palavras extraídas'}`
                : 'O navegador está extraindo o texto para análise.'}
              {pageDescription && ` · ${pageDescription}`}
            </p>
          </div>
        </li>
        <li aria-current={extraction ? 'step' : undefined}>
          <span className="analysis-progress-marker" aria-hidden="true">
            {extraction && <span className="spinner" />}
          </span>
          <div>
            <strong>Análise com IA</strong>
            <p>
              {extraction
                ? 'O modelo está avaliando a estrutura, as experiências e as habilidades para montar a nota e as recomendações.'
                : 'Começa assim que o texto estiver disponível.'}
            </p>
          </div>
        </li>
      </ol>

      <footer className="analysis-progress-footer">
        <p role="status">{stageDescription}.</p>
        <button type="button" className="btn ghost small" onClick={onCancel}>Cancelar análise</button>
      </footer>
    </section>
  );
}
