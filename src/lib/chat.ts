import { normalize } from './util';

const TOPIC_STRONG = [
  'curriculo',
  'curriculum',
  'cv ',
  ' cv',
  'resume',
  'vaga',
  'vagas',
  'emprego',
  'entrevista',
  'recrutador',
  'recrutadora',
  'recrutamento',
  'selecao',
  'carreira',
  'profissional',
  'profissao',
  'experiencia',
  'formacao',
  'faculdade',
  'graduacao',
  'pos-graduacao',
  'mba',
  'estagio',
  'aprendiz',
  'competencia',
  'habilidade',
  'idioma',
  'linkedin',
  'portfolio',
  'portifolio',
  'pretensao salarial',
  'salario',
  'clt',
  'pj ',
  'freelancer',
  'promocao',
  'demissao',
  'contratacao',
  'contratar',
  'ats',
  'carta de apresentacao',
  'certificacao',
  'soft skill',
  'hard skill',
  'gupy',
  'headhunter',
  'recolocacao',
  'primeiro emprego',
  'transicao de carreira',
  'mercado de trabalho',
  'processo seletivo',
  'rh ',
  'analise do curriculo',
  'analisar curriculo',
  'nota do curriculo',
  'secoes',
  'objetivo profissional',
  'resumo profissional',
];

const TOPIC_META = [
  'oi',
  'ola',
  'bom dia',
  'boa tarde',
  'boa noite',
  'tudo bem',
  'obrigado',
  'obrigada',
  'valeu',
  'tchau',
  'ate mais',
  'quem e voce',
  'qual seu nome',
  'o que voce faz',
  'como voce funciona',
  'voce pode me ajudar',
  'me ajuda',
  'prof byte',
  'ajuda',
];

const TOPIC_OFF = [
  'futebol',
  'receita de bolo',
  'filme',
  'serie ',
  'netflix',
  'jogo',
  'game',
  'politica',
  'presidente',
  'eleicao',
  'piada',
  'namoro',
  'relacionamento',
  'previsao do tempo',
  'cotacao',
  'bitcoin',
  'criptomoeda',
  'horoscopo',
  'signo',
  'novela',
  'musica',
  'fofoca',
  'loteria',
  'mega sena',
  'clima',
  'temperatura',
  'fisica quantica',
  'codigo em python',
  'programa em java',
  'traduza',
  'traducao',
  'resuma o texto',
  'escreva um poema',
  'conte uma historia',
  'qual a capital',
  'quanto e ',
  'calculadora',
];

export interface Classified {
  onTopic: boolean;
  reason?: string;
}

