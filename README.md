# Moversa 1.4

As [notas de versão](docs/VERSOES.md) descrevem os controles de Hocus e Pocus e a evolução do produto.

Um simulador de WhatsApp e um CRM de móveis planejados. O cliente informa nome e telefone, a API persiste a mensagem e o atendente recupera o histórico, responde e organiza negócios. Para iniciar com Docker Compose e a porta 4310 livre, execute na raiz

```sh
docker compose up
```

Abra [Atendimento](http://127.0.0.1:4310/), [Negócios](http://127.0.0.1:4310/#negocios) e [Simulador](http://127.0.0.1:4310/simulador) em abas separadas. Na primeira execução o Compose baixa as imagens, prepara o PostgreSQL e carrega exemplos. O [QA](docs/QA.md) registra os ensaios em Windows e Linux.

![Negócios com um exemplo fictício em cada etapa](docs/preview/negocios.png)

## Uma demonstração em três minutos, sem chaves

1. Abra o app e escolha uma lente do **Guia**, ou selecione **Explorar sem guia**. Os links `?guia=negocio` e `?guia=tecnologia` abrem a lente escolhida.
2. Em **Atendimento**, o cartão **Atenda primeiro** indica quem responder agora e por quê: pedidos de orçamento ou medição vêm antes, os mais qualificados primeiro, e depois a maior espera.
3. Em **Negócios**, confira os valores por etapa e selecione **Retomar conversa** em um cartão esfriando. Revise o rascunho antes de enviar. Clique no investimento para conferir a fala que justifica o valor; para mudar uma etapa, escolha-a e clique em **Aplicar**.
4. No **Simulador**, escolha **Lavanderia** e **Abrir conversa**. Como o guia já usa o telefone desse cenário, o simulador sugere outro número fictício para a conversa começar do zero. Clique em **Usar um pedido de exemplo** e envie com Enter, sem editar.
5. No **Atendimento**, abra a conversa. Em tela pequena, expanda **Hocus e Pocus**. A gravação identifica Orçamento e mostra 2 de 9 itens confirmados. Confira a evidência em **Motivos**. Escreva uma saudação no campo de resposta sem enviar.
6. No simulador, abra **Continuar cenário** e **Preparar segunda mensagem**. Envie sem editar. O investimento passa de R$ 8 mil para R$ 6 mil. As medidas elevam a qualificação de 22% para 33%. O valor anterior permanece no histórico da ficha.
7. Clique em **Prazo** e **Cidade**. As perguntas entram depois da saudação. Clique em **Prazo** outra vez para retirar só essa pergunta. Abra **Rascunho sugerido** e confira que o sistema protege sua resposta. Revise e envie a mensagem na conversa. Ela aparece na aba do cliente, e a ficha permanece após recarregar.
8. Na ficha, clique em **Criar negócio** e confira a origem de cada campo antes de confirmar. A etapa começa em Lead. O status da conversa pode mudar separadamente.
9. Em **Linha do tempo**, abra uma automação. Aprovar ou descartar apenas registra a escolha. Para ver uma proposta bloqueada, abra essa mesma aba antes da segunda mensagem ou experimente o cenário **Cozinha**.

Use os títulos **Hocus** e **Pocus** para recolher cada seção. O botão **Qualificação** leva à explicação do cálculo. Mais abaixo, abra **Histórico da ficha**, **Próximo passo sugerido** ou **Rascunho sugerido**. A resposta em edição fica na memória desta aba até o envio ou a recarga da página.

![Hocus e Pocus após a correção de orçamento](docs/preview/painel-1440.png)

Há [12 respostas gravadas](shared/samples.json) em seis cenários com Jev e DeepSeek. A reprodução exige o texto exato das falas do cliente. Uma fala diferente preserva a ficha anterior e permite edição manual. Para começar à mão, use **Preencher ficha**, indique a intenção comercial e salve. Andamento e Pós-venda ficam no Atendimento.

## Alternativa com Node e PostgreSQL locais

Use Node 24, npm e PostgreSQL 17. Crie um banco vazio para o app com permissão para criar tabelas e funções. Copie `.env.example` para `.env` e ajuste `DATABASE_URL` ao banco. Os exemplos fictícios são opcionais no modo nativo.

```sh
npm ci
npm run db:migrate
npm run db:seed
npm run build
npm start
```

Para desenvolvimento, substitua os dois últimos comandos por `npm run dev`. Para análise ao vivo, configure `TYPESAFE_API_KEY` e `OPENROUTER_API_KEY` somente no servidor local e reinicie. Cada nova sequência de mensagens do cliente pode consumir créditos. O Compose inicia sem credenciais de IA. Para encerrar os serviços e manter o volume, use `docker compose down`.

## Por que esta stack

- React e Vite permitem apresentar CRM e simulador na mesma aplicação. TypeScript e Zod compartilham os contratos de entrada e validam dados recebidos em execução.
- Fastify expõe o recebimento das mensagens em HTTP. PostgreSQL coordena reentregas e gravações concorrentes por contato. Drizzle aplica as migrações versionadas.
- Socket.IO avisa quando há mudanças. Cada aba consulta o estado persistido, inclusive ao reconectar.
- Tailwind CSS reúne os tokens da interface. CSS Grid adapta conversa, ficha e quadro. Lucide acompanha os rótulos para facilitar a leitura rápida.

O [SDD](SDD.md) explica o pedido, as decisões e os limites. O [QA](docs/QA.md) traz os testes reproduzíveis, a matriz de aceite e as capturas. O exercício é local, com dados fictícios e canal simulado. Não há acesso ao WhatsApp real.
