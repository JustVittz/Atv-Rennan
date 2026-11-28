export interface Tip {
  id: string;
  label: string;
  hint: string;
  speech: string;
}

export const TIPS: Tip[] = [
  {
    id: 'conteudo',
    label: 'O que colocar em um currículo?',
    hint: 'As seções que não podem faltar',
    speech:
      'Um currículo enxuto tem seis blocos: contato, objetivo de duas linhas, experiência com resultados, formação, habilidades e idiomas. Tudo o que não sustenta a vaga fica de fora — currículo é argumento, não autobiografia. Se uma linha não ajuda o recrutador a decidir, ela só ocupa espaço.',
  },
  {
    id: 'experiencia',
    label: 'Como descrever minhas experiências?',
    hint: 'Verbo, entrega, número',
    speech:
      'Comece cada tópico com verbo de ação e termine com impacto: "Automatizei o relatório de vendas e economizei 12 horas por mês". Descreva três ou quatro entregas por cargo, não a lista de tarefas. Números pequenos também valem — eles provam que você mede o próprio trabalho.',
  },
  {
    id: 'estrutura',
    label: 'Qual é a estrutura ideal?',
    hint: 'Uma coluna, de cima para baixo',
    speech:
      'Uma coluna, títulos evidentes, datas em mês e ano, tópicos curtos e margens generosas. A ordem que funciona: contato, objetivo, experiência da mais recente para a mais antiga, formação e habilidades. Uma página para quem tem até cinco anos de carreira; duas no máximo depois disso.',
  },
  {
    id: 'ats',
    label: 'Palavras-chave e ATS',
    hint: 'Como passar pelo filtro automático',
    speech:
      'Os sistemas de triagem leem texto, não layout. Evite tabelas, caixas e PDFs que são apenas imagem. Copie quatro ou cinco termos exatos do anúncio, use títulos convencionais e salve como PDF de texto. Repetir a palavra certa com honestidade é diferente de encher o documento de palavras vazias.',
  },
  {
    id: 'erros',
    label: 'Erros que eliminam candidatos',
    hint: 'O que eu vejo toda semana',
    speech:
      'E-mail improvisado, nenhum número, blocos de texto sem tópicos, datas ausentes, LinkedIn desatualizado e o mesmo currículo para todas as vagas. E o pior: arquivo que não tem camada de texto — esse nem chega a ser lido. Antes de enviar, abra o PDF e tente selecionar o texto com o mouse.',
  },
  {
    id: 'objetivo',
    label: 'Objetivo profissional forte',
    hint: 'Duas linhas, sem clichê',
    speech:
      'Diga o cargo, a área e a entrega principal, com uma prova. "Analista de dados com quatro anos em varejo; reduzi o fechamento mensal em 30% automatizando consultas" diz mais que "busco crescimento profissional". O objetivo serve para o recrutador te encaixar na vaga em cinco segundos.',
  },
];
