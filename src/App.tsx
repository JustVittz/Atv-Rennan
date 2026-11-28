import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlPanel, type ChatMessage, type TabKey } from './components/ControlPanel';
import { RobotIcon } from './components/Icons';
import { SpeechBubble } from './components/SpeechBubble';
import { analyzeResume, type ResumeAnalysis } from './lib/analyze';
import { answerMessage, classifyMessage } from './lib/chat';
import { extractText } from './lib/extract';
import { addHistory, loadHistory, removeHistory, type HistoryEntry } from './lib/store';
import type { Tip } from './lib/tips';
import { sleep, uid } from './lib/util';
import { RobotScene, type RobotMode } from './three/RobotScene';

const score = (value: number) => value.toFixed(1).replace('.', ',');

export default function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const bubbleLayerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<RobotScene | null>(null);
  const flow = useRef(0);
  const chatFlow = useRef(0);
  const bubbleDone = useRef<(() => void) | undefined>(undefined);
  const uploadStrikesRef = useRef(0);
  const chatStrikesRef = useRef(0);
  const busyRef = useRef(false);

  const [mode, setMode] = useState<RobotMode>('typing');
  const [tab, setTab] = useState<TabKey | null>(null);
  const [invited, setInvited] = useState(false);
  const [bubble, setBubble] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('');
  const [uploadStrikes, setUploadStrikes] = useState(0);
  const [chatStrikes, setChatStrikes] = useState(0);
  const [result, setResult] = useState<ResumeAnalysis | null>(null);
  const [resultFile, setResultFile] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [tipsLocked, setTipsLocked] = useState(false);
  const [activeTip, setActiveTip] = useState<string | null>(null);
  const [chatThinking, setChatThinking] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const alive = (id: number) => flow.current === id;

  // O balão só sai da tela quando o usuário clica nele.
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

  const setChatWarnings = (value: number) => {
    chatStrikesRef.current = value;
    setChatStrikes(value);
  };

  const setBusyState = (value: boolean, label = '') => {
    busyRef.current = value;
    setBusy(value);
    setBusyLabel(label);
  };

  const rejectRobot = async (kind: 'uploads' | 'chat') => {
    const id = ++flow.current;
    setTab(null);
    setMode('sad');
    setBusyState(false);
    setUploads(0);
    setChatWarnings(0);
    chatFlow.current += 1;
    setChatThinking(false);
    say(
      kind === 'uploads'
        ? 'Sinceramente? Eu estou aqui para avaliar currículos e você está desperdiçando o meu tempo. Quatro arquivos errados. Volto ao meu trabalho.'
        : 'Já avisei: aqui só se fala de currículo. Quatro mensagens fora do tema é falta de respeito com o meu tempo. Volto ao trabalho.',
      {},
    );
    await sleep(4600);
    if (!alive(id)) return;
    setMode('typing');
    setInvited(false);
    setResult(null);
    setResultFile(null);
  };

  const invalidUpload = (detail: string) => {
    const next = uploadStrikesRef.current + 1;
    setUploads(next);
    setMode('attentive');
    if (next >= 4) {
      void rejectRobot('uploads');
      return;
    }
    say(detail, {});
  };

  const handleFile = async (file: File) => {
    if (busyRef.current) return;
    const id = ++flow.current;
    setBusyState(true, 'Lendo o arquivo…');
    setMode('attentive');

    const extracted = await extractText(file);
    if (!alive(id)) return;

    if (!extracted.ok) {
      setBusyState(false);
      invalidUpload(extracted.reason);
      return;
    }

    const assessment = analyzeResume(extracted.text, file.name);
    if (assessment.verdict === 'recusado') {
      setBusyState(false);
      invalidUpload(`${assessment.reason} ${assessment.detail}`);
      return;
    }

    setUploads(0);
    setResult(null);
    setResultFile(null);
    setTab(null);
    setMode('printing');
    setBusyState(true, 'Imprimindo o currículo…');
    say('Currículo recebido. Vou imprimir para ler com calma.', {});

    await sleep(2500);
    if (!alive(id)) return;

    setMode('reading');
    setBusyState(true, 'Lendo e avaliando o documento…');

    await sleep(2900);
    if (!alive(id)) return;

    setMode('analyzing');
    setBusyState(true, 'Calculando a nota e montando o relatório…');
    say('Hmm… deixa eu cruzar as informações e calcular.', {});

    await sleep(2700);
    if (!alive(id)) return;

    const entry: HistoryEntry = {
      id: uid(),
      fileName: file.name,
      createdAt: new Date().toISOString(),
      score: assessment.analysis.score,
      band: assessment.analysis.band,
      headline: assessment.analysis.headline,
      analysis: assessment.analysis,
    };

    setHistory(addHistory(entry));
    setResult(assessment.analysis);
    setResultFile(file.name);
    setMode('attentive');
    setTab('carregar');
    setBusyState(false);
    say(
      `Pronto. Sua nota ficou em ${score(assessment.analysis.score)} de 100 — ${assessment.analysis.band.toLowerCase()}. O relatório está aberto aí do seu lado.`,
      {},
    );
  };

  const callRobot = async () => {
    const id = ++flow.current;
    setInvited(true);
    setTab(null);
    setResult(null);
    setResultFile(null);
    setMode('notice');

    await sleep(760);
    if (!alive(id)) return;

    setMode('greet');
    say('Oi! Que bom te ver por aqui. Eu sou o Prof. Byte — vamos dar uma olhada no seu currículo?', {
    });

    await sleep(1900);
    if (!alive(id)) return;

    setMode('attentive');
    setTab('carregar');
  };

  const exitRobot = async () => {
    const id = ++flow.current;
    chatFlow.current += 1;
    setChatThinking(false);
    setTab(null);
    setActiveTip(null);
    setTipsLocked(false);
    setMode('goodbye');
    say('Foi um prazer. Cuide bem do seu currículo — e volte quando quiser conversar.', {
    });

    await sleep(2400);
    if (!alive(id)) return;

    setMode('typing');
    setInvited(false);
    setUploads(0);
    setChatWarnings(0);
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

  const handleSend = (text: string) => {
    const classified = classifyMessage(text);
    const reply = answerMessage(text, classified.onTopic);
    const turn = ++chatFlow.current;

    setChat((previous) => [...previous, { id: uid(), role: 'user', text }]);
    setChatThinking(true);
    setMode('attentive');

    // Ele "pensa", digita e só então responde — em balão, como se estivesse falando.
    const delay =
      900 + Math.min(1800, text.length * 24) + Math.min(2400, reply.text.length * 7);

    window.setTimeout(() => {
      if (chatFlow.current !== turn) return;
      setChatThinking(false);
      setChat((previous) => [
        ...previous,
        { id: uid(), role: 'bot', text: reply.text, flagged: reply.offTopic },
      ]);
      say(reply.text);

      if (!reply.offTopic) {
        setChatWarnings(0);
        setMode('attentive');
        return;
      }

      setMode('sad');
      const next = chatStrikesRef.current + 1;
      setChatWarnings(next);
      if (next >= 4) {
        void rejectRobot('chat');
        return;
      }

      window.setTimeout(() => {
        if (chatFlow.current === turn) setMode('attentive');
      }, 2200);
    }, delay);
  };

  const handleRemoveHistory = (id: string) => {
    setHistory(removeHistory(id));
  };

  const handleTab = (nextTab: TabKey) => {
    setTab(nextTab);
    setMode('attentive');
    setActiveTip(null);
    setTipsLocked(false);
  };

  const showIntro = !invited && !busy;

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
            <li>Nota e análise de 0,0 a 100,0</li>
            <li>Informações essenciais e estrutura</li>
            <li>Dicas e histórico no seu navegador</li>
          </ul>
        </div>
      )}

      <div className="bubble-layer" ref={bubbleLayerRef}>
        {bubble && (
          <SpeechBubble key={bubble.id} text={bubble.text} onDismiss={dismissBubble} />
        )}
      </div>

      {busy && (
        <div className="status-card" role="status" aria-live="polite">
          <span className="spinner" />
          {busyLabel}
        </div>
      )}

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
        busy={busy}
        onFile={(file) => void handleFile(file)}
        uploadStrikes={uploadStrikes}
        result={result}
        resultFile={resultFile}
        onClearResult={() => {
          setResult(null);
          setResultFile(null);
          setMode('attentive');
        }}
        history={history}
        onRemoveHistory={handleRemoveHistory}
        onTip={handleTip}
        tipsLocked={tipsLocked}
        activeTip={activeTip}
        chat={chat}
        onSend={handleSend}
        chatStrikes={chatStrikes}
        chatThinking={chatThinking}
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
