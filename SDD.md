# Moversa 1.4 · Desenho da solução

## O que motivou o projeto

O requisito central é associar a mensagem ao contato certo e recuperar o histórico. A resposta do operador, a atualização ao vivo, os três estados e a análise de IA são diferenciais do exercício. Este documento registra as regras para situações que o enunciado deixa em aberto.

O pedido original descreve um cliente que escreve em um simulador de WhatsApp, uma API que recebe e salva a mensagem e uma tela de CRM com contatos e histórico. A revisão 1.2 acrescentou um problema comercial. Quando o cliente corrige o investimento, o atendente precisa saber qual é o valor atual, conferir quem disse isso e decidir se altera uma proposta em andamento. Por isso a ficha, a conversa e o negócio têm ciclos de vida próprios.

Este SDD registra escolhas que afetam o resultado observado pelo cliente. As [checagens de aceite](docs/QA.md) ligam cada regra a uma prova. O [README](README.md) serve para instalar e demonstrar. As conversas de desenvolvimento e as credenciais ficam fora da distribuição.

## Da primeira mensagem à resposta

1. O [simulador](web/Simulator.tsx) envia nome, telefone, texto e um identificador do envio para `POST /api/simulator/messages`. Os [contratos](shared/chat.ts) normalizam o número brasileiro e limitam o texto. A [API](server/app.ts) serve as duas telas e permite testar o recebimento de forma isolada.
2. A [transação](server/inbox.ts) identifica o contato pelo telefone e preserva o nome inicial nas duas abas após a confirmação. A unicidade no banco e o bloqueio por contato coordenam escritas paralelas. Essa escolha exige um serviço PostgreSQL e permite testar concorrência real.
3. Um primeiro envio responde 201. Repetir o mesmo identificador, contato, direção e texto recupera o recibo com 200. Divergências retornam 409. Após perda da confirmação, o formulário conserva o identificador mesmo durante uma edição. Restaurar o original permite recuperar o recibo. Recarregar ou sair do formulário encerra essa proteção local.
4. O servidor emite um aviso sem conteúdo após a gravação. As telas consultam `GET /api/contacts` e `GET /api/contacts/:id/messages` e repetem a consulta ao reconectar. A leitura extra recupera avisos perdidos. A ordem segue a sequência do banco.
5. O atendente responde por `POST /api/contacts/:id/messages` e escolhe Novo, Em atendimento ou Fechado. Uma fala inédita do cliente reabre o contato fechado. A primeira mensagem sem resposta inicia a espera, que termina com resposta ou fechamento. Ler e receber um complemento mantêm o relógio.

## Um serviço e duas telas

React e Vite atendem às duas entradas no mesmo projeto. A API Fastify permite simular o recebimento por HTTP, inclusive com duplicatas e concorrência. TypeScript aproxima os contratos da interface dos do servidor. Zod valida em execução tanto o que vem do navegador quanto o que vem dos modelos. As restrições do PostgreSQL também valem se duas requisições passarem ao mesmo tempo pela API. Drizzle mantém o histórico de migrações. O Socket.IO avisa as abas sobre mudanças. A fonte de verdade continua no banco.

O ambiente nativo facilita o desenvolvimento em uma máquina com pouco espaço. Docker Compose é uma alternativa para reproduzir os serviços em outro computador. O [relato do ensaio em Linux](docs/QA.md) registra a configuração e suas limitações.

## Da conversa ao negócio

