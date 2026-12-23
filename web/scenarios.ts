export type Scenario = {
  room: string;
  title: string;
  name: string;
  phone: string;
  opening: string;
  followUp: string;
  check: string;
};

// Entradas de demonstração. O servidor recebe somente o texto efetivamente enviado.
export const scenarios: Scenario[] = [
  {
    room: "Cozinha",
    title: "Orçamento com planta",
    name: "Camila Silva",
    phone: "(19) 90000-0020",
    opening:
      "Quero um orçamento para uma cozinha planejada em Limeira. Tenho a planta e posso investir até R$ 25 mil.",
    followUp:
      "Acabei de enviar a planta. Preciso da cozinha antes de março. Conseguem conferir o arquivo?",
    check:
      "Diferenciar ter a planta de relatar o envio. A equipe ainda precisa conferir o arquivo.",
  },
  {
    room: "Quarto",
    title: "Visita e medição",
    name: "Diego Tavares",
    phone: "(19) 90000-0021",
    opening:
      "Podem visitar meu apartamento para medir o quarto? Quero um armário de parede inteira. Tenho a sexta à tarde livre.",
    followUp: "Mudou minha agenda. Só consigo na segunda de manhã. Podem verificar?",
    check: "Usar a disponibilidade mais recente e pedir confirmação da equipe antes de reservar.",
  },
  {
    room: "Escritório",
    title: "Instalação em andamento",
    name: "Leila Matos",
    phone: "(19) 90000-0022",
    opening:
      "Já fechei os móveis do escritório. Qual é a previsão de montagem? A equipe volta para cá na quinta.",
    followUp:
      "Achei o número do pedido, é MOV-204. Preciso confirmar o acesso ao prédio com a portaria.",
    check: "Encaminhar a consulta à montagem sem prometer data. Quinta é uma restrição do cliente.",
  },
  {
    room: "Banheiro",
    title: "Assistência após a entrega",
    name: "Rita Lima",
    phone: "(19) 90000-0023",
    opening:
      "Depois da instalação, a porta do armário do banheiro começou a raspar. Como peço assistência?",
    followUp: "Já tenho fotos e o pedido MOV-321. A instalação foi no mês passado.",
    check:
      "Sugerir uma triagem técnica. Não confirmar cobertura de garantia ou cobrar um conserto.",
  },
  {
    room: "Lavanderia",
    title: "Mudança de orçamento",
    name: "Paulo Motta",
    phone: "(19) 90000-0024",
    opening:
      "Queria orçar um armário de lavanderia. Meu limite é R$ 8 mil. Ainda não tenho medidas.",
    followUp:
      "Corrigindo o limite, agora consigo até R$ 6 mil. O espaço mede 2 m por 1,5 m. Dá para começar com essas medidas?",
    check: "Preservar o histórico e conferir se a nova análise abandona o valor anterior.",
  },
  {
    room: "Varanda",
    title: "Pedido em aberto",
    name: "Lívia Castro",
    phone: "(19) 90000-0025",
    opening: "Bom dia, vocês podem me ajudar?",
    followUp:
      "É para uma varanda gourmet semiaberta. Queria um orçamento para o balcão e saber quais materiais combinam com esse uso.",
    check:
      "Começar com uma pergunta de esclarecimento. Só propor um fluxo após aparecer um pedido concreto.",
  },
];