/** Casa a palavra inteira (ou o começo de uma flexão curta), sem pegar pedaços de outras palavras. */
function hasTerm(text: string, term: string) {
  const clean = normalize(term).replace(/\s+/g, ' ').trim();
  if (!clean) return false;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}(s|es)?([^a-z0-9]|$)`).test(text);
}

export function classifyMessage(text: string): Classified {
  const norm = normalize(text).replace(/\s+/g, ' ').trim();
  if (norm.length < 3) {
    return { onTopic: false, reason: 'curto' };
  }

  const strongHits = TOPIC_STRONG.filter((term) => hasTerm(norm, term)).length;
  const metaHits = TOPIC_META.filter((term) => hasTerm(norm, term)).length;
  const offHits = TOPIC_OFF.filter((term) => hasTerm(norm, term)).length;

  if (strongHits > 0) return { onTopic: true };
  if (offHits > 0 && metaHits === 0) return { onTopic: false, reason: 'fora' };
  if (metaHits > 0 && offHits === 0) return { onTopic: true };

  // Mensagens sem nenhum termo do universo de currículo são tratadas como fora do tema.
  if (norm.split(' ').length >= 4) return { onTopic: false, reason: 'fora' };
  return { onTopic: false, reason: 'fora' };
}

interface Rule {
  match: string[];
  answer: string;
  alternates?: string[];
  follow?: string;
}

const RULES: Rule[] = [
  {
    match: ['objetivo', 'resumo profissional', 'perfil'],
    answer:
      'O objetivo é a primeira coisa que se lê: diga o cargo que busca e o resultado que entrega, em duas linhas. Nada de "busco crescimento" — isso todo mundo escreve. Prefira algo como "Analista de dados com 4 anos em varejo; reduzi o fechamento mensal em 30%".',
    follow: 'Se quiser, posso dizer como o seu objetivo está hoje: é só enviar o currículo em Carregar currículo.',
  },
  {
    match: ['experiencia', 'historico', 'trabalhei', 'cargo'],
    answer:
      'Em experiência, cada linha começa com verbo de ação e termina com impacto. Estrutura: verbo + o que fez + ferramenta + resultado. Exemplo: "Reestruturei o onboarding de 40 clientes e reduzi o churn em 12% em dois trimestres". Descreva as três ou quatro entregas mais relevantes de cada cargo, não a lista de tarefas.',
    follow: 'Quer que eu aponte onde a sua experiência está fraca? Carregue o CV e eu analiso.',
  },
  {
    match: ['formacao', 'faculdade', 'graduacao', 'curso', 'certificacao', 'mba', 'pos'],
    answer:
      'Formação vai em ordem: mais recente primeiro, com instituição, curso e ano de conclusão. Cursos livres e certificações entram em uma seção separada, curta. Se está cursando, escreva "previsão de conclusão em 2027" — recrutador algum penaliza quem está no meio do caminho.',
  },
  {
    match: ['habilidade', 'competencia', 'skill', 'tecnologia', 'ferramenta'],
    answer:
      'Habilidades precisam ser verificáveis. Agrupe em técnicas e comportamentais, com nível quando fizer sentido: "SQL — avançado", "Inglês — fluente". Evite "proativo" e "dinâmico" sem contexto: se não dá para provar em uma linha de experiência, provavelmente não deveria estar ali.',
  },
  {
    match: ['idioma', 'ingles', 'espanhol', 'fluente'],
    answer:
      'Declare o nível real: básico, intermediário, avançado, fluente ou nativo. Use o mesmo critério da vaga — se pede "inglês avançado para reuniões", diga se você participa de reuniões. Exagero aqui aparece na primeira entrevista.',
  },
  {
    match: ['ats', 'palavra-chave', 'robo', 'sistema', 'triagem'],
    answer:
      'Os ATS leem texto, não desenho. Use títulos de seção convencionais, uma coluna, sem tabelas ou caixas flutuantes, e repita 4 ou 5 termos exatos do anúncio. Salve em PDF gerado pelo próprio editor de texto: isso preserva a camada de texto.',
    follow: 'Eu mesmo leio o arquivo assim. Envie um PDF e veja o que aparece na minha avaliação.',
  },
  {
    match: ['tamanho', 'pagina', 'longo', 'curto', 'quantas'],
    answer:
      'Uma página para até uns cinco anos de carreira; duas no máximo depois disso. Terceira página só existe se você tem publicações ou portfólio extenso. Cortar é uma forma de respeito pelo tempo de quem lê.',
  },
  {
    match: ['linkedin', 'portfolio', 'portifolio', 'github'],
    answer:
      'Coloque LinkedIn e portfólio no cabeçalho, como links curtos e clicáveis. O perfil precisa contar a mesma história do currículo: mesmo título, mesmas datas, mesmos resultados em destaque. Divergência é filtro silencioso.',
  },
  {
    match: ['salario', 'pretensao', 'remuneracao', 'quanto pedir'],
    answer:
      'Pretensão salarial só entra no currículo se o anúncio exigir. Pesquise faixa por cargo e região, some benefícios e chegue com um intervalo, não um número solto. Na conversa, pergunte a faixa da vaga antes de se posicionar.',
  },
  {
    match: ['entrevista', 'entrevistador', 'dinamica'],
    answer:
      'Para a entrevista, prepare quatro histórias no formato situação–ação–resultado: uma de resultado, uma de conflito, uma de erro aprendido e uma de liderança ou iniciativa. São essas quatro que respondem 80% das perguntas comportamentais.',
  },
  {
    match: ['gupy', 'candidatura', 'aplicar', 'site da empresa'],
    answer:
      'Em plataformas como a Gupy, preencha os campos com as mesmas palavras do anúncio e revise se o arquivo subiu como PDF de texto. Depois, procure a pessoa recrutadora no LinkedIn e mande uma mensagem curta de duas linhas citando a vaga.',
  },
  {
    match: ['gaps', 'buraco', 'desempregado', 'demissao', 'transicao'],
    answer:
      'Buraco no currículo não é crime: explique em uma linha o que aconteceu e o que você fez no período — curso, projeto, cuidado de família, freelas. Transparência encerra a dúvida antes que ela vire suposição.',
  },
  {
    match: ['primeiro emprego', 'estagio', 'sem experiencia', 'junior', 'aprendiz'],
    answer:
      'Sem experiência formal, o currículo vira evidência de capacidade: projetos, trabalho voluntário, iniciação científica, freela, competições. Trate cada um como experiência, com verbo de ação e resultado mensurável.',
  },
  {
    match: ['nota', 'avaliacao', 'analise', 'score', 'pontuacao'],
    answer:
      'Minha nota vai de 0 a 100 e pesa quatro blocos: contato e dados básicos, seções de conteúdo, prova de impacto com números e estrutura legível. Tudo é calculado no seu navegador, a partir do texto do arquivo — nada é enviado para servidor.',
    follow: 'Envie um currículo e eu mostro a nota e o que cada bloco perdeu.',
  },
  {
    match: ['carta', 'apresentacao', 'cover'],
    answer:
      'Carta de apresentação boa tem três parágrafos curtos: por que essa empresa, qual problema você resolve com evidência, e o convite para conversar. Máximo 150 palavras. Se o anúncio não pede, um recado de três linhas no LinkedIn rende mais.',
  },
  {
    match: ['foto', 'sorriso', 'sorrindo', 'sorrir', 'idade', 'estado civil', 'cpf', 'rg'],
    answer:
      'Sobre sorrir na foto: não elimina ninguém. O que pesa contra é selfie, foto de festa ou imagem que destoa do resto do currículo. Se for colocar foto, use fundo liso, rosto visível e expressão natural. E lembre: aqui no Brasil a maioria dos processos nem pede foto — se o anúncio não pediu, eu deixaria de fora.',
    alternates: [
      'Foto é opcional, e um sorriso leve não é problema. O que o recrutador estranha é foto cortada, de festa, com filtro forte ou desalinhada com o cargo que você busca. Prefira uma imagem neutra, com fundo liso e rosto bem iluminado — ou nenhuma foto, se a vaga não exigir.',
      'Pode sorrir, desde que a foto pareça profissional: rosto nítido, fundo limpo, roupa coerente com a área. Foto não salva currículo ruim e também não afunda um bom — mas idade, estado civil e CPF nem entram, porque só abrem espaço para viés.',
    ],
    follow: 'Se quiser, envie o arquivo e eu vejo como o cabeçalho ficou.',
  },
  {
    match: ['cor', 'layout', 'design', 'modelo', 'template', 'fonte'],
    answer:
      'Design discreto vence: uma coluna, fonte legível de 10 a 12 pontos, margens generosas, títulos em negrito e bastante espaço em branco. Cor de destaque só se o contexto permitir. Criatividade no conteúdo, sobriedade na forma.',
  },
  {
    match: ['erro', 'erros', 'evitar', 'cuidado'],
    answer:
      'Os erros que mais custam vaga: e-mail pouco profissional, ausência de números, blocos de texto sem tópicos, datas faltando, currículo genérico para todas as vagas e PDF que não tem texto — imagem digitalizada não passa em triagem.',
  },
];

const GENERIC_ON_TOPIC = [
  'Boa pergunta, e ela merece uma resposta direta: tudo o que você coloca no currículo precisa ajudar o recrutador a decidir se você resolve o problema da vaga. Se uma linha não faz isso, ela pode sair. Quer aprofundar? Escolha uma aba ao lado ou envie seu CV para eu avaliar ponto a ponto.',
  'Penso assim: currículo é argumento, não autobiografia. Cada seção deve sustentar a mesma tese sobre você — o cargo que busca, a evidência do que já entregou e o que ainda quer aprender. Se quiser, eu detalho um bloco específico: experiência, formação, habilidades ou estrutura.',
  'Sobre esse ponto, o critério é sempre o mesmo: clareza para quem lê em 30 segundos e evidência para quem vai te entrevistar. Me diga se você quer trabalhar a parte de conteúdo, de estrutura ou de palavras-chave — ou envie o arquivo para eu medir com números.',
];

const REFUSALS = [
  'Isso eu não consigo ajudar: eu só falo de currículo, carreira e processos seletivos. Se quiser, posso avaliar seu CV ou explicar como estruturar uma seção.',
  'Continuo no meu terreno — currículo, vaga e carreira. Traga uma pergunta desse universo e eu respondo com gosto.',
  'Vamos combinar assim: aqui é o Professor Byte, sala de currículos. Pergunte sobre o seu CV, que é onde eu realmente sirvo para alguma coisa.',
];

let genericCursor = 0;
let refusalCursor = 0;
const answerCursor = new Map<number, number>();

export interface Answer {
  text: string;
  offTopic: boolean;
}

export function answerMessage(text: string, onTopic: boolean): Answer {
  if (!onTopic) {
    const reply = REFUSALS[Math.min(refusalCursor, REFUSALS.length - 1)];
    refusalCursor += 1;
    return { text: reply, offTopic: true };
  }
  refusalCursor = 0;
  const norm = normalize(text);
  const ruleIndex = RULES.findIndex((item) => item.match.some((term) => hasTerm(norm, term)));
  const rule = RULES[ruleIndex];
  if (rule) {
    const used = answerCursor.get(ruleIndex) ?? 0;
    answerCursor.set(ruleIndex, used + 1);
    let base = rule.answer;
    if (rule.alternates?.length) {
      if (used > 0) base = rule.alternates[(used - 1) % rule.alternates.length];
    }
    return {
      text: rule.follow ? `${base} ${rule.follow}` : base,
      offTopic: false,
    };
  }
  const reply = GENERIC_ON_TOPIC[genericCursor % GENERIC_ON_TOPIC.length];
  genericCursor += 1;
  return { text: reply, offTopic: false };
}

export const QUICK_QUESTIONS = [
  'Como começar meu currículo?',
  'Meu objetivo está bom?',
  'Como falar de experiência sem números?',
  'O que é ATS?',
];