- **Atendimento** responde à pergunta “Quem precisa de retorno?”. Abrir ou fechar uma conversa preserva a posição comercial. A resposta do atendente conserva a ficha, inclusive após recarga da página.
- **Negócios** responde a “Em que etapa está a venda?”. Orçamento e Medição permitem criar o cartão. Andamento e Pós-venda permanecem no Atendimento. Sem classificação, o atendente preenche a ficha manualmente. A API rejeita a tentativa de forçar uma venda sobre uma classificação de pós-venda.
- A equipe confirma os dados em **Criar negócio**. Cada cartão começa em Lead e oferece um seletor de etapa pelo teclado. As outras etapas são Qualificado, Medição, Proposta e os finais Ganho ou Perdido. Para marcar Perdido, informe Preço, Prazo, Sem resposta, Concorrente ou Outro. Outro exige detalhe.
- Os valores com evidência abrem o chat na mensagem de origem. Uma mudança proposta pela IA só chega ao cartão por escolha humana. A [migração comercial](drizzle/0002_business.sql) restringe a um negócio aberto por contato. O [serviço](server/business.ts) usa transação, bloqueio por contato e conferência da versão da ficha para evitar que uma aba antiga grave sobre uma edição recente.

## Como a ficha se mantém atual

1. Com IA configurada, a [fila](server/ai/scheduler.ts) aguarda cinco segundos desde a última mensagem nova do cliente. Enquanto aguarda, **Analisar conversa** pode antecipar a consulta e cancelar o temporizador. O campo `analyzing` indica que há trabalho na fila ou em execução. O campo `analysisRunning` só fica ativo durante a execução. O início e o fim da execução avisam as abas conectadas. Uma chamada manual paralela para o mesmo contato recebe HTTP 409. Se chegar outra fala durante a análise, haverá uma nova passagem, sem sobreposição para aquele contato. Uma resposta do atendente não dispara análise. A [coordenação](server/analysis.ts) limita a seis lotes por minuto por processo. A rota de análise manual também limita por IP.
2. O [processamento incremental](server/ai/update.ts) leva a ficha atual, falas inéditas e até duas falas anteriores como contexto, em lotes de até oito falas e 3.500 caracteres. O servidor mascara identificadores comuns, mantém as referências locais e valida as citações pelas posições recebidas. Um texto repetido pode corresponder a mensagens diferentes.
3. Cada fato registra campo, valor, mensagem de origem, autoria e data. Quando o teto passa de R$ 8 mil para R$ 6 mil, o novo fato aponta a versão vigente e o anterior mantém o vínculo de substituição. O servidor rejeita trechos inventados e falas de outro contato ou do operador. Dados manuais e dados vinculados ao negócio ficam protegidos. Uma correção da IA vira uma sugestão para aceitar ou descartar.
4. **Reanalisar do zero** percorre o histórico em lotes preservando as decisões humanas. Uma falha de provedor preserva a ficha anterior. A fila é local ao processo. Ao reiniciar durante uma análise, pode ser preciso pedir uma nova análise.
5. Sem chaves, o atendimento manual e os negócios continuam disponíveis. As [12 respostas gravadas](shared/samples.json) reproduzem seis cenários com uma e duas falas. A interface identifica a gravação. A comparação exige a sequência exata das falas do cliente. Uma edição deixa de corresponder à gravação e preserva a ficha já obtida.

## O que cada assistente decide

**Hocus · Sistema 1.** O [Jev](server/ai/jev.ts), modelo `jev-latest` da Typesafe, identifica a intenção e a fala que introduziu a necessidade atual. Correções de valor e detalhes sobre a mesma necessidade complementam o pedido inicial. Uma mudança de assunto pode deslocar a origem. O servidor exige uma referência válida e três notas mínimas do provedor.

| Critério        | Mínimo | Pergunta de revisão                      |
| --------------- | -----: | ---------------------------------------- |
| Pedido concreto |   0,75 | Já existe uma necessidade identificável? |
| Intenção        |   0,65 | Qual categoria descreve o atendimento?   |
| Evidência       |   0,50 | Qual fala sustenta a classificação?      |

Com evidência insuficiente, o selo mostra **Revisar**. Os três indicadores aparecem em sequência só após a resposta. **Motivos** abre os valores, cortes e acesso ao chat. Uma segunda referência pode complementar a primeira quando tem peso de ao menos 0,20 e ambas somam 0,90 ou mais. Esses indicadores medem a classificação. A completude da ficha tem outra origem.

