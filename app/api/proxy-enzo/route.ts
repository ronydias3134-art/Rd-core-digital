const RAW_CANDIDATES: Array<
  Omit<
    EnzoQueueItem,
    "similarityScore" | "matchReason" | "emailSubject" | "emailBody"
  >
> = [
  {
    id: "task-1",
    company_name: "Nordic OaaS Growth Studio",
    decision_maker: "Mikkel Lind",
    email: "ronydias3134@gmail.com",
    website: "https://nordicoaasgrowth.example",
    status: "pending",
    notes:
      "Mercado externo — operação OaaS e produtos digitais com automação de funil e workflows.",
    objective:
      "Selecionada por alta afinidade com operação OaaS e automação em mercados externos.",
  },
  {
    id: "task-2",
    company_name: "Kestrel Digital Ops Ltd",
    decision_maker: "Hannah Reid",
    email: "ops@kestreldigital.example",
    website: "https://kestreldigital.example",
    status: "pending",
    notes:
      "Mercado externo — operação OaaS focada em automação de processos e receita recorrente.",
    objective:
      "Validar oportunidade externa e avançar para a próxima tarefa da fila.",
  },
  {
    id: "task-3",
    company_name: "Verbena Workflow Labs",
    decision_maker: "Lucas Meyer",
    email: "lucas@verbenaworkflow.example",
    website: "https://verbenaworkflow.example",
    status: "pending",
    notes:
      "Mercado externo — equipa digital com foco em operações OaaS e automação B2B.",
    objective:
      "Decidir Sim ou Não e chamar a tarefa seguinte na fila do Enzo.",
  },
  {
    id: "task-4",
    company_name: "Brightline MicroOaaS Co",
    decision_maker: "Claire Bennett",
    email: "claire@brightlinemicrooaas.example",
    website: "https://brightlinemicrooaas.example",
    status: "pending",
    notes:
      "Mercado externo — criação de produtos digitais e automação de aquisição OaaS.",
    objective:
      "Avaliar afinidade com ecossistema OaaS externo.",
  },
];
