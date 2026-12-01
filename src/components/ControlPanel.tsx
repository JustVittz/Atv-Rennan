import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MAX_CHAT_MESSAGE_LENGTH, type ConversationMessage } from '../lib/api';
import { formatDate, formatTime } from '../lib/util';
import type { ResumeAnalysis } from '../lib/analyze';
import type { HistoryEntry } from '../lib/store';
import { TIPS, type Tip } from '../lib/tips';
import { AnalysisProgress, type AnalysisProgressState } from './AnalysisProgress';
import { AnalysisView } from './AnalysisView';
import { ChatReply } from './ChatReply';
import { ResumeGenerator } from './ResumeGenerator';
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

export type TabKey = 'carregar' | 'gerar' | 'dicas' | 'historico' | 'conversar' | 'sair';

interface ControlPanelProps {
  open: boolean;
  tab: TabKey;
  onTab: (tab: TabKey) => void;
  onExit: () => void;
  analysisProgress: AnalysisProgressState | null;
  onCancelAnalysis: () => void;
  onRetryAnalysis?: () => void;
  onFile: (file: File) => void;
  uploadStrikes: number;
  uploadError: string;
  result: ResumeAnalysis | null;
  resultFile: string | null;
  onClearResult: () => void;
  history: HistoryEntry[];
  onRemoveHistory: (id: string) => void;
  onTip: (tip: Tip) => void;
  tipsLocked: boolean;
  activeTip: string | null;
  chat: ConversationMessage[];
  chatDraft: string;
  onChatDraft: (text: string) => void;
  onSend: () => void;
  pendingMessage: ConversationMessage | null;
  chatError: string;
}

const TABS: Array<{ key: TabKey; label: string; icon: ReactNode }> = [
  { key: 'carregar', label: 'Carregar currículo', icon: <UploadIcon size={18} /> },
  { key: 'gerar', label: 'Gerar currículo', icon: <SparkIcon size={18} /> },
  { key: 'dicas', label: 'Dicas', icon: <BulbIcon size={18} /> },
  { key: 'historico', label: 'Meus currículos', icon: <ArchiveIcon size={18} /> },
  { key: 'conversar', label: 'Conversar', icon: <ChatIcon size={18} /> },
  { key: 'sair', label: 'Sair', icon: <ExitIcon size={18} /> },
];

const GENERAL_QUESTIONS = [
  'Como começar meu currículo?',
  'Como descrever um projeto?',
  'Como falar de experiência sem números?',
  'O que é ATS?',
];

const RESUME_QUESTIONS = [
  'Qual ajuste devo fazer primeiro?',
  'Como posso reescrever meu resumo?',
  'Como destacar melhor minhas experiências?',
];

