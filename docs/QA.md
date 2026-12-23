# Moversa · Aceite e reprodução

Em 18/12/2026, a bateria da versão 1.4 passou com **104 testes** em Windows: 51 de unidade, 19 de banco e 34 de navegador, usando o Chrome instalado ([rodada](rodadas/2026-12-18T17-32-44.302Z-local.md)). As [notas de versão](VERSOES.md) descrevem o que mudou em cada versão. A bateria com provedores reais de 15/12 na 1.2 passou em 14 casos; a tentativa mais recente, da 1.2.2, está descrita abaixo.

O relato da revisão independente informa ensaio em Linux em 16/12/2026, com Docker Compose v5.7.1, PostgreSQL 17.12 Alpine e node:24. App e banco ficaram saudáveis, quatro rotas responderam 200, o reinício não duplicou exemplos, Lavanderia foi exercitada nas duas direções e as baterias nativas passaram com 74/74 na 1.2 e 83/83 na 1.2.1. O serviço `qa` do Compose não foi executado. Esse relato não foi reproduzido nesta máquina.

A coluna de resposta segue o sentido literal da pergunta. Nas perguntas sobre comportamento proibido, “Não” é o resultado esperado.

## Como reproduzir

1. Siga a [instalação nativa](../README.md). Para os testes crie também um banco descartável em loopback com sufixo `_test`. O padrão é `postgres://conversa:conversa@127.0.0.1:5457/conversa_test`. Para outra instalação, exporte `TEST_DATABASE_URL` no terminal. Reserve a porta 4312, ou defina `E2E_PORT` com outra porta livre. O servidor de teste do navegador apaga e recria o banco `_test` a cada rodada. Use somente dados fictícios.
2. Use `npx playwright install chromium` ou defina `CHROMIUM_PATH` para um Chromium compatível já instalado. Rode `npm run qa` na raiz. O [executor](../scripts/qa.mjs) registra uma rodada datada com resultados e a assinatura SHA-256 dos arquivos selecionados.
3. Para o ensaio opcional com provedores, configure `TYPESAFE_API_KEY` e `OPENROUTER_API_KEY` no servidor local. Rode `npm run qa:ai`. Pode consumir créditos. As 12 gravações de demonstração são sequências fixas. Os 14 ensaios externos incluem variações de redação e são uma bateria separada.

| Comando                              | Escopo                                                     | Resultado mais recente                                                         |
| ------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `npm test`                           | Regras, referências, fila, pontuação, provedores simulados | 51/51                                                                          |
| `npm run test:db`                    | Fastify, SQL, concorrência e histórico                     | 19/19                                                                          |
| `npm run build` e `npm run test:e2e` | CRM e simulador em abas, teclado, rede, recarga, tamanhos  | 34/34                                                                          |
| `npm run qa`                         | Conjunto acima, Prettier, TypeScript e Vite                | 104/104                                                                        |
| `npm run qa:ai`                      | 1.2.2 · Sete entradas e sete variações em seis ambientes   | [13/14 com ajuste opcional, revertido](rodadas/2026-12-16T19-31-15.242Z-ia.md) |

## Revisão 1.2.1 · Controles de atendimento

| O que foi conferido                                                                       | Resultado | Evidência                                                                                                                       |
| ----------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Recolher Hocus e Pocus de forma independente e trocar de aba                              | Passou    | [Controles em 360 e 1440 px](../tests/browser/controls.spec.ts)                                                                 |
| Abrir a qualificação com Enter, encontrar o foco em Como cheguei aqui e fechar com Espaço | Passou    | [Foco, expansão e visibilidade do botão](../tests/browser/controls.spec.ts)                                                     |
| Incluir e retirar perguntas em ordens diferentes, mantendo o que foi escrito              | Passou    | [Cinco casos de rascunho](../tests/unit/draft.test.ts) e [fluxo de teclado](../tests/browser/controls.spec.ts)                  |
| Abrir histórico, orientação e resposta, com proteção de texto existente                   | Passou    | [Altura mínima de 44 px, foco e ação desabilitada](../tests/browser/controls.spec.ts)                                           |
| Receber somente pontuação, simular falha, impedir duplo pedido e conseguir tentar de novo | Passou    | [Respostas controladas no navegador](../tests/browser/controls.spec.ts)                                                         |
| Antecipar a análise de uma mensagem e impedir chamada automática duplicada                | Passou    | [Fila e relógio simulado](../tests/unit/business.test.ts) e [botão, privacidade e evidência](../tests/browser/revision.spec.ts) |

