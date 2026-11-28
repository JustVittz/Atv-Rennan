import { clamp, normalize } from './util';

export type Importance = 'essencial' | 'importante' | 'recomendado';

export interface SectionItem {
  key: string;
  label: string;
  found: boolean;
  weight: number;
  importance: Importance;
  note: string;
}

export interface StructureItem {
  label: string;
  ok: boolean;
  note: string;
}

export interface ContactInfo {
  email: string | null;
  phone: string | null;
  linkedin: string | null;
  location: boolean;
}

export interface AnalysisStats {
  words: number;
  characters: number;
  bullets: number;
  dateRanges: number;
  quantified: number;
  pages: number;
}

export interface Suggestion {
  title: string;
  body: string;
}

export interface ResumeAnalysis {
  score: number;
  band: string;
  headline: string;
  summary: string;
  sections: SectionItem[];
  structure: StructureItem[];
  contact: ContactInfo;
  strengths: string[];
  improvements: string[];
  keywords: string[];
  stats: AnalysisStats;
  suggestions: Suggestion[];
}

export type Assessment =
  | { verdict: 'aprovado'; analysis: ResumeAnalysis }
  | { verdict: 'recusado'; reason: string; detail: string };

const PATTERNS: Record<string, RegExp> = {
  contato: /\b(contato|dados pessoais|informacoes pessoais|contact)\b/,
  objetivo: /\b(objetivo|resumo profissional|perfil profissional|sobre mim|resumo|summary|profile)\b/,
  experiencia:
    /\b(experiencia profissional|experiencias profissionais|experiencia|historico profissional|trajetoria profissional)\b/,
  formacao:
    /\b(formacao academica|formacao|educacao|escolaridade|education|graduacao)\b/,
  habilidades:
    /\b(habilidades|competencias|skills|conhecimentos tecnicos|tecnologias|ferramentas)\b/,
  idiomas: /\b(idiomas|linguas|languages|ingles|espanhol)\b/,
  projetos: /\b(projetos|portfolio|portifolio|projects)\b/,
  cursos: /\b(cursos|certificacoes|certificados|qualificacoes|capacitacoes)\b/,
  realizacoes: /\b(realizacoes|conquistas|resultados|achievements)\b/,
};

const CV_KEYWORDS = [
  'curriculo',
  'experiencia',
  'formacao',
  'habilidade',
  'competencia',
  'objetivo',
  'empresa',
  'cargo',
  'estagio',
  'faculdade',
  'graduacao',
  'pos-graduacao',
  'mba',
  'certificacao',
  'idioma',
  'ingles',
  'linkedin',
  'projeto',
  'cliente',
  'equipe',
  'gestao',
  'resultado',
  'contratacao',
  'recrutamento',
  'gestor',
  'analista',
  'assistente',
  'coordenador',
  'gerente',
  'desenvolvedor',
  'vaga',
  'profissional',
  'competencias',
];

const NEGATIVE = [
  'ingredientes',
  'modo de preparo',
  'receita de',
  'nota fiscal',
  'cnpj',
  'contrato de locacao',
  'termos e condicoes',
  'abstract',
  'palavras-chave',
  'referencias bibliograficas',
  'issn',
  'doi:',
  'ata da reuniao',
  'boleto',
  'extrato bancario',
];

const ACTION_VERBS = [
  'gerenciei',
  'liderei',
  'desenvolvi',
  'implementei',
  'reduzi',
  'aumentei',
  'criei',
  'coordenei',
  'otimizei',
  'negociei',
  'treinei',
  'automatizei',
  'entreguei',
  'alcancei',
  'melhorei',
  'organizei',
  'conduzi',
  'analisei',
  'projetei',
  'responsavel por',
  'implantei',
  'reestruturei',
];

const IMPORTANCE_LABEL: Record<Importance, string> = {
  essencial: 'Essencial',
  importante: 'Importante',
  recomendado: 'Recomendado',
};

const importanceOf = (weight: number): Importance =>
  weight >= 8 ? 'essencial' : weight >= 5 ? 'importante' : 'recomendado';

