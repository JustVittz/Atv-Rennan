import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnalysisProgressState } from './components/AnalysisProgress';
import { ControlPanel, type TabKey } from './components/ControlPanel';
import { RobotIcon } from './components/Icons';
import { SpeechBubble } from './components/SpeechBubble';
import type { ResumeAnalysis } from './lib/analyze';
import { requestAnalysis, requestReply, type ConversationMessage } from './lib/api';
import { extractText } from './lib/extract';
import { addHistory, loadHistory, removeHistory, type HistoryEntry } from './lib/store';
import type { Tip } from './lib/tips';
import { sleep, uid } from './lib/util';
import { RobotScene, type RobotMode } from './three/RobotScene';

const score = (value: number) => value.toFixed(1).replace('.', ',');

interface ActiveResume {
  fileName: string;
  text: string;
  analysis: ResumeAnalysis;
}

export default function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const bubbleLayerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<RobotScene | null>(null);
  const flow = useRef(0);
  const bubbleDone = useRef<(() => void) | undefined>(undefined);
  const uploadStrikesRef = useRef(0);
  const analysisRequest = useRef<{ controller: AbortController; file: File } | null>(null);
  const chatRequest = useRef<AbortController | null>(null);

  const [mode, setMode] = useState<RobotMode>('typing');
  const [tab, setTab] = useState<TabKey | null>(null);
  const [invited, setInvited] = useState(false);
  const [bubble, setBubble] = useState<{ id: string; text: string } | null>(null);
  const [analysisProgress, setAnalysisProgress] = useState<AnalysisProgressState | null>(null);
  const [retryFile, setRetryFile] = useState<File | null>(null);
  const [uploadStrikes, setUploadStrikes] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [activeResume, setActiveResume] = useState<ActiveResume | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [chat, setChat] = useState<ConversationMessage[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [pendingMessage, setPendingMessage] = useState<ConversationMessage | null>(null);
  const [chatError, setChatError] = useState('');
  const [tipsLocked, setTipsLocked] = useState(false);
  const [activeTip, setActiveTip] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const alive = (id: number) => flow.current === id;

  const say = useCallback((text: string, options?: { onEnd?: () => void }) => {
    bubbleDone.current = options?.onEnd;
    setBubble({ id: uid(), text });
  }, []);

  const dismissBubble = useCallback(() => {
    const callback = bubbleDone.current;
    bubbleDone.current = undefined;
    setBubble(null);
    callback?.();
  }, []);

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    let scene: RobotScene | null = null;
    try {
      scene = new RobotScene({
        container: containerRef.current,
        onAnchor: (anchor) => {
          const layer = bubbleLayerRef.current;
          if (!layer) return;
          layer.style.setProperty('--bx', `${anchor.x}px`);
          layer.style.setProperty('--by', `${anchor.y}px`);
          layer.style.visibility = anchor.visible ? 'visible' : 'hidden';
        },
        onError: (message) => setWebglError(message),
      });
      sceneRef.current = scene;
    } catch {
      setWebglError('Não consegui iniciar a cena 3D neste navegador.');
    }

    return () => {
      flow.current += 1;
      analysisRequest.current?.controller.abort();
      analysisRequest.current = null;
      chatRequest.current?.abort();
      chatRequest.current = null;
      scene?.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setMode(mode);
  }, [mode]);

  useEffect(() => {
    sceneRef.current?.setComposed(tab !== null);
  }, [tab]);

  const setUploads = (value: number) => {
    uploadStrikesRef.current = value;
    setUploadStrikes(value);
  };

  const clearResumeAndChat = () => {
    chatRequest.current?.abort();
    chatRequest.current = null;
    setActiveResume(null);
    setChat([]);
    setChatDraft('');
    setPendingMessage(null);
    setChatError('');
  };

  const rejectUploads = async () => {
    const id = ++flow.current;
    clearResumeAndChat();
    setTab(null);
    setMode('sad');
    setUploads(0);
    say('Não consegui analisar quatro arquivos seguidos. Você pode me chamar para tentar de novo.');
    await sleep(2400);
    if (!alive(id)) return;
    setMode('typing');
    setInvited(false);
  };

  const invalidUpload = (detail: string) => {
    const next = uploadStrikesRef.current + 1;
    setUploads(next);
    setUploadError(detail);
    setBubble(null);
    setMode('attentive');
    if (next >= 4) {
      void rejectUploads();
      return;
    }
  };

  const abortAnalysis = () => {
    const request = analysisRequest.current;
    if (!request) return null;
    analysisRequest.current = null;
    request.controller.abort();
    setAnalysisProgress(null);
    return request.file;
  };

  const cancelAnalysis = () => {
    const file = abortAnalysis();
    if (!file) return;
    setRetryFile(file);
    setBubble(null);
    setMode('attentive');
  };

  const handleFile = async (file: File) => {
    if (analysisRequest.current) return;
    const request = { controller: new AbortController(), file };
    const startedAt = performance.now();
    analysisRequest.current = request;
    clearResumeAndChat();
    setUploadError('');
    setRetryFile(null);
    setAnalysisProgress({ fileName: file.name, startedAt, extraction: null });
    setMode('reading');

    try {
      const extracted = await extractText(file, { signal: request.controller.signal });
      if (analysisRequest.current !== request) return;
      if (!extracted.ok) {
        invalidUpload(extracted.reason);
        return;
      }

      setMode('analyzing');
      setAnalysisProgress({
        fileName: file.name,
        startedAt,
        extraction: { words: extracted.text.split(/\s+/u).length, pages: extracted.pages },
      });
      say('Recebi o currículo. Vou revisar o conteúdo e preparar seu relatório.');

      const assessment = await requestAnalysis(extracted.text, file.name, extracted.pages, request.controller.signal);
      if (analysisRequest.current !== request) return;
      if (assessment.verdict === 'recusado') {
        invalidUpload(assessment.reason);
        return;
      }

      const { analysis } = assessment;
      const entry: HistoryEntry = {
        id: uid(),
        fileName: file.name,
        createdAt: new Date().toISOString(),
        score: analysis.score,
        band: analysis.band,
        headline: analysis.headline,
        analysis,
      };
      setUploads(0);
      setHistory(addHistory(entry));
      setActiveResume({ fileName: file.name, text: extracted.text, analysis });
      setMode('attentive');
      say(analysis.source === 'heuristic'
        ? `A IA estava indisponível. Pela análise local, seu currículo recebeu ${score(analysis.score)} de 100. Você já pode ler o relatório.`
        : `Seu currículo recebeu ${score(analysis.score)} de 100. Você já pode ler o relatório e conversar comigo sobre os ajustes.`);
    } catch (error) {
      if (analysisRequest.current !== request) return;
      setUploadError(
        error instanceof Error ? error.message : 'Não consegui analisar o currículo. Tente novamente.',
      );
      setRetryFile(file);
      setBubble(null);
      setMode('attentive');
    } finally {
      if (analysisRequest.current === request) {
        analysisRequest.current = null;
        setAnalysisProgress(null);
      }
    }
  };

  const callRobot = async () => {
    const id = ++flow.current;
    clearResumeAndChat();
    setUploadError('');
    setRetryFile(null);
    setInvited(true);
    setTab(null);
    setMode('notice');

    await sleep(760);
    if (!alive(id)) return;

    setMode('greet');
    say('Oi! Que bom te ver por aqui. Eu sou o Prof. Byte. Vamos dar uma olhada no seu currículo?');

    await sleep(1900);
    if (!alive(id)) return;

    setMode('attentive');
    setTab('carregar');
  };

  const exitRobot = async () => {
    const id = ++flow.current;
    abortAnalysis();
    clearResumeAndChat();
    setUploadError('');
    setRetryFile(null);
    setTab(null);
    setActiveTip(null);
    setTipsLocked(false);
    setMode('goodbye');
    say('Foi um prazer. Cuide bem do seu currículo e volte quando quiser conversar.');

    await sleep(2400);
    if (!alive(id)) return;

    setMode('typing');
    setInvited(false);
    setUploads(0);
  };

  const handleTip = (tip: Tip) => {
    if (tipsLocked) return;
    setActiveTip(tip.id);
    setTipsLocked(true);
    setMode('attentive');
    say(tip.speech, {
      onEnd: () => {
        setTipsLocked(false);
        setActiveTip(null);
      },
    });
  };

  const handleSend = async () => {
    const content = chatDraft.trim();
    if (!content || analysisRequest.current || chatRequest.current) return;

    const request = new AbortController();
    const question: ConversationMessage = { id: uid(), role: 'user', content };
    const messages = [...chat, question];
    const context = activeResume
      ? {
          text: activeResume.text,
          analysis: {
            score: activeResume.analysis.score,
            summary: activeResume.analysis.summary,
            improvements: activeResume.analysis.improvements,
          },
        }
      : undefined;

    chatRequest.current = request;
    setPendingMessage(question);
    setChatError('');
    setMode('analyzing');

    try {
      const reply = await requestReply(messages, context, request.signal);
      if (chatRequest.current !== request) return;
      setChat([...messages, { id: uid(), role: 'assistant', content: reply }]);
      setChatDraft('');
    } catch (error) {
      if (chatRequest.current !== request) return;
      setChatError(
        error instanceof Error ? error.message : 'Não consegui responder. Tente enviar a pergunta novamente.',
      );
    } finally {
      if (chatRequest.current === request) {
        chatRequest.current = null;
        setPendingMessage(null);
        setMode('attentive');
      }
    }
  };

  const handleRemoveHistory = (id: string) => {
    setHistory(removeHistory(id));
  };

  const handleTab = (nextTab: TabKey) => {
    setTab(nextTab);
    if (!analysisRequest.current && !chatRequest.current) setMode('attentive');
    setActiveTip(null);
    setTipsLocked(false);
  };

  const showIntro = !invited && !analysisProgress;

  return (
    <div className="app">
      <div className="scene" ref={containerRef} />
      <div className="vignette" />

      <header className="brand">
        <span className="brand-mark">
          <RobotIcon size={20} />
        </span>
        <div>
          <strong>Prof. Byte</strong>
          <span>avaliador de currículos</span>
        </div>
      </header>

      {showIntro && (
        <div className="intro">
          <h1>
            Currículo bom
            <br />
            não é sorte. É revisão.
          </h1>
          <p>
            Um robô sábio, um currículo na mesa e uma nota de 0 a 100 com tudo o que precisa
            mudar antes da próxima vaga.
          </p>
          <ul className="intro-list">
            <li>Nota e relatório com IA</li>
            <li>Currículo adaptado a uma vaga em formato ATS</li>
            <li>Chat sobre seu currículo e os próximos ajustes</li>
            <li>Dicas e histórico no seu navegador</li>
          </ul>
        </div>
      )}

      <div className="bubble-layer" ref={bubbleLayerRef}>
        {bubble && (
          <SpeechBubble key={bubble.id} text={bubble.text} onDismiss={dismissBubble} />
        )}
      </div>

      {showIntro && (
        <div className="dock">
          <button type="button" className="btn call" onClick={() => void callRobot()}>
            Chamar
          </button>
          <p className="dock-hint">Ele está focado no computador</p>
        </div>
      )}

      <ControlPanel
        open={tab !== null}
        tab={tab ?? 'carregar'}
        onTab={handleTab}
        onExit={() => void exitRobot()}
        analysisProgress={analysisProgress}
        onCancelAnalysis={cancelAnalysis}
        onRetryAnalysis={retryFile ? () => void handleFile(retryFile) : undefined}
        onFile={(file) => void handleFile(file)}
        uploadStrikes={uploadStrikes}
        uploadError={uploadError}
        result={activeResume?.analysis ?? null}
        resultFile={activeResume?.fileName ?? null}
        onClearResult={() => {
          clearResumeAndChat();
          setUploadError('');
          setBubble(null);
          setMode('attentive');
        }}
        history={history}
        onRemoveHistory={handleRemoveHistory}
        onTip={handleTip}
        tipsLocked={tipsLocked}
        activeTip={activeTip}
        chat={chat}
        chatDraft={chatDraft}
        onChatDraft={setChatDraft}
        onSend={() => void handleSend()}
        pendingMessage={pendingMessage}
        chatError={chatError}
      />

      {webglError && (
        <div className="webgl-error">
          <strong>Sem 3D neste navegador</strong>
          <p>{webglError} Você ainda pode usar o painel, mas a cena do Prof. Byte não aparece.</p>
        </div>
      )}
    </div>
  );
}
