# Moversa · Notas de versão

## 1.2

- Ficha acumulada com origem dos dados, quadro de negócios e linha do tempo.
- Qualificação, sugestões e automações com decisão humana.
- Simulador com gravações para demonstração sem credenciais.

## 1.2.1

- Controles independentes para abrir e recolher os assistentes.
- Seleção de perguntas, proteção de rascunho e navegação por teclado.
- Distinção entre análise aguardando e em execução.

## 1.2.2

- Aplicação explícita de mudança de etapa, confirmação de ganho e reabertura de negócios.
- Indicação de automações superadas e proteção contra decisão sobre propostas antigas.
- Ajustes de privacidade para preservar medidas e permitir citar pedidos com dados ocultados.
- As 12 respostas foram regravadas com as falas originais; a tentativa opcional de alterar o Pocus foi desfeita após um resultado de 13/14 no ensaio externo.

## 1.3

- Guia com duas visões, Negócio e Tecnologia, troca de visão sem perder o passo, índice de capítulos e atalhos de teclado.
- Contato de demonstração criado pelo seed, para o guia nunca depender de conversas feitas na hora.
- O guia só lê: não envia mensagem, não muda etapa e preserva o rascunho do atendente.

## 1.4

- O cartão de negócio mostra a qualificação e os dois primeiros itens que faltam perguntar; um clique leva a pergunta ao rascunho.
- Selo "Esfriando há N dias" após três dias sem fala do cliente e "Retomar conversa" com rascunho fixo, sem envio automático.
- Valor por etapa no cabeçalho das colunas, em formato curto, sem estimar negócios sem investimento confirmado.
- Fila "Atenda primeiro": orçamentos e medições antes, os mais qualificados primeiro, depois a maior espera, com o motivo em palavras.
- Ajustes de interface: botão Aplicar compacto ao lado da etapa, Reabrir negócio visível, balão do guia com navegação sempre à vista no celular, e o simulador sugere outro número quando o telefone do cenário já tem conversa.
- A bateria do navegador começa de um banco de teste limpo, o que a deixou estável e cerca de três vezes mais rápida.
- Hocus começa recolhido, com o veredito no título, para a qualificação aparecer primeiro. Hocus e Pocus ganharam os apelidos "classifica" e "sugere".
- Colunas de Negócios mais largas, com rolagem lateral quando não cabem; a faixa "Inicial" da qualificação passou a um cinza neutro.
- Abertura com o nome Moversa no primeiro acesso de cada aba, feita em HTML e CSS embutidos: aparece antes do JavaScript, dura cerca de 3 s e sai quando o app já montou. O simulador abre direto, e quem prefere menos movimento vê a abertura parada. Os testes automatizados pulam a abertura.