function section(
  key: string,
  label: string,
  weight: number,
  found: boolean,
  note: string,
): SectionItem {
  const importance = importanceOf(weight);
  return {
    key,
    label,
    found,
    weight,
    importance,
    note: found ? note : `Ausente — ${IMPORTANCE_LABEL[importance].toLowerCase()} em um currículo.`,
  };
}

interface Signals {
  email: string | null;
  phone: string | null;
  linkedin: string | null;
  location: boolean;
  words: number;
  characters: number;
  bullets: number;
  dateRanges: number;
  quantified: number;
  actionVerbs: number;
  found: Record<string, boolean>;
  headerLines: number;
  keywordHits: string[];
  negatives: string[];
  years: number[];
  recentYearTop: boolean;
  contactInTop: boolean;
}

function collectSignals(raw: string): Signals {
  const norm = normalize(raw);
  const lines = norm.split('\n').map((l) => l.trim()).filter(Boolean);
  const words = norm.split(/\s+/).filter(Boolean).length;

  const email = raw.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i)?.[0] ?? null;
  const phone =
    raw.match(/(?:\+?55[\s-]?)?(?:\(?\d{2}\)?[\s-]?)?9?\d{4}[\s-]?\d{4}/)?.[0] ?? null;
  const linkedin = raw.match(/(?:linkedin\.com\/|linkedin\.com\/in\/)[a-z0-9\-_/%.]+/i)?.[0] ?? null;
  const location = /,\s?[A-Z]{2}\b/.test(raw) || /\b(cidade|localizacao|endereco|remoto|hibrido)\b/.test(norm);

  const bullets = lines.filter((line) => /^([-–—•*·▪◦]|\d{1,2}[.)])\s+/.test(line)).length;
  const dateRanges =
    (raw.match(/\b(19|20)\d{2}\s*[-–—a]\s*((19|20)\d{2}|atual|presente|o momento|hoje)\b/gi) ?? [])
      .length +
    (raw.match(/\b(0?[1-9]|1[0-2])\/(19|20)\d{2}\b/g) ?? []).length;

  const quantified = (
    raw.match(
      /\d+\s?%|\br\$\s?[\d.,]+|\b\d+\s?(mil|milhão|milhões|milhoes|k)\b|\b\d{2,}\s?(clientes|pessoas|projetos|colaboradores|horas|usuários|usuarios|contas|lojas|alunos)/gi,
    ) ?? []
  ).length;

  const actionVerbs = ACTION_VERBS.filter((verb) => norm.includes(verb)).length;

  const found: Record<string, boolean> = {};
  for (const [key, pattern] of Object.entries(PATTERNS)) {
    found[key] = pattern.test(norm);
  }

  const headerLines = lines.filter((line) => {
    if (line.length > 46) return false;
    return Object.values(PATTERNS).some((pattern) => pattern.test(line));
  }).length;

  const keywordHits = CV_KEYWORDS.filter((keyword) => norm.includes(keyword));
  const negatives = NEGATIVE.filter((term) => norm.includes(term));

  const years = Array.from(raw.matchAll(/\b(19|20)\d{2}\b/g)).map((m) => Number(m[0]));
  const recentYearTop = years.some((year, index) => {
    if (year < new Date().getFullYear() - 2) return false;
    return index <= Math.ceil(years.length * 0.45);
  });
  const topChunk = raw.slice(0, Math.max(500, Math.floor(raw.length * 0.35)));
  const contactInTop =
    /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(topChunk) ||
    /(?:\+?55[\s-]?)?(?:\(?\d{2}\)?[\s-]?)?9?\d{4}[\s-]?\d{4}/.test(topChunk);

  return {
    email,
    phone,
    linkedin,
    location,
    words,
    characters: raw.replace(/\s/g, '').length,
    bullets,
    dateRanges,
    quantified,
    actionVerbs,
    found,
    headerLines,
    keywordHits,
    negatives,
    years,
    recentYearTop,
    contactInTop,
  };
}