**Pocus · Sistema 2.** O [DeepSeek V4.1 Flash](server/ai/openrouter.ts), modelo `deepseek/deepseek-v4.1-flash-1214` via OpenRouter, propõe mudanças, próximos passos, rascunho e uma operação com gatilho, ação e parada. O contrato de qualificação aceita um estado, trecho e referência por item. O [servidor](server/timeline.ts) só conta confirmações válidas. Um valor ausente da fala citada fica incerto. Dizer que possui uma planta exige conferência humana do recebimento e da legibilidade.

### Qualificação que o atendente consegue conferir

O [padrão compartilhado](shared/qualificacao.ts) reúne ambiente, medidas, configuração, material, investimento, prazo, cidade, planta ou fotos e quem decide. Em Orçamento o divisor é nove. Em Medição o divisor é oito e Medidas informa “será coletado na visita”, sem pergunta. Para Andamento e Pós-venda, a tela informa que a qualificação não se aplica.

O percentual é o arredondamento de 100 vezes o número de itens confirmados dividido pelos itens aplicáveis. A barra apresenta percentual, contagem e nome da faixa. A faixa é informativa e preserva a etapa do cartão.

| Intervalo | Rótulo               | Fundo com texto branco |
| --------- | -------------------- | ---------------------- |
| 0 a 39%   | Inicial              | `#4E5F5A`              |
| 40 a 79%  | Em qualificação      | `#865000`              |
| 80 a 100% | Pronto para proposta | `#126046`              |

O [caso do balcão](tests/unit/qualification.test.ts) separa as duas falas. Loja, dimensões e madeira rústica dão 3 de 9. “Sim, 4 portas, 4 gavetas e 5 prateleiras internas” acrescenta configuração e resulta em 4 de 9. O substantivo “balcão” sozinho não descreve divisão interna. A verificação de vocabulário é conservadora e uma descrição incomum pode exigir revisão.

As pendências acrescentam perguntas ao rascunho com um clique. Duas redações foram ajustadas para evitar cobrar medidas de quem depende de visita e para incluir a pessoa que participa da escolha.

- **Medidas** · Você tem as medidas aproximadas do espaço? Se não tiver, a gente agenda uma medição.
- **Quem decide** · Mais alguém vai participar da escolha do projeto?

## Linha do tempo e limites de automação

A [linha do tempo](web/Timeline.tsx) usa HTML, botões e SVG. Os eventos aparecem fechados. A fala do cliente leva ao chat pelo identificador. Rascunho e proposta se expandem sob demanda. A [migração](drizzle/0003_timeline.sql) cria eventos para mensagens de clientes e bloqueia alteração e exclusão de eventos pelo banco. Uma nova decisão acrescenta uma linha vinculada à proposta original.

Uma automação pode ser sugerida, bloqueada, aprovada ou descartada. A consulta recalcula bloqueios a partir das dependências e da confirmação de arquivos. Uma decisão já gravada tem precedência. Aprovar registra a decisão humana e exibe “Nada foi executado”. A equipe revisa e envia a resposta pelo chat. Não há execução de tarefas externas, envio automático ou avanço de etapa pela IA.

## Escolhas de interface

O tema Ateliê usa verde nas ações, marfim na conversa, Manrope nos títulos e DM Sans na leitura. Tailwind CSS e CSS Grid organizam as superfícies. Os ícones Lucide acompanham textos em Atendimento, Negócios e Simulador. O foco pelo teclado, a redução de movimento e os nomes de faixa permitem navegar sem depender de animação ou cor.

No computador, a fila, a conversa e a ficha lateral permitem conferir a origem de um dado enquanto se escreve. Até 1.080 px a ficha se recolhe. Até 720 px a conversa ocupa o lugar da fila. O quadro mantém os dados de decisão visíveis, com resumo expansível e seletor de etapa em vez de arrastar cartões. O [rascunho do operador](web/Crm.tsx) pertence ao contato e dura até recarregar a página. A ficha persiste no servidor.

### Revisão 1.2.1 · Controles na ficha

