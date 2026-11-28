import { useEffect, useRef, useState } from 'react';

interface SpeechBubbleProps {
  text: string;
  onDone?: () => void;
  onDismiss?: () => void;
}

export function SpeechBubble({ text, onDone, onDismiss }: SpeechBubbleProps) {
  const [shown, setShown] = useState('');
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    setShown('');
    let index = 0;
    const id = window.setInterval(() => {
      index += 2;
      setShown(text.slice(0, index));
      if (index >= text.length) {
        window.clearInterval(id);
        doneRef.current?.();
      }
    }, 18);
    return () => window.clearInterval(id);
  }, [text]);

  return (
    <button
      type="button"
      className="bubble"
      onClick={onDismiss}
      aria-label={`Fechar o balão: ${text}`}
    >
      <span className="bubble-inner">
        <span className="bubble-row">
          <span className="bubble-dot" />
          <span className="bubble-text">{shown}</span>
        </span>
        <span className="bubble-close">clique no balão para fechar</span>
      </span>
      <span className="bubble-tail" />
    </button>
  );
}