## Pedido 1.2 · Negócios e ficha acumulada

|  Nº | Pergunta                                                                                   | Resposta                           | Prova                                                                                                                                                                  |
| --: | ------------------------------------------------------------------------------------------ | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|   1 | Negócios exibe colunas com cartões por etapa?                                              | Sim                                | [Quadro com seis etapas](preview/negocios.png) e [navegação](../tests/browser/business.spec.ts)                                                                        |
|   2 | Responder conserva a ficha e dispensa alerta de desatualização?                            | Sim                                | [Do pedido à ficha persistida](../tests/browser/business.spec.ts) e [gatilho só do cliente](../tests/database/automatic.test.ts)                                       |
|   3 | A ficha sobrevive à recarga?                                                               | Sim                                | [Recarga em 360 e 1440 px](../tests/browser/business.spec.ts)                                                                                                          |
|   4 | Fala nova atualiza sem clique com provedor configurado ou gravação correspondente?         | Sim                                | [Fila com provedor simulado](../tests/database/automatic.test.ts) e [segunda fala gravada](../tests/browser/insights.spec.ts)                                          |
|   5 | Três falas próximas geram uma análise?                                                     | Sim                                | [API conta um Hocus e um Pocus após 5 s](../tests/database/automatic.test.ts) e [análise em andamento](../tests/unit/business.test.ts)                                 |
|   6 | A correção para R$ 6 mil preserva R$ 8 mil e independe de palavras específicas do cenário? | Sim                                | [Histórico no banco](../tests/database/business.test.ts), [variações e inspeção do servidor](../tests/unit/revision.test.ts)                                           |
|   7 | O valor editado pelo atendente sobrevive à IA e a divergência vira sugestão?               | Sim                                | [Edição, descarte e reanálise](../tests/database/business.test.ts)                                                                                                     |
|   8 | Criar cartão ou mudar etapa exige ação humana?                                             | Sim                                | [Análise e sugestão deixam a linha de negócio intacta](../tests/database/business.test.ts). Duas criações simultâneas resultam em 200 e 409.                           |
|   9 | O investimento leva à fala de origem com foco?                                             | Sim                                | [Enter no cartão e foco em .highlight](../tests/browser/business.spec.ts)                                                                                              |
|  10 | Sem chaves é possível preencher manualmente e chegar a Ganho?                              | Sim                                | [Medição manual até Ganho](../tests/browser/business.spec.ts), com chaves isoladas pelo [servidor de teste](../tests/browser/start.ts)                                 |
|  11 | Encerrar atendimento e concluir negócio são independentes?                                 | Sim                                | [Perda e fechamento](../tests/database/business.test.ts) e [ganho com status Novo](../tests/browser/business.spec.ts)                                                  |
|  12 | Código e README evitam o termo indevido para recuperação em base de conhecimento?          | Sim                                | [Verificação de terminologia](../tests/unit/business.test.ts)                                                                                                          |
|  13 | Sem chaves há zero chamadas aos provedores?                                                | Sim                                | [Contador de requisições na API](../tests/database/business.test.ts) e [análise sem configuração](../tests/unit/ai.test.ts)                                            |
|  14 | A inicialização limpa do Compose foi executada e registrada em Linux?                      | Sim, conforme revisão independente | Relato de 16/12/2026 acima. O serviço `qa` do Compose não foi executado.                                                                                               |
|  15 | A bateria local e as regressões anteriores passam?                                         | Sim                                | [Relatório integral](rodadas/2026-12-18T17-32-44.302Z-local.md), incluindo reentrega, reconexão e envio em duas direções                                               |
|  16 | O cliente de pós-venda do Banheiro consegue virar Lead?                                    | Não                                | [Botão ausente](../tests/browser/business.spec.ts) e [API rejeita intenção adulterada](../tests/database/business.test.ts). O mesmo vale para Escritório em Andamento. |

