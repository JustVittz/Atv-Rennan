const MAX_RESPONSE_BYTES = 128 * 1024;

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function invalidModelOutput() {
  return new ApiError(502, 'O modelo devolveu uma resposta inválida. Tente novamente.');
}

function modelEndpoint(baseUrl) {
  try {
    const url = new URL(baseUrl);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error('URL inválida');
    }
    url.pathname = `${url.pathname.replace(/\/+$/, '')}/chat/completions`;
    return url;
  } catch {
    throw new ApiError(503, 'Configure LLM_BASE_URL com a URL da API do modelo.');
  }
}

async function readResponse(response) {
  if (!response.body) throw invalidModelOutput();

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw invalidModelOutput();
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }

  try {
    return JSON.parse(text + decoder.decode());
  } catch {
    throw invalidModelOutput();
  }
}

export function createModelClient(env) {
  const apiKey = env.LLM_API_KEY?.trim();
  const baseUrl = env.LLM_BASE_URL?.trim() || 'http://localhost:20128/v1';
  const model = env.LLM_MODEL?.trim() || 'fast-read';
  const timeout = Number(env.LLM_TIMEOUT_MS || 90_000);

  return async function complete(messages, { json = false, maxTokens, signal }) {
    if (!apiKey) throw new ApiError(503, 'Configure LLM_API_KEY no servidor para usar a IA.');
    if (!Number.isInteger(timeout) || timeout < 1 || timeout > 300_000) {
      throw new ApiError(503, 'Configure LLM_TIMEOUT_MS entre 1 e 300000 milissegundos.');
    }

    const endpoint = modelEndpoint(baseUrl);
    const timeoutSignal = AbortSignal.timeout(timeout);
    const upstreamSignal = AbortSignal.any([signal, timeoutSignal]);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages,
          stream: false,
          max_tokens: maxTokens,
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
        redirect: 'error',
        signal: upstreamSignal,
      });

      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 401 || response.status === 403) {
          throw new ApiError(503, 'A API do modelo recusou a autenticação. Verifique LLM_API_KEY.');
        }
        if (response.status === 429) {
          throw new ApiError(503, 'O modelo está ocupado. Aguarde um instante e tente novamente.');
        }
        throw new ApiError(502, 'A API do modelo não conseguiu atender à solicitação.');
      }

      const payload = await readResponse(response);
      const choice = payload?.choices?.[0];
      const content = choice?.message?.content;
      if (typeof content !== 'string' || !content.trim() || choice.finish_reason === 'length') {
        throw invalidModelOutput();
      }
      return content.trim();
    } catch (error) {
      if (signal.aborted) throw error;
      if (timeoutSignal.aborted) {
        throw new ApiError(504, 'O modelo demorou para responder. Tente novamente.');
      }
      if (error instanceof ApiError) throw error;
      throw new ApiError(503, 'Não foi possível conectar à API do modelo. Verifique se ela está em execução.');
    }
  };
}
