import type { Assessment, ResumeAnalysis } from './analyze';
import { analyzeResumeLocally } from './heuristicAnalysis';

export const MAX_CHAT_MESSAGE_LENGTH = 600;
export const MAX_RESUME_GENERATION_LENGTH = 24_000;

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatContext {
  text: string;
  analysis: Pick<ResumeAnalysis, 'score' | 'summary' | 'improvements'>;
}

export interface ResumeProfile {
  name: string;
  email?: string;
  phone?: string;
  location?: string;
  links?: string;
  summary?: string;
  experience?: string;
  education?: string;
  skills?: string;
  projects?: string;
  certifications?: string;
  languages?: string;
}

export type ResumeSource =
  | { kind: 'resume'; text: string }
  | { kind: 'manual'; profile: ResumeProfile };

export interface ResumeFitItem {
  requirement: string;
  status: 'supported' | 'partial' | 'unverified' | 'condition';
  evidence?: string;
  note?: string;
}

export interface ResumeFit {
  target: string;
  items: ResumeFitItem[];
}

export interface GeneratedResume {
  resume: { text: string };
  matchedKeywords: string[];
  missingKeywords: string[];
  fit?: ResumeFit;
}

class ApiRequestError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

async function postJson<T>(path: string, body: object, signal: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch {
    signal.throwIfAborted();
    throw new ApiRequestError('Não consegui conectar ao servidor do Prof. Byte. Tente novamente.');
  }

  const payload = (await response.json().catch(() => null)) as (T & { error?: unknown }) | null;
  signal.throwIfAborted();
  if (!response.ok || !payload) {
    throw new ApiRequestError(
      typeof payload?.error === 'string' && payload.error.trim()
        ? payload.error
        : 'O servidor do Prof. Byte não respondeu como esperado. Tente novamente.',
      response.ok ? undefined : response.status,
    );
  }
  return payload;
}

export async function requestAnalysis(text: string, fileName: string, pages: number | null, signal: AbortSignal) {
  try {
    const result = await postJson<Assessment>('/api/analyze', { text, pages }, signal);
    if (result.verdict === 'aprovado' && result.analysis?.source === 'ai') return result;
    if (result.verdict === 'recusado' && typeof result.reason === 'string' && result.reason.trim()) {
      return result;
    }
    throw new ApiRequestError('O servidor do Prof. Byte não retornou uma análise válida.', 502);
  } catch (error) {
    signal.throwIfAborted();
    if (!(error instanceof ApiRequestError)) throw error;
    const { status } = error;
    if (status !== undefined && status !== 404 && status !== 429 && status < 500) throw error;
    return analyzeResumeLocally(text, fileName, pages);
  }
}

export async function requestReply(
  messages: ConversationMessage[],
  context: ChatContext | undefined,
  signal: AbortSignal,
) {
  // A janela começa com o usuário e inclui a pergunta atual, preservando pares completos.
  const recent = messages.slice(-15).map(({ role, content }) => ({ role, content }));
  const { reply } = await postJson<{ reply: string }>('/api/chat', { messages: recent, context }, signal);
  if (typeof reply !== 'string' || !reply.trim()) {
    throw new Error('O Prof. Byte não retornou uma resposta válida. Tente novamente.');
  }
  return reply;
}

function isKeywordList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((keyword) => typeof keyword === 'string' && keyword.trim());
}

function cleanText(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeFit(value: unknown): ResumeFit | undefined {
  if (!value || typeof value !== 'object' || !('target' in value) || !('items' in value)) return;
  const target = cleanText(value.target);
  if (!target || !Array.isArray(value.items)) return;

  const items: ResumeFitItem[] = [];
  for (const entry of value.items as unknown[]) {
    if (!entry || typeof entry !== 'object' || !('requirement' in entry) || !('status' in entry)) continue;
    const requirement = cleanText(entry.requirement);
    const { status } = entry;
    if (!requirement || (
      status !== 'supported' && status !== 'partial' && status !== 'unverified' && status !== 'condition'
    )) continue;

    const evidence = 'evidence' in entry ? cleanText(entry.evidence) : '';
    const note = 'note' in entry ? cleanText(entry.note) : '';
    items.push({ requirement, status, ...(evidence && { evidence }), ...(note && { note }) });
  }
  if (value.items.length && !items.length) return;
  return { target, items };
}

export async function requestGeneratedResume(
  jobDescription: string,
  source: ResumeSource,
  signal: AbortSignal,
): Promise<GeneratedResume> {
  const result = await postJson<Omit<GeneratedResume, 'fit'> & { fit?: unknown }>(
    '/api/generate-resume', { jobDescription, source }, signal,
  );
  if (
    typeof result.resume?.text !== 'string' || !result.resume.text.trim() ||
    !isKeywordList(result.matchedKeywords) || !isKeywordList(result.missingKeywords)
  ) {
    throw new Error('O servidor do Prof. Byte não retornou um currículo válido. Tente gerar novamente.');
  }
  const { fit: rawFit, ...generated } = result;
  const fit = normalizeFit(rawFit);
  return fit ? { ...generated, fit } : generated;
}
