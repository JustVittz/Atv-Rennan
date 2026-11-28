import { useEffect, useRef, useState, type ReactNode } from 'react';
import { QUICK_QUESTIONS } from '../lib/chat';
import { formatDate, formatTime } from '../lib/util';
import type { ResumeAnalysis } from '../lib/analyze';
import type { HistoryEntry } from '../lib/store';
import { TIPS, type Tip } from '../lib/tips';
import { AnalysisView } from './AnalysisView';
import {
  AlertIcon,
  ArchiveIcon,
  BulbIcon,
  ChatIcon,
  ExitIcon,
  FileIcon,
  RobotIcon,
  SendIcon,
  SparkIcon,
  UploadIcon,
} from './Icons';

export type TabKey = 'carregar' | 'dicas' | 'historico' | 'conversar' | 'sair';

export interface ChatMessage {
  id: string;
  role: 'user' | 'bot';
  text: string;
  flagged?: boolean;
}

interface ControlPanelProps {
  open: boolean;
  tab: TabKey;
  onTab: (tab: TabKey) => void;
  onExit: () => void;
  busy: boolean;
  onFile: (file: File) => void;
  uploadStrikes: number;
  result: ResumeAnalysis | null;
  resultFile: string | null;
  onClearResult: () => void;
  history: HistoryEntry[];
  onRemoveHistory: (id: string) => void;
  onTip: (tip: Tip) => void;
  tipsLocked: boolean;
  activeTip: string | null;
  chat: ChatMessage[];
  onSend: (text: string) => void;
  chatStrikes: number;
  chatThinking: boolean;
}

const TABS: Array<{ key: TabKey; label: string; icon: ReactNode }> = [
  { key: 'carregar', label: 'Carregar currículo', icon: <UploadIcon size={18} /> },
  { key: 'dicas', label: 'Dicas', icon: <BulbIcon size={18} /> },
  { key: 'historico', label: 'Meus currículos', icon: <ArchiveIcon size={18} /> },
  { key: 'conversar', label: 'Conversar', icon: <ChatIcon size={18} /> },
  { key: 'sair', label: 'Sair', icon: <ExitIcon size={18} /> },
];