export function ControlPanel({
  open,
  tab,
  onTab,
  onExit,
  analysisProgress,
  onCancelAnalysis,
  onRetryAnalysis,
  onFile,
  uploadStrikes,
  uploadError,
  result,
  resultFile,
  onClearResult,
  history,
  onRemoveHistory,
  onTip,
  tipsLocked,
  activeTip,
  chat,
  chatDraft,
  onChatDraft,
  onSend,
  pendingMessage,
  chatError,
}: ControlPanelProps) {
  const [dragging, setDragging] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [generatorVisited, setGeneratorVisited] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLDivElement>(null);
  const reportRef = useRef<HTMLElement>(null);
  const progressWasVisible = useRef(false);
  const logRef = useRef<HTMLDivElement>(null);
  const latestReplyRef = useRef<HTMLDivElement>(null);
  const busy = analysisProgress !== null;

  useEffect(() => {
    const log = logRef.current;
    if (tab !== 'conversar' || !log) return;

    const reply = latestReplyRef.current;
    log.scrollTop = reply
      ? log.scrollTop + reply.getBoundingClientRect().top - log.getBoundingClientRect().top
      : log.scrollHeight;
  }, [chat, pendingMessage, tab]);

  useEffect(() => {
    const progressVisible = busy && tab === 'carregar';
    if (progressWasVisible.current && !progressVisible && tab === 'carregar') {
      (reportRef.current ?? uploadRef.current)?.focus();
    }
    progressWasVisible.current = progressVisible;
  }, [busy, tab]);

  const pickTab = (key: TabKey) => {
    if (key === 'sair') {
      setGeneratorVisited(false);
      onExit();
      return;
    }
    if (key === 'gerar') setGeneratorVisited(true);
    onTab(key);
  };

  const handleFile = (file: File | undefined | null) => {
    if (!file || busy) return;
    onFile(file);
  };

  const sendingDisabled = busy || pendingMessage !== null;
  const visibleMessages = pendingMessage ? [...chat, pendingMessage] : chat;

  return (
    <aside className={`panel${open ? ' open' : ''}`} aria-hidden={!open} inert={!open}>
      <header className="panel-head">
        <div className="panel-avatar">
          <RobotIcon size={22} />
        </div>
        <div>
          <p className="panel-name">Prof. Byte</p>
          <p className="panel-role">
            <span className="live-dot" /> Avaliador de currículos
          </p>
        </div>
        <span className="panel-badge">v1.0</span>
      </header>

      <nav className="panel-nav with-generator" aria-label="Seções do assistente">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`nav-item${tab === item.key ? ' active' : ''}${
              item.key === 'sair' ? ' danger' : ''
            }`}
            onClick={() => pickTab(item.key)}
            aria-current={tab === item.key ? 'true' : undefined}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="panel-body">
        {busy && tab !== 'carregar' && (
          <button type="button" className="btn ghost analysis-progress-link" onClick={() => onTab('carregar')}>
            <span className="spinner" aria-hidden="true" />
            Acompanhar análise
          </button>
        )}

        {tab === 'carregar' && (
          <div className="tab-content">
            {analysisProgress ? (
              <AnalysisProgress progress={analysisProgress} onCancel={onCancelAnalysis} />
            ) : result && resultFile ? (
              <section ref={reportRef} tabIndex={-1} aria-label="Relatório da análise">
                <AnalysisView
                  analysis={result}
                  fileName={resultFile}
                  onReset={onClearResult}
                  onChat={() => onTab('conversar')}
                />
              </section>
            ) : (
              <>
                <div className="tab-intro">
                  <span className="eyebrow eyebrow-green">Avaliação completa</span>
                  <h2>Envie o seu currículo</h2>
                  <p>
                    A IA avalia o conteúdo e a estrutura do currículo, atribui uma nota de 0 a
                    100 e sugere por onde começar a revisão.
                  </p>
                </div>

                {uploadError && (
                  <div className="alert" role="alert">
                    <AlertIcon size={18} />
                    <div>
                      <strong>{uploadError}</strong>
                      {uploadStrikes >= 3 && (
                        <p>Na próxima tentativa inválida, a sessão será encerrada.</p>
                      )}
                    </div>
                  </div>
                )}

                {onRetryAnalysis && (
                  <div className="analysis-retry">
                    {!uploadError && <p role="status">Análise cancelada.</p>}
                    <button type="button" className="btn ghost small" onClick={onRetryAnalysis}>
                      Tentar o mesmo arquivo
                    </button>
                  </div>
                )}

                <div
                  ref={uploadRef}
                  className={`dropzone${dragging ? ' dragging' : ''}`}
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
                  <strong>Arraste seu currículo aqui</strong>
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
                      O navegador extrai o texto e o envia ao servidor do Prof. Byte, que o
                      repassa ao modelo configurado para análise e chat. O histórico deste
                      navegador guarda os relatórios. As conversas ficam disponíveis durante a sessão.
                    </p>
                  </article>
                </div>
              </>
            )}
          </div>
        )}

        {open && generatorVisited && (
          <div hidden={tab !== 'gerar'}>
            <ResumeGenerator />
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
              <h2>Conversar com o Prof. Byte</h2>
              {resultFile ? (
                <p>Conversando sobre <strong>{resultFile}</strong></p>
              ) : (
                <p>
                  Tire dúvidas sobre currículo, vagas e entrevistas. Envie um currículo para
                  receber orientações sobre o seu documento.
                </p>
              )}
            </div>

            <div className="chat-log" ref={logRef} role="log" aria-label="Conversa com o Prof. Byte">
              <div className="chat-message bot">
                <span className="chat-avatar" aria-hidden="true">
                  <RobotIcon size={16} />
                </span>
                <p className="chat-content">
                  {resultFile
                    ? 'Quer entender a nota, reescrever uma seção ou decidir qual ajuste fazer primeiro?'
                    : 'Em que posso ajudar na sua busca por emprego?'}
                </p>
              </div>
              {visibleMessages.map((message, index) => (
                <div
                  key={message.id}
                  className={`chat-message ${message.role === 'assistant' ? 'bot' : 'user'}`}
                  ref={message.role === 'assistant' && index === visibleMessages.length - 1 ? latestReplyRef : undefined}
                >
                  {message.role === 'assistant' && (
                    <span className="chat-avatar" aria-hidden="true">
                      <RobotIcon size={16} />
                    </span>
                  )}
                  {message.role === 'assistant'
                    ? <ChatReply text={message.content} />
                    : <p className="chat-content">{message.content}</p>}
                </div>
              ))}
              {pendingMessage && (
                <div className="chat-message bot typing">
                  <span className="chat-avatar" aria-hidden="true">
                    <RobotIcon size={16} />
                  </span>
                  <p className="chat-content" role="status">
                    Preparando a resposta
                    <span className="typing-dots" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                  </p>
                </div>
              )}
            </div>

            <div className="chat-quick">
              {(resultFile ? RESUME_QUESTIONS : GENERAL_QUESTIONS).map((question) => (
                <button
                  key={question}
                  type="button"
                  className="chip"
                  onClick={() => onChatDraft(question)}
                  disabled={sendingDisabled}
                >
                  {question}
                </button>
              ))}
            </div>

            {chatError && (
              <div className="alert" role="alert">
                <AlertIcon size={18} />
                <p>{chatError}</p>
              </div>
            )}

            <form
              className="chat-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (!sendingDisabled) onSend();
              }}
            >
              <input
                value={chatDraft}
                onChange={(event) => onChatDraft(event.target.value)}
                placeholder="Escreva sobre currículo, vaga, entrevista…"
                aria-label="Mensagem"
                maxLength={MAX_CHAT_MESSAGE_LENGTH}
                readOnly={sendingDisabled}
              />
              <button
                type="submit"
                className="btn send"
                disabled={sendingDisabled || !chatDraft.trim()}
                aria-label={chatError ? 'Reenviar mensagem' : 'Enviar mensagem'}
              >
                <SendIcon />
                <span>{chatError ? 'Reenviar' : 'Enviar'}</span>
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