export function analyzeResume(rawText: string, fileName: string): Assessment {
  const raw = rawText.replace(/\r/g, '');
  const s = collectSignals(raw);

  const sectionHits = Object.values(s.found).filter(Boolean).length;
  const contactPoints = (s.email ? 3 : 0) + (s.phone ? 2 : 0) + (s.linkedin ? 2 : 0);
  const cvSignals = sectionHits * 2 + contactPoints + Math.min(s.keywordHits.length, 8);

  if (s.words < 80) {
    return {
      verdict: 'recusado',
      reason: 'Isso não parece um currículo.',
      detail: `Li apenas ${s.words} palavra${s.words === 1 ? '' : 's'} em "${fileName}". Um currículo tem seções, experiências e contato — me mande o arquivo certo.`,
    };
  }

  if (s.negatives.length >= 2 && cvSignals < 16) {
    return {
      verdict: 'recusado',
      reason: 'Isso não parece um currículo.',
      detail: `Encontrei marcas de outro tipo de documento (${s.negatives
        .slice(0, 3)
        .join(', ')}). Eu avalio currículos: envie o seu CV em PDF, DOCX ou TXT.`,
    };
  }

  if (cvSignals < 9) {
    return {
      verdict: 'recusado',
      reason: 'Isso não parece um currículo.',
      detail: `O arquivo "${fileName}" não tem as seções que todo currículo carrega (experiência, formação, habilidades e contato). Confira o documento e envie novamente.`,
    };
  }

  const sections: SectionItem[] = [
    section('objetivo', 'Objetivo / resumo profissional', 8, s.found.objetivo, 'Encontrado — ajuda o recrutador a entender seu foco em 3 segundos.'),
    section('experiencia', 'Experiência profissional', 16, s.found.experiencia, 'Encontrado — é o coração da avaliação de qualquer recrutador.'),
    section('formacao', 'Formação acadêmica', 8, s.found.formacao, 'Encontrado — contexto de qualificação.'),
    section('habilidades', 'Habilidades e competências', 8, s.found.habilidades, 'Encontrado — sustenta o match com a vaga.'),
    section('idiomas', 'Idiomas', 5, s.found.idiomas, 'Encontrado — diferencial em muitas vagas.'),
    section('projetos', 'Projetos / portfólio', 5, s.found.projetos, 'Encontrado — prova prática do que você sabe fazer.'),
    section('cursos', 'Cursos e certificações', 6, s.found.cursos, 'Encontrado — mostra atualização constante.'),
  ];

  const totalWeight = sections.reduce((sum, item) => sum + item.weight, 0);
  const earnedSections = sections.reduce((sum, item) => sum + (item.found ? item.weight : 0), 0);

  const contact: ContactInfo = {
    email: s.email,
    phone: s.phone,
    linkedin: s.linkedin,
    location: s.location,
  };

  const contactEarned =
    (s.email ? 6 : 0) + (s.phone ? 4 : 0) + (s.linkedin ? 4 : 0) + (s.location ? 4 : 0);

  const impactEarned =
    (s.quantified >= 2 ? 6 : s.quantified === 1 ? 3 : 0) +
    (s.actionVerbs >= 3 ? 4 : s.actionVerbs >= 1 ? 2 : 0) +
    (s.dateRanges >= 2 ? 4 : s.dateRanges === 1 ? 2 : 0);

  const structure: StructureItem[] = [
    {
      label: 'Contato no topo do documento',
      ok: s.contactInTop,
      note: s.contactInTop
        ? 'E-mail ou telefone aparecem logo no início.'
        : 'O contato não está no topo — o recrutador não deveria precisar procurar.',
    },
    {
      label: 'Títulos de seção reconhecíveis',
      ok: s.headerLines >= 3,
      note: s.headerLines >= 3
        ? `${s.headerLines} títulos de seção identificados pelo leitor.`
        : 'Poucos títulos claros. Use "Experiência", "Formação", "Habilidades".',
    },
    {
      label: 'Tópicos em vez de blocos de texto',
      ok: s.bullets >= 4,
      note: s.bullets >= 4
        ? `${s.bullets} linhas em tópicos — boa leitura diagonal.`
        : 'Quase nenhum tópico. Parágrafos longos são pulados na leitura rápida.',
    },
    {
      label: 'Datas nos cargos e formações',
      ok: s.dateRanges >= 2,
      note: s.dateRanges >= 2
        ? `${s.dateRanges} períodos com data localizados.`
        : 'Faltam períodos claros (mês/ano de entrada e saída).',
    },
    {
      label: 'Extensão adequada (1 a 2 páginas)',
      ok: s.words >= 220 && s.words <= 950,
      note:
        s.words < 220
          ? `Apenas ${s.words} palavras — parece raso demais.`
          : s.words > 950
            ? `${s.words} palavras — provavelmente passa de 2 páginas.`
            : `${s.words} palavras, cerca de ${Math.max(1, Math.round(s.words / 450))} página(s).`,
    },
    {
      label: 'Experiência mais recente no topo',
      ok: s.recentYearTop,
      note: s.recentYearTop
        ? 'A trajetória recente aparece antes da antiga.'
        : 'Não encontrei um ano recente nas primeiras linhas da experiência.',
    },
  ];

  const structureRatio =
    structure.filter((item) => item.ok).length / structure.length;
  const structureEarned = 12 * structureRatio;

  const score = clamp(
    Math.round((earnedSections + contactEarned + impactEarned + structureEarned) * 10) / 10,
    0,
    100,
  );

  const band =
    score >= 85
      ? 'Excelente'
      : score >= 70
        ? 'Bom'
        : score >= 50
          ? 'Regular'
          : 'Precisa melhorar';

  const headline =
    score >= 85
      ? 'Um currículo que abre portas'
      : score >= 70
        ? 'Bom currículo, com ajustes que fazem diferença'
        : score >= 50
          ? 'Base sólida, mas ainda invisível para alguns recrutadores'
          : 'Ainda falta o essencial para competir';

  const missingEssential = sections.filter((item) => !item.found && item.importance === 'essencial');

  const summaryParts = [
    score >= 85
      ? 'As informações que os recrutadores procuram estão aqui, bem organizadas.'
      : score >= 70
        ? 'Você cobre o essencial; o que falta é precisão e prova de resultado.'
        : score >= 50
          ? 'O documento tem base, mas perde pontos em completude e clareza.'
          : 'O currículo está incompleto para uma triagem real.',
    missingEssential.length
      ? `Sem ${missingEssential.map((item) => item.label.toLowerCase()).join(', ')}, a leitura perde força.`
      : 'Todas as seções essenciais foram encontradas.',
    s.quantified >= 2
      ? 'Os números citados dão credibilidade às suas entregas.'
      : 'Faltam números: resultados concretos valem mais do que adjetivos.',
  ];

  const strengths: string[] = [];
  if (s.email && s.phone) strengths.push('Contato completo e fácil de encontrar.');
  if (s.linkedin) strengths.push('Perfil do LinkedIn informado — canal direto para o recrutador.');
  if (s.found.experiencia) strengths.push('Experiência profissional descrita, com histórico do que você já fez.');
  if (s.found.formacao) strengths.push('Formação acadêmica apresentada de forma clara.');
  if (s.found.habilidades) strengths.push('Habilidades listadas, o que facilita o match com a vaga.');
  if (s.found.idiomas) strengths.push('Idiomas declarados — diferencial em processos seletivos.');
  if (s.quantified >= 2) strengths.push('Resultados quantificados: números tornam suas entregas verificáveis.');
  if (s.bullets >= 4) strengths.push('Boa scannability: os tópicos permitem leitura em diagonal.');
  if (s.dateRanges >= 2) strengths.push('Períodos bem datados, sem buracos confusos na trajetória.');
  if (s.words >= 220 && s.words <= 950) strengths.push('Extensão adequada para uma triagem de 30 segundos.');
  if (strengths.length < 3) strengths.push('Documento legível: consegui extrair o texto sem ruído.');

  const improvements: string[] = [];
  if (!s.email) improvements.push('Cadê o e-mail? Sem contato, o recrutador não tem como te chamar.');
  if (!s.phone) improvements.push('Inclua um telefone com DDD — ou deixe claro que o contato é por e-mail/LinkedIn.');
  if (!s.linkedin) improvements.push('Adicione a URL do LinkedIn: é o primeiro lugar que o recrutador abre.');
  if (!s.found.objetivo) improvements.push('Escreva um objetivo de 2 linhas dizendo o cargo e o valor que você entrega.');
  if (!s.found.experiencia) improvements.push('Descreva suas experiências, mesmo que sejam projetos, freelas ou trabalhos voluntários.');
  if (!s.found.habilidades) improvements.push('Liste habilidades técnicas e comportamentais relevantes para a vaga.');
  if (!s.found.formacao) improvements.push('Inclua formação, cursos técnicos ou certificações.');
  if (s.quantified < 2) improvements.push('Troque "responsável por" por resultados com número: quanto, em quanto tempo, com que impacto.');
  if (s.bullets < 4) improvements.push('Quebre os parágrafos em tópicos com verbo de ação no início de cada linha.');
  if (s.dateRanges < 2) improvements.push('Coloque mês/ano em cada cargo e formação, inclusive os atuais ("2023 — atual").');
  if (s.words > 950) improvements.push('Corte o excesso: 1 a 2 páginas bastam para quase todos os níveis.');
  if (s.words < 220) improvements.push('Aprofunde as experiências — faltam detalhes para avaliar seu repertório.');
  if (!s.location) improvements.push('Informe cidade/estado ou disponibilidade para remoto e híbrido.');
  if (!s.found.idiomas) improvements.push('Declare idiomas e nível real de conversação.');
  if (improvements.length === 0) improvements.push('Nenhum ajuste estrutural crítico — refine a personalização para cada vaga.');

  const suggestions: Suggestion[] = [];
  const pushSuggestion = (title: string, body: string) => {
    if (suggestions.length < 5) suggestions.push({ title, body });
  };

  if (!s.found.objetivo) {
    pushSuggestion(
      'Abra com um objetivo cirúrgico',
      'Duas linhas no topo: cargo desejado, área e o principal resultado que você entrega. Exemplo: "Analista de dados com 4 anos em varejo; reduzi o tempo de fechamento mensal em 30% com automação em SQL e Power BI."',
    );
  }
  if (s.quantified < 2) {
    pushSuggestion(
      'Transforme tarefas em resultados',
      'Use a fórmula verbo + métrica + impacto: "Automatizei o relatório de vendas (12 h/mês economizadas)". Recrutadores memorizam números, não adjetivos.',
    );
  }
  if (!s.linkedin) {
    pushSuggestion(
      'Conecte o currículo ao LinkedIn',
      'Cole o link no cabeçalho, com o mesmo título e as mesmas datas do currículo. Divergência entre os dois é um dos motivos mais comuns de descarte silencioso.',
    );
  }
  if (s.bullets < 4) {
    pushSuggestion(
      'Deixe o documento escaneável',
      'No máximo 2 linhas por tópico, começando por verbo de ação. O recrutador lê na diagonal: o que não é encontrado rápido não existe.',
    );
  }
  if (s.words > 950) {
    pushSuggestion(
      'Corte o que não sustenta a vaga',
      'Mantenha apenas as experiências dos últimos 10 anos e detalhe somente o que conversa com a vaga. Currículo não é autobiografia: é argumento.',
    );
  }
  if (s.found.habilidades && !s.found.projetos) {
    pushSuggestion(
      'Prove a habilidade com um projeto',
      'Uma linha de portfólio ou projeto prático vale mais que uma lista de tecnologias. Inclua link do repositório, estudo de caso ou resultado.',
    );
  }
  pushSuggestion(
    'Personalize por vaga',
    'Espelhe 4 ou 5 termos exatos do anúncio (ATS compara palavras, não intenções). Uma versão por vaga rende mais que a mesma versão para todas.',
  );

  const keywords = Array.from(
    new Set([
      ...s.keywordHits.slice(0, 10),
      ...(s.quantified >= 2 ? ['resultados'] : []),
      ...(s.found.habilidades ? ['competências'] : []),
    ]),
  ).slice(0, 12);

  const analysis: ResumeAnalysis = {
    score,
    band,
    headline,
    summary: summaryParts.join(' '),
    sections,
    structure,
    contact,
    strengths: strengths.slice(0, 6),
    improvements: improvements.slice(0, 8),
    keywords,
    stats: {
      words: s.words,
      characters: s.characters,
      bullets: s.bullets,
      dateRanges: s.dateRanges,
      quantified: s.quantified,
      pages: Math.max(1, Math.round(s.words / 450)),
    },
    suggestions,
  };

  // Sanity: total section weight is 56, contact 18, impact 14, structure 12.
  void totalWeight;
  return { verdict: 'aprovado', analysis };
}

export const importanceLabel = (importance: Importance) => IMPORTANCE_LABEL[importance];