O pedido de facilitar as opções dos assistentes surgiu ao testar a ficha. Próximo passo, reanálise e rascunho tinham aparência muito parecida apesar de produzirem efeitos diferentes. A solução preserva a identidade Ateliê e a leitura lado a lado.

- **Consultar.** Os [títulos dos assistentes](web/AssistantControls.tsx) são botões independentes. A seta e o estado expandido indicam o que está aberto. Histórico, próximo passo e rascunho usam `details` e `summary` nativos. Esses controles são locais e não disparam análise.
- **Conferir.** O veredito revela os motivos. A [qualificação](web/Insights.tsx) leva o foco a **Como cheguei aqui** e permite rever a origem de cada item. O atalho resolve uma dificuldade específica nas telas estreitas, onde o início do cálculo pode ficar fora da área visível.
- **Preparar.** Na lista do que falta, cada botão indica inclusão ou retirada pelo ícone e por `aria-pressed`. O [rascunho por contato](web/draft.ts) registra as perguntas que o atendente inseriu com botões. Só uma pergunta intacta, única e em linha própria pode ser retirada assim. Trechos editados ficam sob controle do atendente. O limite é de 2.000 caracteres.
- **Decidir.** Usar o rascunho exige campo livre. O [painel](web/Assistant.tsx) e a [linha do tempo](web/Timeline.tsx) tratam sugestões vazias ou com pontuação isolada como indisponíveis. Reanalisar exige uma ação separada, com indicação de espera, confirmação ou erro. Enviar a mensagem continua sendo uma decisão do atendente.

## Escopo e riscos

O exercício usa um contexto local e dados fictícios. O telefone identifica a conversa sem prova de titularidade. A ocultação de identificadores no texto é parcial. Ativar os provedores transmite conteúdo de teste e pode consumir créditos. Valores monetários ambíguos, parcelas e frete merecem conferência. Os resultados ao vivo podem variar entre execuções. Uma implantação pública exigiria autenticação, permissões, separação por empresa, política de dados e integração oficial com o canal.

O desenvolvimento teve apoio de IA na implementação, nos testes e na documentação. O escopo da versão preserva a revisão humana e inclui só o valor por etapa e exclui outros relatórios comerciais, integração real com WhatsApp e envio da entrega ao avaliador.

## Tour guiado

O catálogo em `shared/tour.ts` separa os textos das lentes Negócio e Tecnologia. `web/Tour.tsx` usa âncoras da interface, navegação por teclado, foco e armazenamento da escolha e da posição. A navegação até o simulador preserva a posição e o rascunho por sessão. O tour usa as rotas existentes e não envia mensagens nem altera a ficha. O seed acrescenta o exemplo de Lavanderia somente quando o telefone ainda não está em uso.

## Valor por etapa e retomada

O servidor identifica o tempo desde a última fala do cliente e calcula os itens pendentes e os valores legíveis. Um negócio aberto fica sinalizado após três dias; o texto de retomada permanece no rascunho até a revisão e o envio pelo atendente. Valores sem leitura inequívoca ficam a confirmar.

## Atenda primeiro

A fila de quem aguarda resposta segue uma regra do servidor, sem IA: primeiro quem tem intenção de orçamento ou medição na ficha, com a maior qualificação antes; depois, o maior tempo de espera. O motivo aparece em palavras, por exemplo "Orçamento de R$ 25 mil, 56% qualificado, esperando há 2 h". A lista de contatos recebe a intenção vigente, a porcentagem já calculada e o investimento vigente, sem consulta extra ao provedor (`server/inbox.ts`, `web/format.ts`).

## Próximos passos de produto

- Envio automático: fora do escopo porque elimina a revisão humana do texto.
- Previsão de fechamento: exigiria histórico e validação que esta demonstração ainda não tem.
- Relatórios comerciais: além do valor por etapa, dependem de requisitos e dados confiáveis.
- Arrastar cartões: foi deixado para depois para preservar navegação por teclado.
- WhatsApp real: exige integração autorizada e operação do canal.
- Login: requer gestão de usuários, sessões e permissões antes do uso em produção.