## Complemento · Hocus, Pocus, linha do tempo e automações

|  Nº | Pergunta                                                                                     | Resposta                           | Prova                                                                                                                                                                                          |
| --: | -------------------------------------------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|   1 | Alguma barra do Hocus enche antes da resposta?                                               | Não                                | [Resposta retida no teste](../tests/browser/insights.spec.ts). Zero medidores e zero vereditos enquanto aguarda.                                                                               |
|   2 | As barras recebem exatamente os valores do Jev?                                              | Sim                                | [Medição no navegador](../tests/browser/revision.spec.ts) compara os três valores do retorno simulado com 0,971, 0,819 e 0,637.                                                                |
|   3 | Surge percentual para intenção ausente no retorno?                                           | Não                                | [Veredito Revisar sem rótulos especulativos](../tests/browser/insights.spec.ts) e [renderização](../web/Insights.tsx)                                                                          |
|   4 | Motivos inicia fechado e abre pelo teclado?                                                  | Sim                                | [Espaço abre os três critérios e Enter fecha](../tests/browser/insights.spec.ts)                                                                                                               |
|   5 | A preferência por movimento reduzido elimina a animação da análise?                          | Sim                                | [Estilo computado](../tests/browser/insights.spec.ts) verifica animação ausente e transição de 0 s.                                                                                            |
|   6 | O painel usa a palavra “probabilidade”?                                                      | Não                                | [Asserção textual em duas larguras](../tests/browser/insights.spec.ts)                                                                                                                         |
|   7 | O servidor calcula a porcentagem a partir do padrão e exclui essa entrada do contrato da IA? | Sim                                | [Padrão](../shared/qualificacao.ts), [cálculo](../server/timeline.ts) e [inspeção do contrato](../tests/unit/qualification.test.ts)                                                            |
|   8 | Um item marcado como confirmado sem citação válida fica incerto e vale zero?                 | Sim                                | [Origem ausente, trecho inventado e arquivo sem conferência](../tests/unit/qualification.test.ts)                                                                                              |
|   9 | O balcão completo confirma exatamente 4 de 9?                                                | Sim                                | [Duas falas originais e observações simuladas](../tests/unit/qualification.test.ts). Loja, medidas e madeira dão 3/9 (33%). A segunda fala com portas, gavetas e prateleiras leva a 4/9 (44%). |
|  10 | Duas perguntas são acrescentadas sem apagar o rascunho?                                      | Sim                                | [Prazo e Cidade após a saudação](../tests/browser/insights.spec.ts)                                                                                                                            |
|  11 | Andamento e Pós-venda exibem “não se aplica” sem percentual?                                 | Sim                                | [Casos sem qualificação](../tests/browser/insights.spec.ts). Medição usa oito itens e Medidas fica para a visita.                                                                              |
|  12 | O resumo repetitivo saiu da vista principal?                                                 | Sim                                | [Painel](preview/painel-1440.png) e [ausência do título redundante](../tests/browser/insights.spec.ts)                                                                                         |
|  13 | A linha usa HTML e SVG acionáveis, sem canvas?                                               | Sim                                | [Componente](../web/Timeline.tsx) e [verificação estática e de elementos](../tests/browser/insights.spec.ts)                                                                                   |
|  14 | O ponto do cliente omite o texto e Ver no chat foca a fala certa?                            | Sim                                | [Foco pelo ID da segunda mensagem](../tests/browser/insights.spec.ts)                                                                                                                          |
|  15 | Rascunhos e automações começam fechados?                                                     | Sim                                | [Nenhum ponto expandido na abertura](../tests/browser/insights.spec.ts) e [captura](preview/eventos-360.png)                                                                                   |
|  16 | Recarregar preserva a linha do tempo?                                                        | Sim                                | [Recarga após decisão e atualização em outra aba](../tests/browser/insights.spec.ts)                                                                                                           |
|  17 | Existe rota para editar ou apagar eventos?                                                   | Não                                | [HTTP rejeita PATCH, PUT e DELETE](../tests/database/timeline.test.ts). A [migração](../drizzle/0003_timeline.sql) bloqueia UPDATE e DELETE.                                                   |
|  18 | Sem chaves, a gravação demonstra duas falas, evolução e automação?                           | Sim                                | [Lavanderia](preview/eventos-1440.png) e [teste com 22% → 33%](../tests/browser/insights.spec.ts)                                                                                              |
|  19 | Aprovar altera algum dado além de acrescentar um evento?                                     | Não                                | [Comparação de cinco tabelas, versões e eventos antigos](../tests/database/timeline.test.ts). Aprovações concorrentes retornam 200 e 409.                                                      |
|  20 | Pendências bloqueiam com motivo e a confirmação libera a proposta?                           | Sim                                | [Cidade e arquivo](../tests/database/timeline.test.ts) e [confirmação de legibilidade e descarte](../tests/browser/insights.spec.ts)                                                           |
|  21 | Toda aprovação mostra “Nada foi executado”?                                                  | Sim                                | [Mensagem no componente](../web/Timeline.tsx) e [teste por teclado](../tests/browser/insights.spec.ts)                                                                                         |
|  22 | Todas as checagens do pedido inicial estão comprovadas?                                      | Sim, conforme revisão independente | A revisão relata o ensaio Linux da linha 14; o serviço `qa` do Compose não foi executado.                                                                                                      |
|  23 | A bateria passa e há capturas abertas e fechadas nas duas larguras?                          | Sim                                | [Última rodada local](rodadas/2026-12-18T17-32-44.302Z-local.md) e galeria abaixo.                                                                                                             |

