import type { CSSProperties } from 'react';
import { importanceLabel, type ResumeAnalysis } from '../lib/analyze';
import { AlertIcon, ChatIcon, CheckIcon, FileIcon, SparkIcon } from './Icons';

interface AnalysisViewProps {
  analysis: ResumeAnalysis;
  fileName: string;
  onReset?: () => void;
  onChat?: () => void;
  compact?: boolean;
}

export function AnalysisView({ analysis, fileName, onReset, onChat, compact = false }: AnalysisViewProps) {
  const gaugeStyle = { ['--pct' as string]: `${analysis.score}%` } as CSSProperties;
  const found = analysis.sections.filter((section) => section.found).length;

  return (
    <div className={`analysis${compact ? ' compact' : ''}`}>
      <div className="analysis-hero">
        <div className="gauge" style={gaugeStyle}>
          <div className="gauge-face">
            <span className="gauge-value">{analysis.score.toFixed(1)}</span>
            <span className="gauge-max">de 100</span>
          </div>
        </div>
        <div className="analysis-head">
          <span className="eyebrow eyebrow-green">
            {analysis.band} · {analysis.source === 'ai' ? 'Análise com IA' : 'Análise heurística'}
          </span>
          <h3>{analysis.headline}</h3>
          <p>{analysis.summary}</p>
          {analysis.source === 'heuristic' && (
            <p>A IA estava indisponível. Esta nota foi calculada pelas regras locais do Prof. Byte.</p>
          )}
          <div className="file-chip">
            <FileIcon size={15} />
            <span>{fileName}</span>
            <i />
            <span>{analysis.stats.words} palavras</span>
            <i />
            <span>~{analysis.stats.pages} pág.</span>
            <i />
            <span>
              {found}/{analysis.sections.length} seções
            </span>
          </div>
          {onChat && (
            <button type="button" className="btn ghost analysis-chat" onClick={onChat}>
              <ChatIcon size={17} />
              Conversar sobre este currículo
            </button>
          )}
        </div>
      </div>

      <div className="analysis-columns">
        <section className="card-section">
          <h4>Informações do currículo e importância</h4>
          <ul className="section-list">
            {analysis.sections.map((section) => (
              <li key={section.key} className={section.found ? 'ok' : 'missing'}>
                <span className="tick">{section.found ? <CheckIcon /> : <AlertIcon />}</span>
                <div className="section-body">
                  <div className="section-title">
                    <strong>{section.label}</strong>
                    <span className={`pill ${section.importance}`}>
                      {importanceLabel(section.importance)}
                    </span>
                    <span className="mini-bar" aria-hidden="true">
                      <span style={{ width: `${(section.weight / 16) * 100}%` }} />
                    </span>
                  </div>
                  <p className="note">{section.note}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card-section">
          <h4>Estrutura do documento</h4>
          <ul className="structure-list">
            {analysis.structure.map((item) => (
              <li key={item.label} className={item.ok ? 'ok' : 'missing'}>
                <span className="tick">{item.ok ? <CheckIcon /> : <AlertIcon />}</span>
                <div>
                  <strong>{item.label}</strong>
                  <p className="note">{item.note}</p>
                </div>
              </li>
            ))}
          </ul>

          <h4 className="spaced">Contato detectado</h4>
          <dl className="contact-grid">
            <div>
              <dt>E-mail</dt>
              <dd className={analysis.contact.email ? '' : 'empty'}>
                {analysis.contact.email ?? 'não encontrado'}
              </dd>
            </div>
            <div>
              <dt>Telefone</dt>
              <dd className={analysis.contact.phone ? '' : 'empty'}>
                {analysis.contact.phone ?? 'não encontrado'}
              </dd>
            </div>
            <div>
              <dt>LinkedIn</dt>
              <dd className={analysis.contact.linkedin ? '' : 'empty'}>
                {analysis.contact.linkedin ?? 'não encontrado'}
              </dd>
            </div>
            <div>
              <dt>Localização</dt>
              <dd className={analysis.contact.location ? '' : 'empty'}>
                {analysis.contact.location ? 'identificada' : 'não encontrada'}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <div className="analysis-columns even">
        <section className="card-section">
          <h4>Pontos fortes</h4>
          <ul className="bullets">
            {analysis.strengths.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
        <section className="card-section">
          <h4>O que melhorar</h4>
          <ul className="bullets warnings">
            {analysis.improvements.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>

      {!compact && (
        <section className="card-section">
          <h4>
            <SparkIcon size={16} /> Plano de ação
          </h4>
          <div className="suggestions">
            {analysis.suggestions.map((suggestion) => (
              <article key={suggestion.title}>
                <h5>{suggestion.title}</h5>
                <p>{suggestion.body}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {onReset && (
        <footer className="analysis-footer">
          <button type="button" className="btn ghost" onClick={onReset}>
            Avaliar outro currículo
          </button>
        </footer>
      )}
    </div>
  );
}
