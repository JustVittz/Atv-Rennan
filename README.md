# integrantes 

Klinger Felix - 867888

Vittor Vinicius - 868023

Eduardo Oliveira - 868435

# Prof. Byte

O Prof. Byte analisa currículos, responde a perguntas sobre o documento e ajuda a montar uma versão direcionada a uma vaga. O navegador extrai o texto de PDF, DOCX ou TXT. A API Node encaminha o texto para um serviço de IA compatível com Chat Completions da OpenAI.

## Executar localmente

1. Instale as dependências com `npm install --no-package-lock` ou `bun install --frozen-lockfile`. Use Node.js 22.12 ou mais recente.
2. Copie `.env.example` para `.env.local` e preencha `LLM_API_KEY`. Por padrão, a API do modelo é `http://localhost:20128/v1` e o modelo solicitado é `fast-read`. O serviço precisa aceitar `POST /chat/completions` no caminho base e o formato `json_object` para análise e geração.
3. Com o serviço de IA em execução, rode `npm run dev` e abra [Prof. Byte](http://127.0.0.1:5188).
4. Envie o currículo. No relatório, escolha **Conversar sobre este currículo** para perguntar sobre os pontos da análise ou pedir sugestões de reescrita.

Se o serviço de IA estiver indisponível, a análise do currículo usa as regras locais do navegador. O relatório e o histórico identificam essa nota como **Análise heurística**. O gerador ATS e o chat usam o serviço de IA.

Para executar a versão compilada com a API local, rode `npm run build` e em seguida `npm run preview`. Abra [a versão compilada](http://127.0.0.1:5189).

## Gerar um currículo para uma vaga

1. Abra **Gerar currículo** e cole a descrição da vaga.
2. Envie um currículo em PDF, DOCX ou TXT de até 8 MB ou preencha os dados do perfil. Em um perfil manual, informe seu nome e pelo menos um campo profissional. O limite de texto é de 24.000 caracteres para a vaga e de 24.000 para o currículo ou todos os campos do perfil somados. A geração recusa PDFs com mais de 15 páginas para evitar trabalhar com um arquivo parcial.
3. Clique em **Gerar currículo ATS**. O modelo seleciona e ordena os blocos do perfil, e o servidor monta um currículo em uma coluna com nome, contatos e títulos de seção. Quando disponível, o diagnóstico ao lado da prévia mostra quais requisitos têm evidências, quais precisam de confirmação e quais são condições da vaga.
4. Revise ou edite o texto na prévia e use **Baixar DOCX** ou **Baixar TXT** para salvá-lo.

O DOCX exportado usa uma coluna, títulos de seção e parágrafos sem tabelas. A documentação do Greenhouse aponta múltiplas colunas, tabelas e seções pouco claras como possíveis causas de falha na leitura automática. [Documentação de leitura de currículos do Greenhouse](https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse)

## API e dados

- `POST /api/analyze` recebe o texto extraído e o número de páginas, quando disponível. A resposta contém a avaliação estruturada da IA ou o motivo de recusa do documento.
- `POST /api/chat` recebe as mensagens recentes. Quando há uma análise ativa, a solicitação inclui o texto do currículo e os pontos principais do relatório para contextualizar a resposta.
- `POST /api/generate-resume` recebe a descrição da vaga e o currículo de origem ou perfil manual. A resposta contém o texto editável, os termos da vaga identificados no rascunho ou ausentes no perfil e, quando disponível, uma comparação de requisitos e condições da vaga com as evidências do perfil.
- A chave fica no servidor. A API não grava currículos, vagas ou conversas em disco. O navegador guarda os relatórios de análise em **Meus currículos**. Verifique o tratamento de dados do serviço configurado em `LLM_BASE_URL`, pois ele recebe o texto necessário para responder e pode usar outro provedor para executar o modelo.

A API roda junto do Vite em desenvolvimento e na prévia local. A versão estática servida pelo worker de Sites precisa de um backend acessível no mesmo endereço para oferecer esses recursos.