## Galeria de evidências

Capturas da prévia isolada com dados fictícios e respostas gravadas. Em 360 px, o [chat com o painel recolhido](preview/conversa-360.png) prioriza o campo de resposta. No desktop a ficha lateral fica visível e as explicações iniciam recolhidas.

| Vista                           | 360 px                               | 1440 px                                  |
| ------------------------------- | ------------------------------------ | ---------------------------------------- |
| Ficha, explicações fechadas     | [Celular](preview/painel-360.png)    | [Computador](preview/painel-1440.png)    |
| Hocus, motivos abertos          | [Celular](preview/motivos-360.png)   | [Computador](preview/motivos-1440.png)   |
| Pocus, itens abertos            | [Celular](preview/itens-360.png)     | [Computador](preview/itens-1440.png)     |
| Ações da ficha                  | [Celular](preview/acoes-360.png)     | [Computador](preview/acoes-1440.png)     |
| Prazo e Cidade selecionados     | [Celular](preview/perguntas-360.png) | [Computador](preview/perguntas-1440.png) |
| Rascunho sugerido aberto        | [Celular](preview/rascunho-360.png)  | [Computador](preview/rascunho-1440.png)  |
| Linha do tempo, pontos fechados | [Celular](preview/eventos-360.png)   | [Computador](preview/eventos-1440.png)   |
| Linha do tempo, proposta aberta | [Celular](preview/linha-360.png)     | [Computador](preview/linha-1440.png)     |

O teste de [cartões longos](../tests/browser/business.spec.ts) verifica 320, 360, 390, 600, 768, 1024, 1280, 1366, 1440 e 1920 px. Exige cartão recolhido abaixo de 310 px de altura, sem transbordar, e texto completo ao expandir. Compare o quadro no [celular](preview/quadro-celular.png), [tablet](preview/quadro-tablet.png), [notebook](preview/quadro-notebook.png) e [desktop](preview/negocios.png). A entrada de mensagens também tem [captura do simulador](preview/simulador.png).

