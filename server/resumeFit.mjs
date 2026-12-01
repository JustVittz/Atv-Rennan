import { isRecord, isText } from './validate.mjs';

const STATUS = new Set(['supported', 'partial', 'unverified', 'condition']);
const WORD_CHARACTER = /[\p{L}\p{N}_+#]/u;
const MAX_EVIDENCE_LENGTH = 480;

export const resumeFitPrompt = `Acrescente ao mesmo JSON a chave fit com {"target":"título da vaga","items":[{"jobQuote":"trecho literal da vaga","status":"partial","evidence":"trecho literal do perfil"}]}.
Copie em target o título da vaga como aparece no anúncio. Liste até 10 pontos distintos e relevantes, com um jobQuote literal e autossuficiente para cada ponto. Agrupe alternativas de um mesmo requisito, como modalidades de graduação aceitas. Evite repetir um termo isolado de um requisito já listado.
Classifique cada ponto em supported (há evidência do requisito completo), partial (há evidência só de parte), unverified (o requisito não foi demonstrado) ou condition (condição oferecida pela vaga ou a confirmar pelo candidato, como local de trabalho, regime, jornada, turno, remuneração e benefícios).
Compare o significado dos trechos. Formação de tecnólogo pode demonstrar nível superior, mas não comprova bacharelado, matrícula ativa ou uma data se esses dados não constarem. Experiência genérica com relatórios não comprova uma ferramenta específica, e estudo para uma prova não comprova uma certificação obtida.
Quando a vaga pede apenas conhecimento, familiaridade ou uso básico de uma ferramenta, classifique como supported se o perfil descrever uso explícito da mesma ferramenta em uma atividade, projeto ou estudo. Use partial quando o perfil deixar de demonstrar o nível, o tempo, a ferramenta exata ou outra parte exigida.
Para supported ou partial, copie em evidence um trecho literal do perfil, incluindo as frases adjacentes necessárias para manter o significado e as ressalvas. Em unverified, só forneça evidence se houver uma ressalva explícita relevante. Em condition, omita evidence. Evite dados de contato, endereço pessoal ou inferências sobre o candidato. Preserve o sentido do texto de origem e não atribua nota nem probabilidade de aprovação.`;

function compact(text) {
  return text.replace(/\s+/gu, ' ').trim();
}

function folded(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function indexLines(value) {
  const lines = [];
  let text = '';

  for (const rawLine of value.split(/\r\n?|[\n\f\u2028\u2029]/u)) {
    const line = compact(rawLine);
    if (!line) continue;
    if (text) text += ' ';
    const start = text.length;
    text += line;
    lines.push({ text: line, start, end: text.length });
  }

  return { text, lines };
}

function findQuote(source, value, limit) {
  if (!isText(value, limit)) return;
  const quote = compact(value);
  let start = source.indexOf(quote);

  while (start !== -1) {
    const end = start + quote.length;
    const startsInsideWord = WORD_CHARACTER.test(quote[0]) && WORD_CHARACTER.test(source[start - 1] ?? '');
    const endsInsideWord = WORD_CHARACTER.test(quote.at(-1)) && WORD_CHARACTER.test(source[end] ?? '');
    if (!startsInsideWord && !endsInsideWord) return { quote, start, end };
    start = source.indexOf(quote, start + 1);
  }
}

function requirementStyle(text) {
  return folded(text).replace(/^[-–—•*]\s+/u, '').replace(/^(?:requisito|diferencial)\s*:\s*/u, '');
}

function asksForQualification(value) {
  return /^(?:(?:ter|possuir|demonstrar|comprovar|apresentar)\s+)?(?:experiencia|vivencia|conhecimento|dominio|habilidade|pratica|certificacao)\b/u.test(value)
    || /^(?:atuacao|trabalho)\s+(?:previ[oa]|anterior)\b/u.test(value);
}

function isWorkingCondition(value) {
  return /^(?:(?:trabalho|atuacao)\s+(?:em\s+)?)?(?:regime|modelo|formato|modalidade)(?:\s*[:–-]\s*|\s+)(?:(?:de\s+)?(?:trabalho|contratacao)(?:\s*[:–-]\s*|\s+))?(?:hibrid[oa]|presencial|remot[oa]|home office|clt|pj)\b/u.test(value)
    || /\b(?:jornada|carga horaria|horario de trabalho|escala de trabalho|turno de trabalho|local de trabalho|remuneracao|salario|bolsa[- ]auxilio|vale[- ]transporte|vale[- ]refeicao|vale[- ]alimentacao)\b/u.test(value)
    || /\b(?:\d+\s*(?:h(?:oras?)?)\s*(?:por dia|diarias|semanais|por semana)|\d+\s+dias?\s+(?:presencia(?:l|is)|em casa|remotos?|de home office)|de segunda a sexta)\b/u.test(value)
    || /^(?:escala(?:\s*:\s*|\s+)\d{1,2}\s*[x×]\s*\d{1,2}\b|\d{1,2}\s*[x×]\s*\d{1,2}[.!]?$)/u.test(value)
    || /^(?:presencial|hibrid[oa]|remot[oa]|home office)\s+em\s+\S/u.test(value)
    || /^(?:estagio remunerado|hibrid[oa]|presencial|remot[oa]|home office)[.!]?$/u.test(value);
}

function hasExplicitNegation(text) {
  return /\b(?:ainda nao|sem (?:experiencia|certificac(?:ao|oes)|diploma)|nao\s+(?:possuo|tenho|obtid[oa]s?|concluid[oa]s?|obteve|obtive|conclui|possui|concluiu|recebeu|recebi|trabalhei|utilizei|usei|certificad[oa]s?))\b/u.test(folded(text));
}

function describesProgress(text) {
  return /\b(?:em (?:andamento|preparacao|curso)|preparando[- ]se|cursando)\b/u.test(folded(text));
}

function requiresCompletedCredential(requirement) {
  return /\b(?:certificac(?:ao|oes)|certificad[oa]s?|certifi(?:ed|cation)|diploma|formad[oa]s?|concluid[oa]s?)\b/u.test(folded(requirement));
}

function qualificationContext(index, match) {
  const first = index.lines.findIndex((line) => line.end > match.start);
  const last = index.lines.findIndex((line) => line.end >= match.end);
  const firstLine = index.lines[first];
  const lastLine = index.lines[last];
  const prefix = firstLine.text.slice(0, match.start - firstLine.start);
  const suffix = lastLine.text.slice(match.end - lastLine.start);
  const precedingBoundary = [...prefix.matchAll(/[.!?](?=\s)/gu)].at(-1)?.index;
  const followingBoundary = suffix.search(/[.!?](?=\s|$)/u);
  const start = precedingBoundary === undefined ? firstLine.start : firstLine.start + precedingBoundary + 1;
  const end = followingBoundary === -1 ? lastLine.end : match.end + followingBoundary + 1;
  const relevant = [index.text.slice(start, end).trim()];
  const before = index.lines[first - 1]?.text ?? '';
  const after = index.lines[last + 1]?.text ?? '';

  if (before.endsWith(':') && (hasExplicitNegation(before) || describesProgress(before))) relevant.unshift(before);
  if (!after.endsWith(':') && /^(?:[([]\s*)?(?:ainda nao|nao (?:obtid|concluid)|em (?:andamento|preparacao|curso))/u.test(folded(after))) {
    relevant.push(after);
  }

  return relevant.join('\n');
}

function moreSpecificRequirement(requirement, evidence) {
  const job = folded(requirement);
  const profile = folded(evidence);
  const bachelor = /\bbacharel(?:ado)?\b/u;
  const technologist = /\b(?:tecnolog[oa]|(?:curso|graduacao)(?: superior)? tecnologic[oa]|tecnologia em)\b/u;

  if (bachelor.test(job) && !technologist.test(job) && technologist.test(profile) && !bachelor.test(profile)) {
    return 'O perfil indica outra modalidade de graduação.';
  }
  if (!/\b(?:previsao|prevista|conclusao|formatura)\b/u.test(job)) return;
  const jobYears = (job.match(/\b20\d{2}\b/gu) ?? []).map(Number);
  if (!jobYears.length) return;
  const profileYears = (profile.match(/\b20\d{2}\b/gu) ?? []).map(Number);
  if (!profileYears.length) return 'Confira se a data prevista consta no perfil e corresponde à faixa da vaga.';

  const from = Math.min(...jobYears);
  const to = Math.max(...jobYears);
  if (profileYears.some((year) => year >= from && year <= to)) return;
  if (from < to) return 'Os anos citados no trecho ficam fora da faixa da vaga. Confira a data de conclusão.';

  const exactYear = /\b(?:previsao de conclusao|conclusao|formatura)(?: (?:prevista|estimada|do curso))*\s*(?:[:–-]|(?:para|em|no ano de)\b)?\s*(?:(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+de\s+|\/))?\b20\d{2}\b/u.test(job);
  const openDate = /\b(?:ate|a partir|ou antes|ou depois|ou posteriormente)\b/u.test(job);
  if (exactYear && !openDate) return 'O trecho cita ano diferente do solicitado. Confira a data de conclusão.';
}

function hasContactDetails(text) {
  return /\b\S+@\S+\.\S+|\b(?:telefone|whatsapp|celular)\s*:\s*[+\d(]/iu.test(text);
}

function parseItem(item, job, profile, draft) {
  if (!isRecord(item) || !STATUS.has(item.status)) return;
  const requirement = findQuote(job, item.jobQuote, 320)?.quote;
  if (!requirement || requirement.length < 3) return;

  const requirementText = requirementStyle(requirement);
  if (!asksForQualification(requirementText) && (item.status === 'condition' || isWorkingCondition(requirementText))) {
    return { requirement, status: 'condition' };
  }

  const match = findQuote(profile.text, item.evidence, 360);
  if (!match || hasContactDetails(match.quote)) return { requirement, status: 'unverified' };

  const context = qualificationContext(profile, match);
  const hasNegation = hasExplicitNegation(context);
  const progress = describesProgress(context);
  const requiresCompletion = requiresCompletedCredential(requirement);
  const hasCaveat = hasNegation || (requiresCompletion && progress);
  let status = item.status === 'condition' ? 'unverified' : item.status;
  if (status === 'unverified' && !hasCaveat) return { requirement, status };
  const evidence = context.length <= MAX_EVIDENCE_LENGTH && !hasContactDetails(context)
    ? context
    : match.quote;
  let note;

  if (hasCaveat) {
    if (status === 'supported') status = progress ? 'partial' : 'unverified';
    note = 'O trecho inclui uma ressalva que afeta a comprovação do requisito.';
  } else if (status === 'supported' || status === 'partial') {
    note = moreSpecificRequirement(requirement, context);
    if (note && status === 'supported') status = 'partial';
    if (!note && !findQuote(draft, match.quote, 360)) {
      note = 'A evidência vem do perfil enviado. Confira se ela deve entrar no currículo.';
    }
  }

  return { requirement, status, evidence, ...(note ? { note } : {}) };
}

export function parseResumeFit(value, { jobDescription, sourceText, resume }) {
  if (!isRecord(value) || !Array.isArray(value.items)) return;
  const job = compact(jobDescription);
  const profile = indexLines(sourceText);
  const draft = compact(resume ?? '');
  const target = findQuote(job, value.target, 160)?.quote ?? 'Vaga informada';
  const items = [];
  const seen = new Set();

  for (const entry of value.items.slice(0, 16)) {
    const item = parseItem(entry, job, profile, draft);
    if (!item) continue;
    const key = folded(item.requirement).replace(/[.!?;:]+$/u, '');
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(item);
    if (items.length === 10) break;
  }

  if (items.length) return { target, items };
}