export function ControlPanel({
  open,
  tab,
  onTab,
  onExit,
  busy,
  onFile,
  uploadStrikes,
  result,
  resultFile,
  onClearResult,
  history,
  onRemoveHistory,
  onTip,
  tipsLocked,
  activeTip,
  chat,
  onSend,
  chatStrikes,
  chatThinking,
}: ControlPanelProps) {
  const [dragging, setDragging] = useState(false);
  const [draft, setDraft] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (tab === 'conversar' && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [chat, tab]);

  const pickTab = (key: TabKey) => {
    if (key === 'sair') {
      onExit();
      return;
    }
    onTab(key);
  };

  const handleFile = (file: File | undefined | null) => {
    if (!file) return;
    onFile(file);
  };

  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
  };

  return (
    <aside className={`panel${open ? ' open' : ''}`} aria-hidden={!open}>
      <header className="panel-head">
        <div className="panel-avatar">
          <RobotIcon size={22} />
        </div>
        <div>
          <p className="panel-name">Prof. Byte</p>
          <p className="panel-role">
            <span className="live-dot" /> Avaliador de currículos · online
          </p>
        </div>
        <span className="panel-badge">v1.0</span>
      </header>

      <nav className="panel-nav" aria-label="Seções do assistente">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`nav-item${tab === item.key ? ' active' : ''}${
              item.key === 'sair' ? ' danger' : ''
            }`}
            onClick={() => pickTab(item.key)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="panel-body">
        {tab === 'carregar' && (
          <div className="tab-content">
            {result && resultFile ? (
              <AnalysisView
                analysis={result}
                fileName={resultFile}
                onReset={onClearResult}
              />
            ) : (
              <>
                <div className="tab-intro">
                  <span className="eyebrow eyebrow-green">Avaliação completa</span>
                  <h2>Envie o seu currículo</h2>
                  <p>
                    Eu leio o texto do arquivo, verifico as informações, a importância de cada
                    uma, a estrutura e devolvo uma nota de 0 a 100 com um plano de ação.
                  </p>
                </div>

                {uploadStrikes > 0 && (
                  <div className="alert">
                    <AlertIcon size={18} />
                    <div>
                      <strong>
                        Ainda não reconheci um currículo ({uploadStrikes} de 3 avisos).
                      </strong>
                      <p>
                        {uploadStrikes >= 3
                          ? 'Cuidado: na próxima tentativa inválida eu encerro a sessão.'
                          : 'Envie um PDF, DOCX ou TXT com suas experiências, formação e contato.'}
                      </p>
                    </div>
                  </div>
                )}

                <div
                  className={`dropzone${dragging ? ' dragging' : ''}${busy ? ' busy' : ''}`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    handleFile(event.dataTransfer.files?.[0]);
                  }}
                  onClick={() => inputRef.current?.click()}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      inputRef.current?.click();
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label="Selecionar arquivo de currículo"
                >
                  <span className="dropzone-icon">
                    <FileIcon size={26} />
                  </span>
                  <strong>{busy ? 'Processando…' : 'Arraste seu currículo aqui'}</strong>
                  <span>ou clique para escolher no computador</span>
                  <small>PDF · DOCX · TXT · até 8 MB</small>
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".pdf,.docx,.txt,.md,.rtf"
                    hidden
                    onChange={(event) => {
                      handleFile(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />
                </div>

                <div className="upload-notes">
                  <article>
                    <h5>O que eu verifico</h5>
                    <p>
                      Contato, objetivo, experiência, formação, habilidades, idiomas, projetos e
                      cursos — com o peso de cada informação.
                    </p>
                  </article>
                  <article>
                    <h5>Como eu avalio</h5>
                    <p>
                      Seções presentes, prova de resultado com números, datas, extensão e
                      legibilidade para triagem automática.
                    </p>
                  </article>
                  <article>
                    <h5>Privacidade</h5>
                    <p>
                      O arquivo é lido no seu navegador. Só o resultado resumido fica salvo em
                      "Meus currículos", neste dispositivo.
                    </p>
                  </article>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'dicas' && (
          <div className="tab-content">
            <div className="tab-intro">
              <span className="eyebrow eyebrow-green">Aula rápida</span>
              <h2>Dicas para um currículo que passa</h2>
              <p>
                Escolha um assunto. Eu explico em voz alta — e enquanto estou falando, os botões
                ficam em espera.
              </p>
            </div>

            <div className="tips-grid">
              {TIPS.map((tip) => (
                <button
                  key={tip.id}
                  type="button"
                  className={`tip-card${tipsLocked ? ' locked' : ''}${
                    activeTip === tip.id ? ' active' : ''
                  }`}
                  onClick={() => onTip(tip)}
                  disabled={tipsLocked}
                >
                  <span className="tip-icon">
                    <SparkIcon size={18} />
                  </span>
                  <strong>{tip.label}</strong>
                  <span>{tip.hint}</span>
                </button>
              ))}
            </div>

            <p className="hint-line">
              {tipsLocked
                ? 'O Prof. Byte está falando — clique no balão dele para fechar e liberar os botões.'
                : 'Depois de ouvir, envie seu currículo para eu aplicar essas dicas na sua nota.'}
            </p>
          </div>
        )}

        {tab === 'historico' && (
          <div className="tab-content">
            <div className="tab-intro">
              <span className="eyebrow eyebrow-green">Arquivo pessoal</span>
              <h2>Meus currículos</h2>
              <p>
                Histórico das análises feitas neste navegador, da mais recente para a mais antiga.
              </p>
            </div>

            {history.length === 0 ? (
              <div className="empty-state">
                <ArchiveIcon size={30} />
                <strong>Nada arquivado ainda</strong>
                <p>
                  Envie seu primeiro currículo em "Carregar currículo" e eu guardo aqui a nota e
                  todos os detalhes da análise.
                </p>
                <button type="button" className="btn ghost" onClick={() => onTab('carregar')}>
                  Carregar currículo
                </button>
              </div>
            ) : (
              <ul className="history-list">
                {history.map((entry) => {
                  const isOpen = expanded === entry.id;
                  return (
                    <li key={entry.id} className={`history-item${isOpen ? ' open' : ''}`}>
                      <button
                        type="button"
                        className="history-row"
                        onClick={() => setExpanded(isOpen ? null : entry.id)}
                        aria-expanded={isOpen}
                      >
                        <span className="history-score">{entry.score.toFixed(1)}</span>
                        <span className="history-main">
                          <strong>{entry.fileName}</strong>
                          <span>
                            {formatDate(entry.createdAt)} · {formatTime(entry.createdAt)} ·{' '}
                            {entry.band}
                          </span>
                        </span>
                        <span className="history-toggle">{isOpen ? '−' : '+'}</span>
                      </button>
                      {isOpen && (
                        <div className="history-detail">
                          <AnalysisView
                            analysis={entry.analysis}
                            fileName={entry.fileName}
                            compact
                          />
                          <button
                            type="button"
                            className="btn ghost small"
                            onClick={() => onRemoveHistory(entry.id)}
                          >
                            Remover do histórico
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {tab === 'conversar' && (
          <div className="tab-content chat">
            <div className="tab-intro compact">
              <span className="eyebrow eyebrow-green">Só currículo e carreira</span>
              <h2>Conversar com o Prof. Byte</h2>
              <p>
                Pergunte sobre estrutura, experiências, palavras-chave, entrevistas. Eu respondo
                por balão, aqui na cena — e assuntos fora do tema eu recuso.
              </p>
            </div>

            <div className="chat-log" ref={logRef}>
              <div className="chat-message bot">
                <span className="chat-avatar">
                  <RobotIcon size={16} />
                </span>
                <p>
                  Pois não. Pergunte o que quiser sobre o seu currículo — ou escolha uma das
                  sugestões abaixo.
                </p>
              </div>
              {chat.map((message) => (
                <div
                  key={message.id}
                  className={`chat-message ${message.role}${
                    message.flagged ? ' flagged' : ''
                  }`}
                >
                  {message.role === 'bot' && (
                    <span className="chat-avatar">
                      <RobotIcon size={16} />
                    </span>
                  )}
                  <p>{message.text}</p>
                </div>
              ))}
              {chatThinking && (
                <div className="chat-message bot typing" aria-live="polite">
                  <span className="chat-avatar">
                    <RobotIcon size={16} />
                  </span>
                  <p>
                    <span className="typing-dots">
                      <span />
                      <span />
                      <span />
                    </span>
                  </p>
                </div>
              )}
              {chatStrikes > 0 && (
                <p className="chat-strikes">
                  Aviso {chatStrikes} de 3 · assunto fora do tema
                </p>
              )}
            </div>

            <div className="chat-quick">
              {QUICK_QUESTIONS.map((question) => (
                <button
                  key={question}
                  type="button"
                  className="chip"
                  onClick={() => setDraft(question)}
                >
                  {question}
                </button>
              ))}
            </div>

            <form
              className="chat-form"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Escreva sobre currículo, vaga, entrevista…"
                aria-label="Mensagem"
                maxLength={600}
              />
              <button type="submit" className="btn send" disabled={!draft.trim()}>
                <SendIcon />
                <span>Enviar</span>
              </button>
            </form>
          </div>
        )}

        {tab === 'sair' && (
          <div className="tab-content">
            <div className="empty-state">
              <RobotIcon size={30} />
              <strong>Até a próxima</strong>
              <p>O Prof. Byte volta ao computador. Você pode chamá-lo de novo quando quiser.</p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