## Registro das rodadas e correções

### 16/12/2026 · 1.2.1

Horários em UTC. Os testes anteriores foram mantidos.

| Início     | Resultado | Observação                                                                                                                                                                                     |
| ---------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 18h22min00 | 81/82     | O botão confundiu o tempo de espera da fila com execução. A análise automática terminou antes do clique e o teste do ID de evidência ficou sem resposta à solicitação manual.                  |
| 18h25min49 | 83/83     | Separação entre fila e execução, com novo teste. O caso do ID voltou a passar sem mudar suas condições. A inspeção por teclado encontrou o foco acima da área visível ao abrir a qualificação. |
| 18h29min30 | 83/83     | O atalho passou a focar a explicação. Os dois ensaios de controles agora exigem foco e visibilidade do botão em 360 e 1440 px.                                                                 |

### 15/12/2026 · 1.2

Horários em UTC. A tabela resume as rodadas anteriores e suas falhas; o arquivo preservado da última rodada com IA está vinculado abaixo. Os adaptadores dos provedores permaneceram iguais desde a última bateria externa.

| Início     | Resultado | Observação                                                                                                                                                                       |
| ---------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 21h33min00 | 72/72     | Bateria local anterior à ampliação das regressões.                                                                                                                               |
| 21h33min13 | 13/14     | Lavanderia original ficou em Revisar após a correção de orçamento. Ajustada a distinção entre pedido de origem e complemento.                                                    |
| 21h38min36 | 74/74     | Inclui os controles adicionais de evidência.                                                                                                                                     |
| 21h38min37 | 13/14     | Banheiro variante ficou em Revisar. O classificador passou a considerar o primeiro relato de um problema, inclusive quando só a segunda mensagem contém uma pergunta.            |
| 21h40min47 | 14/14     | Provedores reais. Os três limites do Hocus foram mantidos. A saudação sem pedido em Varanda continua em Revisar, como esperado.                                                  |
| 21h40min51 | 74/74     | Mesma assinatura da rodada externa anterior. A inspeção visual identificou texto branco sobre fundo branco na evolução da qualificação.                                          |
| 21h42min16 | 74/74     | Correção em `web/insights.css` e `web/Timeline.tsx`. O navegador passou a conferir a cor computada do ponto e do título em `tests/browser/insights.spec.ts`. A assinatura mudou. |

Os provedores podem variar. As gravações são exemplos datados e conservam o resultado daquela execução. O caminho de navegador usa gravação ou resposta controlada, sem consumo externo. A bateria externa testa os provedores no servidor com dados sintéticos. Ela não simula um canal de WhatsApp real.

## O que falta verificar

**Docker Compose em uma instalação limpa de Linux.** O ensaio externo de 16/12 está descrito no início deste documento; o serviço `qa` do Compose não foi executado. Para repetir em Linux, extraia a entrega em uma pasta nova e use um nome de projeto inédito, com a porta 4310 livre.

```sh
export COMPOSE_PROJECT_NAME=moversa12qa$(date +%s)
docker compose up --build --wait
docker compose ps
curl -fsS http://127.0.0.1:4310/api/contacts
curl -fsS http://127.0.0.1:4310/ > /dev/null
curl -fsS http://127.0.0.1:4310/simulador > /dev/null
docker compose --profile qa run --rm --build qa
```

Confira o estado saudável do banco e da aplicação. Abra as abas do [roteiro de demonstração](../README.md), use Lavanderia e confira a resposta nas duas direções. Registre versões, saída e resultado. Encerre com `docker compose down` no mesmo terminal. Isso preserva o volume.

As larguras móveis foram verificadas no Chromium com a janela redimensionada. Não houve ensaio em aparelho físico, Firefox ou Safari, auditoria integral de acessibilidade ou teste de produção.

## Situação da 1.2.2

Em 16/12, a rodada local passou com 45 testes de unidade, 18 de banco e 25 de navegador. As doze falas originais foram regravadas; apenas a primeira fala de Varanda ficou em Revisar, conforme esperado. Quarto e Banheiro exibiram Medição e Pós-venda na segunda fala. Os limites do Hocus permaneceram inalterados.

