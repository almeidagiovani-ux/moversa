import { z } from "zod";

export const stepSchema = z.object({
  id: z.string(),
  capitulo: z.string(),
  rota: z.enum(["central", "simulador", "fila", "atendimento", "negocios"]),
  alvo: z.string().nullable(),
  titulo: z.string(),
  negocio: z.object({ texto: z.string(), mais: z.string().optional() }),
  tecnologia: z.object({
    texto: z.string(),
    mais: z.string().optional(),
    arquivos: z.array(z.string()).min(1),
  }),
  versao: z.string().optional(),
});
export type TourStep = z.infer<typeof stepSchema>;
export const tour: TourStep[] = [
  {
    id: "visao-geral",
    capitulo: "O projeto",
    rota: "central",
    alvo: null,
    titulo: "Visão geral",
    negocio: {
      texto:
        "A loja acompanha conversas, necessidades e negócios em um só lugar. Hocus e Pocus sugerem; a equipe decide os próximos passos.",
      mais: "As conversas e os dados desta demonstração são fictícios; a decisão comercial continua com a equipe.",
    },
    tecnologia: {
      texto:
        "O simulador envia mensagens à API Fastify; PostgreSQL guarda os registros e Socket.IO avisa as telas sobre atualizações. Os provedores de IA são opcionais.",
      arquivos: ["web/main.tsx"],
      mais: "A demonstração funciona localmente; consulte os arquivos indicados para conferir cada comportamento.",
    },
  },
  {
    id: "tres-telas",
    capitulo: "O projeto",
    rota: "central",
    alvo: null,
    titulo: "Três telas",
    negocio: {
      texto:
        'Atendimento responde "quem precisa de retorno?". Negócios responde "em que etapa está a venda?". O Simulador faz o papel do cliente.',
      mais: "As conversas e os dados desta demonstração são fictícios; a decisão comercial continua com a equipe.",
    },
    tecnologia: {
      texto: "Uma SPA React com rotas por hash. /simulador é a mesma build em outra entrada.",
      arquivos: ["web/main.tsx"],
      mais: "A demonstração funciona localmente; consulte os arquivos indicados para conferir cada comportamento.",
    },
  },
  {
    id: "ia-sugere",
    capitulo: "O projeto",
    rota: "central",
    alvo: null,
    titulo: "A IA sugere",
    negocio: {
      texto:
        "Regra de ouro: nenhuma IA cria negócio, muda etapa, envia mensagem ou executa automação.",
      mais: "As conversas e os dados desta demonstração são fictícios; a decisão comercial continua com a equipe.",
    },
    tecnologia: {
      texto:
        "Isso está garantido no servidor: transações, conferência de versão da ficha e restrições no banco, não só na interface.",
      arquivos: ["web/main.tsx"],
      mais: "A demonstração funciona localmente; consulte os arquivos indicados para conferir cada comportamento.",
    },
  },
  {
    id: "stack",
    capitulo: "O projeto",
    rota: "central",
    alvo: null,
    titulo: "Stack",
    negocio: {
      texto:
        "A demonstração roda localmente com dados fictícios e pode ser iniciada com Docker Compose.",
      mais: "As conversas e os dados desta demonstração são fictícios; a decisão comercial continua com a equipe.",
    },
    tecnologia: {
      texto:
        "Node 24 e TypeScript executam a API Fastify 5. React 19, Vite e Tailwind 4 organizam as telas; PostgreSQL 17 e Drizzle persistem dados. Socket.IO atualiza abas, Zod valida entradas, Lucide fornece ícones e Vitest e Playwright verificam regras e interfaces.",
      arquivos: ["package.json", "README.md", "compose.yaml"],
      mais: "A demonstração funciona localmente; consulte os arquivos indicados para conferir cada comportamento.",
    },
  },
  {
    id: "sim-cenarios",
    capitulo: "Simulador",
    rota: "simulador",
    alvo: "sim-cenarios",
    titulo: "Cenários do simulador",
    negocio: {
      texto:
        "Seis cenários reais de loja (Cozinha, Quarto, Escritório, Banheiro, Lavanderia, Varanda) cobrem orçamento, medição, andamento e pós-venda.",
      mais: "Use os exemplos para conhecer o atendimento sem enviar mensagens por WhatsApp.",
    },
    tecnologia: {
      texto:
        "web/scenarios.ts. Os telefones são fictícios, e as falas casam com as gravações de shared/samples.json.",
      arquivos: ["web/Simulator.tsx"],
      mais: "As mensagens do simulador usam as mesmas regras de persistência e atualização da interface.",
    },
  },
  {
    id: "sim-identificacao",
    capitulo: "Simulador",
    rota: "simulador",
    alvo: "sim-identificacao",
    titulo: "Identificação",
    negocio: {
      texto: "O cliente se identifica por nome e telefone, como no WhatsApp.",
      mais: "Use os exemplos para conhecer o atendimento sem enviar mensagens por WhatsApp.",
    },
    tecnologia: {
      texto:
        "shared/chat.ts: o Zod normaliza o telefone brasileiro para +55, e o banco tem CHECK e UNIQUE no telefone.",
      arquivos: ["web/Simulator.tsx"],
      mais: "As mensagens do simulador usam as mesmas regras de persistência e atualização da interface.",
    },
  },
  {
    id: "sim-envio",
    capitulo: "Simulador",
    rota: "simulador",
    alvo: "sim-envio",
    titulo: "Envio no simulador",
    negocio: {
      texto: "Mensagem enviada aparece na hora para o atendente.",
      mais: "Use os exemplos para conhecer o atendimento sem enviar mensagens por WhatsApp.",
    },
    tecnologia: {
      texto:
        "POST /api/simulator/messages com requestId: 201 no primeiro envio, 200 na repetição e 409 em conflito. O bloqueio por contato no PostgreSQL protege envios paralelos. Socket.IO avisa sem conteúdo, e a tela relê o banco.",
      arquivos: ["web/Simulator.tsx"],
      mais: "As mensagens do simulador usam as mesmas regras de persistência e atualização da interface.",
    },
  },
  {
    id: "sim-continuar",
    capitulo: "Simulador",
    rota: "simulador",
    alvo: "sim-continuar",
    titulo: "Continuar cenário",
    negocio: {
      texto:
        "Continuar o cenário mostra o cliente corrigindo o orçamento de R$ 8 mil para R$ 6 mil.",
      mais: "Use os exemplos para conhecer o atendimento sem enviar mensagens por WhatsApp.",
    },
    tecnologia: {
      texto:
        "As gravações exigem o texto exato. Um texto diferente preserva a ficha e permite edição manual.",
      arquivos: ["web/Simulator.tsx"],
      mais: "As mensagens do simulador usam as mesmas regras de persistência e atualização da interface.",
    },
  },
  {
    id: "fila-resumo",
    capitulo: "Atendimento: fila e conversa",
    rota: "fila",
    alvo: "fila-resumo",
    titulo: "Fila de atendimento",
    negocio: {
      texto:
        "Quantas pessoas esperam resposta e quem atender primeiro: pedidos de orçamento ou medição vêm antes, os mais qualificados primeiro, e depois a maior espera.",
      mais: "O cartão Atenda primeiro diz o motivo em palavras, como o valor do orçamento, a qualificação e o tempo de espera.",
    },
    tecnologia: {
      texto:
        "waiting_since começa na primeira fala sem resposta e termina com resposta ou fechamento (server/inbox.ts). A ordem de Atenda primeiro é uma regra sem IA sobre a ficha já calculada.",
      arquivos: ["web/Crm.tsx", "web/format.ts", "server/inbox.ts"],
      mais: "As alterações de atendimento são registradas pelo servidor e propagadas às telas conectadas.",
    },
  },
  {
    id: "filtros",
    capitulo: "Atendimento: fila e conversa",
    rota: "fila",
    alvo: "filtros",
    titulo: "Filtros",
    negocio: {
      texto: "Todas, Aguardando, Não lidas e Fechadas.",
      mais: "A equipe pode consultar o histórico antes de responder a cada cliente.",
    },
    tecnologia: {
      texto: "Contagem de não lidas por last_read, numa subconsulta por contato.",
      arquivos: ["web/Crm.tsx"],
      mais: "As alterações de atendimento são registradas pelo servidor e propagadas às telas conectadas.",
    },
  },
  {
    id: "busca",
    capitulo: "Atendimento: fila e conversa",
    rota: "fila",
    alvo: "busca",
    titulo: "Busca",
    negocio: {
      texto: "Achar o cliente por nome ou telefone.",
      mais: "A equipe pode consultar o histórico antes de responder a cada cliente.",
    },
    tecnologia: {
      texto: "Filtro no cliente sobre a lista já carregada.",
      arquivos: ["web/Crm.tsx"],
      mais: "As alterações de atendimento são registradas pelo servidor e propagadas às telas conectadas.",
    },
  },
  {
    id: "conversa",
    capitulo: "Atendimento: fila e conversa",
    rota: "atendimento",
    alvo: "conversa",
    titulo: "Conversa",
    negocio: {
      texto: "Histórico completo, na ordem certa, mesmo com várias abas abertas.",
      mais: "A equipe pode consultar o histórico antes de responder a cada cliente.",
    },
    tecnologia: {
      texto: "A ordem segue a sequência do banco, e reconectar relê tudo (web/api.ts, useLive).",
      arquivos: ["web/Crm.tsx"],
      mais: "As alterações de atendimento são registradas pelo servidor e propagadas às telas conectadas.",
    },
  },
  {
    id: "status",
    capitulo: "Atendimento: fila e conversa",
    rota: "atendimento",
    alvo: "status",
    titulo: "Status",
    negocio: {
      texto: "Novo, Em atendimento e Fechado. Uma fala nova do cliente reabre a conversa fechada.",
      mais: "A equipe pode consultar o histórico antes de responder a cada cliente.",
    },
    tecnologia: {
      texto: "PATCH /api/contacts/:id/status. O enum fica no banco.",
      arquivos: ["web/Crm.tsx"],
      mais: "As alterações de atendimento são registradas pelo servidor e propagadas às telas conectadas.",
    },
  },
  {
    id: "resposta",
    capitulo: "Atendimento: fila e conversa",
    rota: "atendimento",
    alvo: "resposta",
    titulo: "Resposta",
    negocio: {
      texto:
        "O atendente escreve e envia. O rascunho é de cada contato e não se perde ao trocar de conversa.",
      mais: "A equipe pode consultar o histórico antes de responder a cada cliente.",
    },
    tecnologia: {
      texto:
        "POST /api/contacts/:id/messages. Rascunho em memória por contato (web/Crm.tsx, web/draft.ts). Recarregar descarta o texto.",
      arquivos: ["web/Crm.tsx"],
      mais: "As alterações de atendimento são registradas pelo servidor e propagadas às telas conectadas.",
    },
  },
  {
    id: "hocus-conceito",
    capitulo: "Hocus",
    rota: "atendimento",
    alvo: "hocus-conceito",
    titulo: "Conheça o Hocus",
    negocio: {
      texto:
        "Hocus identifica a intenção do cliente e aponta a fala que sustenta a classificação. É a leitura rápida do atendimento.",
      mais: "Confira sempre a fala indicada antes de tomar uma decisão comercial.",
    },
    tecnologia: {
      texto:
        "Hocus usa o modelo jev-latest da Typesafe por meio do servidor. A chave não é enviada ao navegador.",
      arquivos: ["server/ai/jev.ts"],
      mais: "A análise é opcional e pode usar uma gravação quando as chaves não estão configuradas.",
    },
  },
  {
    id: "hocus-criterios",
    capitulo: "Hocus",
    rota: "atendimento",
    alvo: "hocus-criterios",
    titulo: "Critérios do Hocus",
    negocio: {
      texto:
        'Três critérios com mínimo: pedido concreto 0,75, intenção 0,65 e evidência 0,50. Abaixo disso aparece "Revisar".',
      mais: "Confira sempre a fala indicada antes de tomar uma decisão comercial.",
    },
    tecnologia: {
      texto:
        "Valores reais devolvidos pelo modelo, revelados só depois da resposta, sem barra falsa. Os limites ficam em shared/qualificacao.ts.",
      arquivos: ["server/ai/jev.ts"],
      mais: "A análise é opcional e pode usar uma gravação quando as chaves não estão configuradas.",
    },
  },
  {
    id: "hocus-veredito",
    capitulo: "Hocus",
    rota: "atendimento",
    alvo: "hocus-veredito",
    titulo: "Veredito do Hocus",
    negocio: {
      texto: "O veredito é a categoria: Orçamento, Medição, Andamento, Pós-venda ou Outro.",
      mais: "Confira sempre a fala indicada antes de tomar uma decisão comercial.",
    },
    tecnologia: {
      texto: "Validado com Zod. Uma fala sem pedido não recebe categoria.",
      arquivos: ["server/ai/jev.ts"],
      mais: "A análise é opcional e pode usar uma gravação quando as chaves não estão configuradas.",
    },
  },
  {
    id: "hocus-motivos",
    capitulo: "Hocus",
    rota: "atendimento",
    alvo: "hocus-motivos",
    titulo: "Motivos do Hocus",
    negocio: {
      texto: "Motivos mostra os valores e leva à fala que justifica a classificação.",
      mais: "Confira sempre a fala indicada antes de tomar uma decisão comercial.",
    },
    tecnologia: {
      texto:
        "A referência é validada por posição. O servidor oculta telefone, e-mail e links antes de enviar ao modelo (redact).",
      arquivos: ["server/ai/jev.ts"],
      mais: "A análise é opcional e pode usar uma gravação quando as chaves não estão configuradas.",
    },
  },
  {
    id: "gravacao",
    capitulo: "Hocus",
    rota: "atendimento",
    alvo: "gravacao",
    titulo: "Resposta gravada",
    negocio: {
      texto: "Sem chaves, a demonstração usa respostas gravadas de verdade, identificadas na tela.",
      mais: "Confira sempre a fala indicada antes de tomar uma decisão comercial.",
    },
    tecnologia: {
      texto:
        "server/ai/replay.ts e shared/samples.json. Sem chaves, nenhuma chamada externa acontece, e há teste que conta isso.",
      arquivos: ["server/ai/jev.ts"],
      mais: "A análise é opcional e pode usar uma gravação quando as chaves não estão configuradas.",
    },
  },
  {
    id: "pocus-conceito",
    capitulo: "Pocus",
    rota: "atendimento",
    alvo: "pocus-conceito",
    titulo: "Conheça o Pocus",
    negocio: {
      texto:
        "Pocus pensa com calma: o que falta saber, o próximo passo, um rascunho de resposta e uma automação proposta.",
      mais: "As perguntas sugeridas ajudam no atendimento; cabe à equipe revisar o conteúdo antes do envio.",
    },
    tecnologia: {
      texto:
        "DeepSeek V4.1 Flash via OpenRouter, com JSON Schema estrito e temperatura 0,15. A solicitação exige provedor com retenção zero e coleta de dados desativada.",
      arquivos: ["server/ai/openrouter.ts", "web/Insights.tsx"],
      mais: "A interface exibe o que o servidor calculou e preserva as decisões humanas.",
    },
  },
  {
    id: "qualificacao",
    capitulo: "Pocus",
    rota: "atendimento",
    alvo: "qualificacao",
    titulo: "Qualificação",
    negocio: {
      texto:
        "A ficha acompanha nove itens para preparar uma proposta. Em pedidos de medição, são oito: as medidas serão colhidas na visita.",
      mais: "As perguntas sugeridas ajudam no atendimento; cabe à equipe revisar o conteúdo antes do envio.",
    },
    tecnologia: {
      texto:
        "O servidor calcula a qualificação a partir de observações com evidência validada. Medição exclui o item de medidas.",
      arquivos: ["server/timeline.ts", "shared/qualificacao.ts", "web/Insights.tsx"],
      mais: "A interface exibe o que o servidor calculou e preserva as decisões humanas.",
    },
  },
  {
    id: "faixas",
    capitulo: "Pocus",
    rota: "atendimento",
    alvo: "faixas",
    titulo: "Faixas de qualificação",
    negocio: {
      texto: "Inicial, Em qualificação e Pronto para proposta, sempre com texto além da cor.",
      mais: "As perguntas sugeridas ajudam no atendimento; cabe à equipe revisar o conteúdo antes do envio.",
    },
    tecnologia: {
      texto: "Cores com contraste AA com texto branco. bands em shared/qualificacao.ts.",
      arquivos: ["web/Insights.tsx"],
      mais: "A interface exibe o que o servidor calculou e preserva as decisões humanas.",
    },
  },
  {
    id: "perguntas",
    capitulo: "Pocus",
    rota: "atendimento",
    alvo: "perguntas",
    titulo: "Perguntas sugeridas",
    negocio: {
      texto:
        "Cada item que falta vira um botão que coloca a pergunta no rascunho e pode tirá-la de novo, sem apagar o que o atendente escreveu.",
      mais: "As perguntas sugeridas ajudam no atendimento; cabe à equipe revisar o conteúdo antes do envio.",
    },
    tecnologia: {
      texto:
        "toggleQuestion em web/draft.ts, com testes de edição manual e limite de 2.000 caracteres.",
      arquivos: ["web/Insights.tsx"],
      mais: "A interface exibe o que o servidor calculou e preserva as decisões humanas.",
    },
  },
  {
    id: "como-cheguei",
    capitulo: "Pocus",
    rota: "atendimento",
    alvo: "como-cheguei",
    titulo: "Como cheguei aqui",
    negocio: {
      texto: "Mostra de onde veio cada item, com link para a mensagem.",
      mais: "As perguntas sugeridas ajudam no atendimento; cabe à equipe revisar o conteúdo antes do envio.",
    },
    tecnologia: {
      texto:
        'A observação guarda messageId e valor literal. Um item sem prova vira "incerto" e vale zero.',
      arquivos: ["web/Insights.tsx"],
      mais: "A interface exibe o que o servidor calculou e preserva as decisões humanas.",
    },
  },
  {
    id: "proximo-passo",
    capitulo: "Pocus",
    rota: "atendimento",
    alvo: "proximo-passo",
    titulo: "Próximo passo",
    negocio: {
      texto: "Uma ação interna sugerida para o atendente.",
      mais: "As perguntas sugeridas ajudam no atendimento; cabe à equipe revisar o conteúdo antes do envio.",
    },
    tecnologia: {
      texto: "Uma resposta só com pontuação é recusada na tela (hasContent).",
      arquivos: ["web/Insights.tsx"],
      mais: "A interface exibe o que o servidor calculou e preserva as decisões humanas.",
    },
  },
  {
    id: "rascunho",
    capitulo: "Pocus",
    rota: "atendimento",
    alvo: "rascunho",
    titulo: "Rascunho sugerido",
    negocio: {
      texto:
        "Um rascunho editável. Só pode ser usado com o campo vazio, e o atendente revisa antes de enviar.",
      mais: "As perguntas sugeridas ajudam no atendimento; cabe à equipe revisar o conteúdo antes do envio.",
    },
    tecnologia: {
      texto: "O rascunho nunca é enviado sozinho. Não existe rota de envio automático.",
      arquivos: ["web/Insights.tsx"],
      mais: "A interface exibe o que o servidor calculou e preserva as decisões humanas.",
    },
  },
  {
    id: "reanalisar",
    capitulo: "Pocus",
    rota: "atendimento",
    alvo: "reanalisar",
    titulo: "Reanalisar",
    negocio: {
      texto: "Reanalisar do zero refaz a ficha, preservando as decisões humanas.",
      mais: "As perguntas sugeridas ajudam no atendimento; cabe à equipe revisar o conteúdo antes do envio.",
    },
    tecnologia: {
      texto:
        "A fila espera 5 s depois da última fala do cliente e roda uma análise por contato por vez. São no máximo 6 lotes por minuto, e a rota manual tem limite por IP (server/ai/scheduler.ts, server/analysis.ts).",
      arquivos: ["web/Insights.tsx"],
      mais: "A interface exibe o que o servidor calculou e preserva as decisões humanas.",
    },
  },
  {
    id: "ficha",
    capitulo: "Ficha do cliente",
    rota: "atendimento",
    alvo: "ficha",
    titulo: "Ficha do cliente",
    negocio: {
      texto: "Intenção, investimento, prazo, próximo passo e resumo, cada um com a fala de origem.",
      mais: "Cada informação pode ser conferida na fala que a originou.",
    },
    tecnologia: {
      texto:
        "A tabela facts guarda campo, valor, mensagem, autoria e estado (drizzle/0002_business.sql).",
      arquivos: ["server/business.ts"],
      mais: "As versões registradas permitem consultar dados anteriores sem apagá-los.",
    },
  },
  {
    id: "correcao",
    capitulo: "Ficha do cliente",
    rota: "atendimento",
    alvo: "correcao",
    titulo: "Correção do investimento",
    negocio: {
      texto:
        "Quando o cliente corrige R$ 8 mil para R$ 6 mil, o valor novo vale e o antigo fica no histórico.",
      mais: "Cada informação pode ser conferida na fala que a originou.",
    },
    tecnologia: {
      texto:
        "superseded_by liga as versões. Um índice único garante um único valor vigente por campo.",
      arquivos: ["server/business.ts"],
      mais: "As versões registradas permitem consultar dados anteriores sem apagá-los.",
    },
  },
  {
    id: "humano-protegido",
    capitulo: "Ficha do cliente",
    rota: "atendimento",
    alvo: "humano-protegido",
    titulo: "Decisão humana protegida",
    negocio: {
      texto:
        "O que o atendente edita nunca é sobrescrito pela IA. Uma divergência vira sugestão para aceitar ou descartar.",
      mais: "Cada informação pode ser conferida na fala que a originou.",
    },
    tecnologia: {
      texto:
        "A IA grava um fato pending quando o vigente é humano. A conferência de revisão evita que uma aba antiga grave por cima.",
      arquivos: ["server/business.ts"],
      mais: "As versões registradas permitem consultar dados anteriores sem apagá-los.",
    },
  },
  {
    id: "historico-ficha",
    capitulo: "Ficha do cliente",
    rota: "atendimento",
    alvo: "historico-ficha",
    titulo: "Histórico da ficha",
    negocio: {
      texto: "O histórico mostra tudo o que já mudou.",
      mais: "Cada informação pode ser conferida na fala que a originou.",
    },
    tecnologia: {
      texto: "Consultas em transação repeatable read.",
      arquivos: ["server/business.ts"],
      mais: "As versões registradas permitem consultar dados anteriores sem apagá-los.",
    },
  },
  {
    id: "linha-tempo",
    capitulo: "Linha do tempo e automações",
    rota: "atendimento",
    alvo: "linha-tempo",
    titulo: "Linha do tempo",
    negocio: {
      texto: "Cada fala, análise, rascunho e decisão aparece em ordem, fechada até alguém clicar.",
      mais: "A aprovação registra a decisão da equipe; a demonstração não executa uma automação.",
    },
    tecnologia: {
      texto: "HTML e SVG, sem canvas, para manter acessibilidade e testes (web/Timeline.tsx).",
      arquivos: ["web/Timeline.tsx"],
      mais: "A linha do tempo mantém eventos separados de mensagens e da ficha vigente.",
    },
  },
  {
    id: "imutavel",
    capitulo: "Linha do tempo e automações",
    rota: "atendimento",
    alvo: "imutavel",
    titulo: "Registro preservado",
    negocio: {
      texto: "Nada pode ser apagado ou editado: é a trilha de auditoria.",
      mais: "A aprovação registra a decisão da equipe; a demonstração não executa uma automação.",
    },
    tecnologia: {
      texto:
        "Um gatilho no PostgreSQL bloqueia UPDATE, DELETE e TRUNCATE em timeline_events (drizzle/0003_timeline.sql).",
      arquivos: ["web/Timeline.tsx"],
      mais: "A linha do tempo mantém eventos separados de mensagens e da ficha vigente.",
    },
  },
  {
    id: "automacao",
    capitulo: "Linha do tempo e automações",
    rota: "atendimento",
    alvo: "automacao",
    titulo: "Automação sugerida",
    negocio: {
      texto:
        "Uma automação proposta tem gatilho, ação e parada. Ela pode ser sugerida, bloqueada (com o motivo), aprovada ou descartada. Aprovar só registra: nada é executado.",
      mais: "A aprovação registra a decisão da equipe; a demonstração não executa uma automação.",
    },
    tecnologia: {
      texto:
        "O estado é calculado na consulta. Uma decisão é uma nova linha, e o índice único impede duas decisões.",
      arquivos: ["web/Timeline.tsx"],
      mais: "A linha do tempo mantém eventos separados de mensagens e da ficha vigente.",
    },
  },
  {
    id: "superada",
    capitulo: "Linha do tempo e automações",
    rota: "atendimento",
    alvo: "automacao",
    titulo: "Proposta superada",
    negocio: {
      texto:
        "Uma proposta antiga fica superada quando outra mais recente é registrada. Ela permanece no histórico, sem opção de aprovação.",
      mais: "A equipe pode consultar o que mudou antes de decidir sobre a proposta atual.",
    },
    tecnologia: {
      texto:
        "O estado é calculado na consulta; a API recusa a decisão sobre uma proposta superada sem alterar os eventos anteriores.",
      mais: "Uma decisão válida acrescenta um evento, preservando o histórico.",
      arquivos: ["server/timeline.ts", "web/Timeline.tsx"],
    },
  },
  {
    id: "bloqueio",
    capitulo: "Linha do tempo e automações",
    rota: "atendimento",
    alvo: "bloqueio",
    titulo: "Bloqueio de automação",
    negocio: {
      texto:
        "Uma automação que depende de planta fica bloqueada até o atendente confirmar o recebimento.",
      mais: "A aprovação registra a decisão da equipe; a demonstração não executa uma automação.",
    },
    tecnologia: {
      texto:
        "Declarar que tem a planta não comprova o recebimento, então requerArquivoRecebido exige uma confirmação humana.",
      arquivos: ["web/Timeline.tsx"],
      mais: "A linha do tempo mantém eventos separados de mensagens e da ficha vigente.",
    },
  },
  {
    id: "criar-negocio",
    capitulo: "Negócios",
    rota: "atendimento",
    alvo: "criar-negocio",
    titulo: "Criar negócio",
    negocio: {
      texto:
        "Só Orçamento e Medição viram negócio, e sempre por clique do atendente, conferindo a origem de cada campo.",
      mais: "Os valores dependem das informações confirmadas no atendimento; a equipe controla as etapas.",
    },
    tecnologia: {
      texto:
        "A API rejeita com 422 uma intenção de pós-venda, mesmo que alguém tente forçar. Um negócio aberto por contato (deals_one_open).",
      arquivos: ["web/Business.tsx"],
      mais: "O quadro lê os dados persistidos e alterações de etapa exigem uma ação humana.",
    },
  },
  {
    id: "quadro",
    capitulo: "Negócios",
    rota: "negocios",
    alvo: "quadro",
    titulo: "Quadro de negócios",
    negocio: {
      texto: "Seis etapas: Lead, Qualificado, Medição, Proposta, Ganho e Perdido.",
      mais: "Os valores dependem das informações confirmadas no atendimento; a equipe controla as etapas.",
    },
    tecnologia: {
      texto: "Cartões em CSS Grid, com seletor de etapa em vez de arrastar, para teclado e testes.",
      arquivos: ["web/Business.tsx"],
      mais: "O quadro lê os dados persistidos e alterações de etapa exigem uma ação humana.",
    },
  },
  {
    id: "cartao",
    capitulo: "Negócios",
    rota: "negocios",
    alvo: "cartao",
    titulo: "Cartão do negócio",
    negocio: {
      texto:
        "O cartão mostra os dados de decisão. Clicar no investimento abre a fala onde o cliente disse o valor.",
      mais: "Os valores dependem das informações confirmadas no atendimento; a equipe controla as etapas.",
    },
    tecnologia: {
      texto: "Link #atendimento/<id>/<messageId> com foco na mensagem.",
      arquivos: ["web/Business.tsx"],
      mais: "O quadro lê os dados persistidos e alterações de etapa exigem uma ação humana.",
    },
  },
  {
    id: "mudar-etapa",
    capitulo: "Negócios",
    rota: "negocios",
    alvo: "mudar-etapa",
    titulo: "Mudar etapa",
    negocio: {
      texto:
        "Escolha a etapa e clique em Aplicar. Ganho e Perdido pedem confirmação; um negócio encerrado pode ser reaberto.",
      mais: "Os valores dependem das informações confirmadas no atendimento; a equipe controla as etapas.",
    },
    tecnologia: {
      texto:
        "A API recebe a etapa anterior e recusa alterações concorrentes. O encerramento e a reabertura registram eventos.",
      arquivos: ["web/Business.tsx"],
      mais: "O quadro lê os dados persistidos e alterações de etapa exigem uma ação humana.",
    },
  },
  {
    id: "conversa-vs-negocio",
    capitulo: "Negócios",
    rota: "negocios",
    alvo: "conversa-vs-negocio",
    titulo: "Conversa e negócio",
    negocio: {
      texto: "Fechar a conversa não encerra o negócio, e vice-versa.",
      mais: "Os valores dependem das informações confirmadas no atendimento; a equipe controla as etapas.",
    },
    tecnologia: {
      texto: "Dois ciclos de vida independentes.",
      arquivos: ["web/Business.tsx"],
      mais: "O quadro lê os dados persistidos e alterações de etapa exigem uma ação humana.",
    },
  },
  {
    id: "pendentes-cartao",
    capitulo: "Negócios",
    rota: "negocios",
    alvo: "pendentes-cartao",
    titulo: "Itens pendentes",
    negocio: {
      texto: "Veja o que falta e prepare uma pergunta no rascunho.",
      mais: "Os valores dependem das informações confirmadas no atendimento; a equipe controla as etapas.",
    },
    tecnologia: {
      texto: "Os itens vêm da qualificação calculada e preservam o texto existente.",
      arquivos: ["shared/commercial.ts", "web/Business.tsx"],
      mais: "O quadro lê os dados persistidos e alterações de etapa exigem uma ação humana.",
    },
    versao: "1.4",
  },
  {
    id: "esfriando",
    capitulo: "Negócios",
    rota: "negocios",
    alvo: "esfriando",
    titulo: "Retomar conversa",
    negocio: {
      texto:
        "O selo destaca quem não escreve há mais de três dias; a equipe revisa antes de enviar.",
      mais: "Os valores dependem das informações confirmadas no atendimento; a equipe controla as etapas.",
    },
    tecnologia: {
      texto: "O cálculo usa a última mensagem do cliente e um texto fixo, sem envio automático.",
      arquivos: ["shared/commercial.ts", "web/Business.tsx"],
      mais: "O quadro lê os dados persistidos e alterações de etapa exigem uma ação humana.",
    },
    versao: "1.4",
  },
  {
    id: "valor-funil",
    capitulo: "Negócios",
    rota: "negocios",
    alvo: "valor-funil",
    titulo: "Valor por etapa",
    negocio: {
      texto: "Veja o total informado e quantos valores ainda precisam de confirmação.",
      mais: "Os valores dependem das informações confirmadas no atendimento; a equipe controla as etapas.",
    },
    tecnologia: {
      texto: "Somamos valores legíveis; o restante fica a confirmar, sem estimativa.",
      arquivos: ["shared/commercial.ts", "web/Business.tsx"],
      mais: "O quadro lê os dados persistidos e alterações de etapa exigem uma ação humana.",
    },
    versao: "1.4",
  },
  {
    id: "marca",
    capitulo: "Identidade visual",
    rota: "central",
    alvo: null,
    titulo: "Identidade visual",
    negocio: {
      texto:
        "Tema Ateliê: verde nas ações, marfim na conversa, âmbar e cinza só na qualificação. Transmite uma marcenaria cuidadosa, não um banco.",
      mais: "Cores e texto trabalham juntos para facilitar a leitura em telas de tamanhos diferentes.",
    },
    tecnologia: {
      texto: "Tokens de cor em web/style.css (--color-*), com Tailwind CSS 4.",
      arquivos: ["web/style.css"],
      mais: "Os estilos e fontes são parte da aplicação, sem exigir um serviço externo para carregá-los.",
    },
  },
  {
    id: "tipografia",
    capitulo: "Identidade visual",
    rota: "central",
    alvo: null,
    titulo: "Tipografia",
    negocio: {
      texto: "Manrope destaca os títulos, enquanto DM Sans favorece a leitura das conversas.",
      mais: "Cores e texto trabalham juntos para facilitar a leitura em telas de tamanhos diferentes.",
    },
    tecnologia: {
      texto:
        "Fontes variáveis locais via @fontsource-variable, com font-display: swap e sem CDN externa.",
      arquivos: ["web/style.css"],
      mais: "Os estilos e fontes são parte da aplicação, sem exigir um serviço externo para carregá-los.",
    },
  },
  {
    id: "icones-e-responsivo",
    capitulo: "Identidade visual",
    rota: "central",
    alvo: null,
    titulo: "Ícones e telas",
    negocio: {
      texto:
        "Ícones sempre com texto. O app funciona no celular do vendedor e no computador da loja.",
      mais: "Cores e texto trabalham juntos para facilitar a leitura em telas de tamanhos diferentes.",
    },
    tecnologia: {
      texto:
        "Lucide. Pontos de quebra em 1.080 px (a ficha se recolhe) e 720 px (a conversa ocupa a tela), verificados de 320 a 1.920 px.",
      arquivos: ["web/style.css"],
      mais: "Os estilos e fontes são parte da aplicação, sem exigir um serviço externo para carregá-los.",
    },
  },
  {
    id: "seguranca",
    capitulo: "Qualidade, segurança e implantação",
    rota: "central",
    alvo: null,
    titulo: "Segurança",
    negocio: {
      texto:
        "Dados fictícios, uso local e IA opcional. Para produção, faltam login, permissões e WhatsApp oficial.",
      mais: "Esta é uma demonstração local; implantação em produção precisa de controles adicionais.",
    },
    tecnologia: {
      texto:
        "O servidor só aceita Host e Origin locais, só aceita corpo JSON até 16 KB, tem limite de taxa e não guarda conteúdo do provedor nos erros. As chaves ficam só no servidor.",
      arquivos: ["README.md"],
      mais: "Os testes e as instruções de execução registram o que foi verificado e suas limitações.",
    },
  },
  {
    id: "testes",
    capitulo: "Qualidade, segurança e implantação",
    rota: "central",
    alvo: null,
    titulo: "Testes",
    negocio: {
      texto: "O que foi provado e como alguém pode repetir.",
      mais: "Esta é uma demonstração local; implantação em produção precisa de controles adicionais.",
    },
    tecnologia: {
      texto:
        "npm run qa: unidade, HTTP + PostgreSQL real e navegador em 360 e 1440 px, com uma rodada registrada com assinatura SHA-256.",
      arquivos: ["README.md"],
      mais: "Os testes e as instruções de execução registram o que foi verificado e suas limitações.",
    },
  },
  {
    id: "implantacao",
    capitulo: "Qualidade, segurança e implantação",
    rota: "central",
    alvo: null,
    titulo: "Implantação",
    negocio: {
      texto: "Sobe com um comando, com exemplos prontos.",
      mais: "Esta é uma demonstração local; implantação em produção precisa de controles adicionais.",
    },
    tecnologia: {
      texto:
        "Docker Compose com PostgreSQL 17, healthchecks, migrações e seed idempotente. Testado em Linux limpo.",
      arquivos: ["README.md"],
      mais: "Os testes e as instruções de execução registram o que foi verificado e suas limitações.",
    },
  },
  {
    id: "tour",
    capitulo: "Qualidade, segurança e implantação",
    rota: "central",
    alvo: null,
    titulo: "O guia",
    negocio: {
      texto:
        "Este guia faz parte do produto: mostra como a solução seria implantada e explicada a um cliente.",
      mais: "Esta é uma demonstração local; implantação em produção precisa de controles adicionais.",
    },
    tecnologia: {
      texto: "shared/tour.ts + web/Tour.tsx, sem biblioteca externa, e por quê.",
      arquivos: ["README.md"],
      mais: "Os testes e as instruções de execução registram o que foi verificado e suas limitações.",
    },
  },
  {
    id: "fim",
    capitulo: "Qualidade, segurança e implantação",
    rota: "central",
    alvo: null,
    titulo: "Continue explorando",
    negocio: {
      texto: "Convite para recomeçar pela outra lente ou explorar o app.",
      mais: "Esta é uma demonstração local; implantação em produção precisa de controles adicionais.",
    },
    tecnologia: {
      texto:
        "Escolha a outra lente para revisar os mesmos passos ou feche o guia e explore o aplicativo.",
      arquivos: ["README.md"],
      mais: "Os testes e as instruções de execução registram o que foi verificado e suas limitações.",
    },
  },
];