O ajuste opcional do Pocus foi testado com provedores reais e obteve 13/14; o segundo caso original de Quarto ficou em Revisar. O ajuste foi desfeito antes da regravação. A bateria externa não foi repetida depois da reversão, e os rascunhos não garantem que dados já informados nunca sejam perguntados novamente.

| Rodada anterior          | Resultado                          | Ação                                                        |
| ------------------------ | ---------------------------------- | ----------------------------------------------------------- |
| 16/12, 19h31 UTC · IA    | 13/14                              | Item opcional do Pocus revertido.                           |
| 16/12, 19h32 UTC · local | 4 falhas de navegador e formatação | Expectativas antigas atualizadas após regravar os exemplos. |

## Checagens da 1.2.2

| Nº  | Resposta      | Evidência                                                                                                                        |
| --- | ------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Não           | `tests/browser/business.spec.ts`: duas setas sem PATCH.                                                                          |
| 2   | Sim           | Mesmo teste: Aplicar e confirmação em outra aba.                                                                                 |
| 3   | Não           | Mesmo teste: cancelar confirmação de Ganho.                                                                                      |
| 4   | Sim           | `tests/database/business.test.ts`: reabertura e evento para Ganho e Perdido.                                                     |
| 5   | Sim           | Mesmo teste: conflito 409 com outro negócio aberto.                                                                              |
| 6   | Sim           | `tests/database/timeline.test.ts`: automação antiga superada e conflito.                                                         |
| 7   | Sim           | Mesmo teste: a proposta mais recente pode ser aprovada.                                                                          |
| 8   | Não           | Mesmo teste compara eventos anteriores.                                                                                          |
| 9   | Sim           | `tests/browser/insights.spec.ts`: sem chaves, segunda fala de Quarto mostra Medição e de Banheiro mostra Pós-venda, sem Revisar. |
| 10  | Não           | `shared/qualificacao.ts`: limites 0,75, 0,65 e 0,50.                                                                             |
| 11  | Sim           | `tests/unit/business.test.ts`: citação anterior ao dado ocultado.                                                                |
| 12  | Sim           | Mesmo teste: medidas 2400 1800 preservadas.                                                                                      |
| 13  | Sim           | Mesmo teste: três formatos de telefone mascarados.                                                                               |
| 14  | Sim           | Relato independente e ressalva do serviço `qa` no início deste documento.                                                        |
| 15  | Sim           | Bateria local registrada em `docs/rodadas`.                                                                                      |
| 16  | Não           | Busca textual nos arquivos da entrega; referências antigas de revisão foram removidas.                                           |
| 17  | Sim           | Preservada uma rodada local e uma rodada externa.                                                                                |
| 18  | Não se aplica | A alteração opcional do Pocus foi revertida após 13/14; o rascunho de Lavanderia não pergunta o ambiente.                        |
| 19  | Sim           | `tests/browser/controls.spec.ts` e `tests/unit/draft.test.ts`.                                                                   |

## Checagens da 1.3 · Tour guiado

|  Nº | Resposta | Evidência                                                                                                                                          |
| --: | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
|   1 | Sim      | `tests/browser/tour.spec.ts`: boas-vindas com Visão de negócio, Visão de tecnologia e Explorar sem guia ([captura](preview/tour-boas-vindas.png)). |
|   2 | Não      | Mesmo teste: recarregar depois de sair não reabre a escolha.                                                                                       |
|   3 | Sim      | Mesmo teste: o botão Guia do cabeçalho reabre a escolha.                                                                                           |
|   4 | Não      | Mesmo teste: trocar para Tecnologia mantém "Passo 1"; a tecla T mantém o passo 2.                                                                  |
|   5 | Sim      | Mesmo teste: setas, clique e Esc.                                                                                                                  |
|   6 | Sim      | `tests/unit/tour.test.ts`: 52 passos validados por Zod, texto não vazio nas duas lentes.                                                           |
|   7 | Sim      | `tests/browser/tour.spec.ts`, "percorre as âncoras": todos os passos, duas lentes, 360 e 1440 px.                                                  |
|   8 | Sim      | Mesmo arquivo, "preserva rascunho ao atravessar o simulador pelo guia".                                                                            |
|   9 | Não      | Monitor de rede nos dois primeiros testes do guia: nenhuma requisição POST, PATCH, PUT ou DELETE.                                                  |
|  10 | Sim      | "preserva rascunho ao atravessar o simulador pelo guia".                                                                                           |
|  11 | Não      | `tests/unit/tour.test.ts`: busca por nomes de pessoas, assistentes do desenvolvimento, "probabilidade" e "RAG".                                    |
|  12 | Sim      | Mesmo teste: todo arquivo de "Onde está" existe.                                                                                                   |
|  13 | Sim      | "elementos de demonstração ficam visíveis": Motivos do exemplo de Lavanderia em 360 e 1440 px, sem Revisar.                                        |
|  14 | Não      | "percorre as âncoras" e "o passo de retomada não cobre o cartão em telas pequenas" comparam as caixas do destaque e do balão.                      |
|  15 | Não      | `web/tour.css`: `prefers-reduced-motion` remove animação e transição; o Playwright roda com movimento reduzido.                                    |
|  16 | Sim      | "percorre as âncoras": foco no título a cada passo; progresso em `aria-live="polite"`.                                                             |
|  17 | Não      | Sem dependência, rota ou migração nova; o guia usa as rotas existentes.                                                                            |
|  18 | Sim      | O seed só cria o contato de demonstração quando o telefone está livre; o servidor de teste roda o seed a cada rodada.                              |
|  19 | Sim      | Texto principal: 759 palavras na lente Negócio e 852 na Tecnologia (limite de 2.000).                                                              |
|  20 | Sim      | Rodada local abaixo.                                                                                                                               |

## Checagens da 1.4 · Melhorias comerciais

|  Nº | Resposta | Evidência                                                                                                                                     |
| --: | -------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
|   1 | Não      | `tests/browser/business.spec.ts`, "qualificação e retomada preservam o rascunho": barra e dois pendentes no cartão aberto.                    |
|   2 | Sim      | Mesmo teste: o pendente entra depois de "Texto já escrito".                                                                                   |
|   3 | Sim      | Seed com Proposta esfriando há 5 dias e Qualificado parado há 2 dias, sem selo; regra em `shared/commercial.ts` e teste unitário.             |
|   4 | Não      | Mesmo teste do navegador conta zero envios depois de "Retomar conversa".                                                                      |
|   5 | Não      | `tests/unit/commercial.test.ts`: o rascunho de retomada não tem desconto, preço ou cobrança.                                                  |
|   6 | Sim      | Mesmo arquivo: `laneTotal` soma só valores lidos e mostra "+N a confirmar".                                                                   |
|   7 | Sim      | Mesmo arquivo: "R$ 12,5 mil" vira 12.500 e aparece como "R$ 12,5 mil".                                                                        |
|   8 | Não      | Nenhuma migração nova; nenhuma chamada de IA nas melhorias.                                                                                   |
|   9 | Sim      | O seed roda a cada início do servidor de teste e do Compose sem duplicar exemplos.                                                            |
|  10 | Sim      | `tests/browser/business.spec.ts`: cartões recolhidos abaixo de 310 px em 320, 360 e 1440 px.                                                  |
|  11 | Sim      | Rodada local abaixo.                                                                                                                          |
|  12 | Sim      | `tests/unit/simulation.test.ts`, "Atenda primeiro": ordem e motivo em palavras ("Orçamento de R$ 25 mil, 56% qualificado, esperando há 2 h"). |

Capturas: [quadro em 1440 px](preview/quadro-1-4-1440.png), [quadro em 360 px](preview/quadro-1-4-360.png) e [rascunho de retomada](preview/retomada-1-4.png).
