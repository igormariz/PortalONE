import type { ManualModule } from './types';

export const moduleEventosDetalhe: ManualModule = {
  slug: 'eventos-detalhe',
  order: 7,
  group: 'Operação',
  title: 'Eventos & Detalhe do Evento',
  shortTitle: 'Eventos & Detalhe',
  description:
    'Lista operacional de eventos e a tela completa de detalhe (/eventos/:id): status, janela logística, contrato e projeto de venda, dados operacionais, técnica e atrações, timeline de anotações, histórico de status e resumo de Logística & Armazém.',
  icon: 'calendar-check',
  accent: 'emerald',
  estimatedMinutes: 13,
  lastUpdated: '2026-12-29',
  routes: ['/eventos', '/eventos/:id'],
  permissions: ['events:read', 'events:manage', 'records:delete (excluir evento)'],
  audiences: ['Produção', 'Logística', 'Coordenação', 'Gestores'],
  overviewKeywords: [
    'eventos',
    'detalhe do evento',
    'lista de eventos',
    'status do evento',
    'planejamento',
    'confirmado',
    'em execução',
    'finalizado',
    'cancelado',
    'janela logística',
    'timeline',
    'histórico de status',
    'contrato',
    'projeto de venda',
    'dados operacionais',
    'técnica e atrações',
    'excluir evento',
  ],
  sections: [
    {
      id: 'lista-eventos',
      title: 'Lista de Eventos (/eventos)',
      lead:
        'A rota /eventos exibe o eyebrow OPERAÇÃO DE EVENTOS e o título “Eventos”. Cada evento é mostrado em tabela no desktop e em cartões no celular, com código (ex.: E00001), nome, cliente/local, data, janela logística, produtor/colaboradores, status e ações.',
      paragraphs: [
        'O item Eventos aparece no menu lateral quando o usuário tem events:read ou events:manage e não possui permissão de CRM; usuários de CRM acessam /eventos pelo botão Eventos no CRM ou pela URL.',
        'A lista é filtrada por escopo e por permissão: sem crm:view_all o usuário vê apenas os próprios eventos e aqueles em que é colaborador. O botão Atualizar e o realtime mantêm a lista sincronizada com eventos, listas, equipe, logística e contratos.',
      ],
      images: [
        {
          id: 'eventos-lista',
          file: 'eventos.png',
          alt: 'Lista de Eventos com filtros e tabela de eventos.',
          caption:
            'Lista de Eventos: filtros de busca, status do evento, status do contrato, escopo, janela logística, produtor e período; tabela com Evento, Cliente / Local, Data do evento, Janela logística, Produtor / Colab, Status e Ações.',
          viewport: 'desktop',
        },
      ],
      fields: [
        {
          name: 'Buscar por código (ex.: E00001 ou 1), evento, cliente ou local...',
          type: 'Campo de texto',
          required: 'Não',
          rules: 'Busca com debounce por código seco/completo, nome do evento, cliente e local.',
        },
        {
          name: 'Status do evento',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções Todos os status, Planejamento, Em execução, Finalizado e Cancelado.',
        },
        {
          name: 'Status do contrato',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções Todos os contratos, Aguardando contrato, Em elaboração, Pronto e Assinado.',
        },
        {
          name: 'Escopo',
          type: 'Botões (Todos / Meus eventos / Em colab)',
          required: 'Não',
          rules: 'Filtra por participação do usuário: todos os permitidos, apenas produtor ou colaborador.',
        },
        {
          name: 'Janela logística',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções Todas, Pendente e Definida.',
        },
        {
          name: 'Produtor',
          type: 'Seletor com busca',
          required: 'Não',
          rules: 'Visível para quem pode ver todos os eventos (crm:view_all). Placeholder “Todos os produtores”.',
        },
        {
          name: 'Data inicial / Data final',
          type: 'Seletores de data',
          required: 'Não',
          rules: 'Filtram o período do evento (início do dia na data inicial e fim do dia na data final).',
        },
      ],
      statuses: [
        {
          label: 'PLANEJAMENTO',
          kind: 'Status do evento',
          meaning: 'Evento planejado, ainda não confirmado/em execução.',
          tone: 'zinc',
        },
        {
          label: 'CONFIRMADO',
          kind: 'Status do evento',
          meaning: 'Evento confirmado (status disponível no ciclo de status).',
          tone: 'sky',
        },
        {
          label: 'EM_EXECUCAO',
          kind: 'Status do evento',
          meaning: 'Evento em execução (botão Iniciar execução no detalhe).',
          tone: 'amber',
        },
        {
          label: 'FINALIZADO',
          kind: 'Status do evento',
          meaning: 'Evento finalizado; badge de ciclo de vida “Evento concluído” e edição bloqueada.',
          tone: 'emerald',
        },
        {
          label: 'CANCELADO',
          kind: 'Status do evento',
          meaning: 'Evento cancelado; bloqueia edição e tem precedência no ciclo de vida (“Evento cancelado”).',
          tone: 'rose',
        },
      ],
      bullets: [
        'Badges da lista: Viagem (âmbar), badge de ciclo de vida (lifecycleLabel), tags paralelas, status do contrato (Aguardando contrato / Em elaboração / Pronto / Assinado / Cancelado) e colaboradores (até 3 chips “Colab · nome” + “+N”).',
        'Janela logística: exibe Saída e Retorno quando definida ou a badge “Janela pendente”.',
        'Ações: Abrir (ou clique no card) e Excluir evento (somente com records:delete). A exclusão pede confirmação no diálogo Excluir evento e grava snapshot na Auditoria; eventos com equipamentos em campo são bloqueados.',
        'Paginação com botões Anterior / Próxima e contador de páginas.',
      ],
    },
    {
      id: 'detalhe-cabecalho',
      title: 'Detalhe do evento: cabeçalho e ações de status',
      lead:
        'A rota /eventos/:id mostra o nome do evento como título, com o eyebrow OPERAÇÃO DE EVENTOS e a descrição “{eventCode} · {tipo} · {leadCode}”. Os botões do cabeçalho são Voltar, Abrir lead (quando há permissão de CRM), Excluir evento (somente com records:delete).',
      paragraphs: [
        'O cartão principal reúne código do evento, badge do ciclo de vida, tags paralelas, badge Viagem e o contrato atual (número) ou “Aguardando contrato”. À direita ficam os botões de transição de status permitidos para o evento.',
        'Eventos terminais (FINALIZADO ou CANCELADO) exibem o aviso “Este evento está {status} e não pode mais ser editado.” e bloqueiam os formulários de janela, dados operacionais e timeline.',
      ],
      images: [
        {
          id: 'evento-detalhe',
          file: 'evento-detalhe.png',
          alt: 'Detalhe do evento com cabeçalho, janela logística, contrato, dados operacionais e histórico.',
          caption:
            'Detalhe do Evento: cartão de cabeçalho com badges e botões de status, Janela logística, Contrato e projeto de venda, Dados operacionais com Técnica & Atrações, Timeline do evento, resumo Equipamentos & Logística e Histórico de status.',
          viewport: 'desktop',
        },
      ],
      actions: [
        {
          label: 'Voltar',
          location: 'Cabeçalho do detalhe',
          behavior: 'Navega para /eventos.',
        },
        {
          label: 'Abrir lead',
          location: 'Cabeçalho do detalhe (com permissão de CRM)',
          behavior: 'Abre /crm?leadId={leadId} no detalhe do lead de origem.',
        },
        {
          label: 'Excluir evento',
          location: 'Cabeçalho do detalhe (somente com records:delete)',
          behavior:
            'Abre o diálogo de exclusão permanente. Remove demandas e alocações não retiradas com segurança; bloqueia se houver equipamentos em campo. Após excluir, volta para /eventos.',
          conditions: 'Exige records:delete e evento sem equipamentos em campo.',
        },
        {
          label: 'Iniciar execução / Finalizar evento / Cancelar evento / Mover para {status}',
          location: 'Cartão de cabeçalho (status permitidos)',
          behavior:
            'Abre o diálogo de confirmação da transição. Em Cancelar evento, exige o Motivo do cancelamento *. Confirmar altera o status e registra no histórico.',
          conditions: 'Exige permissão de edição no evento e status não terminal.',
        },
        {
          label: 'Recarregar',
          location: 'Banner de erro do detalhe',
          behavior: 'Tenta carregar o evento novamente.',
        },
      ],
      fields: [
        {
          name: 'Motivo do cancelamento *',
          type: 'Área de texto',
          required: 'Sim ao cancelar o evento',
          rules: 'Até 2000 caracteres. Exibido no diálogo Cancelar evento; a API rejeita cancelamento sem motivo.',
        },
      ],
      commonErrors: [
        {
          question: 'Por que não vejo o botão Excluir evento?',
          answer: 'A exclusão exige a permissão records:delete. Sem ela o botão não é exibido e a rota retorna 403.',
        },
        {
          question: '“Este evento está Finalizado e não pode mais ser editado.”',
          answer: 'Eventos finalizados ou cancelados são somente leitura. Para corrigir dados operacionais, use o fluxo de outro registro permitido ou fale com o administrador.',
        },
      ],
    },
    {
      id: 'janela-logistica',
      title: 'Janela logística',
      lead:
        'O cartão Janela logística guarda a Saída do armazém e o Retorno ao armazém definidos pela Logística. É essa janela que protege a reserva física de equipamentos contra sobreposição entre eventos.',
      fields: [
        {
          name: 'Saída do armazém',
          type: 'Seletor de data e hora (DateTimePicker)',
          required: 'Sim',
          rules: 'Placeholder “Selecione a saída”. Exige data/hora válida; usada como início da reserva.',
        },
        {
          name: 'Retorno ao armazém',
          type: 'Seletor de data e hora (DateTimePicker)',
          required: 'Sim',
          rules: 'Placeholder “Selecione o retorno”. Deve ser posterior à saída.',
        },
      ],
      actions: [
        {
          label: 'Salvar janela logística',
          location: 'Formulário Janela logística',
          behavior:
            'Valida e grava a janela; a linha de resumo passa a mostrar a janela atual, quem atualizou e quando.',
          conditions: 'Disponível quando o evento não está terminal e o usuário pode editar o evento.',
        },
      ],
      statuses: [
        {
          label: 'Aguardando definição pela Logística',
          kind: 'Badge de janela',
          meaning: 'O evento ainda não tem saída e retorno definidos; aparece também como “Janela pendente” na lista e na Logística.',
          tone: 'amber',
        },
      ],
      bullets: [
        'Sem janela definida, a Logística não consegue enviar a Lista 01 ao Armazém e a alocação física com proteção anti-overbooking fica bloqueada.',
        'Alterar a janela na Logística também atualiza este cartão e publica em tempo real (logistics_events, logistics_team, coordinator, events).',
      ],
    },
    {
      id: 'contrato-projeto',
      title: 'Contrato e projeto de venda',
      lead:
        'O cartão Contrato e projeto de venda mostra o lead de origem, o valor do orçamento aprovado, o contrato atual (se houver) e os PDFs de projeto de venda anexados no CRM.',
      bullets: [
        'Lead de origem exibido em badge “Lead {leadCode}” e, quando houver, badge com o valor do orçamento aprovado.',
        'Contrato: número (ex.: ONE-2026-0001), status atual (Rascunho, Aguardando aprovação, Aprovado, aguardando assinatura, Assinado, Cancelado), data de assinatura/aprovação e botão Abrir contrato (quando o usuário tem acesso ao contrato).',
        'Sem contrato, mostra “Aguardando contrato no Adm/Financeiro.” e a badge “Aguardando contrato” no cabeçalho.',
        'Projeto de venda (CRM): lista as versões de projeto anexadas no lead, com nome do arquivo, versão (v01, v02...) e data; o botão de download baixa o PDF via blob autenticado.',
      ],
      actions: [
        {
          label: 'Abrir contrato',
          location: 'Cartão Contrato e projeto de venda',
          behavior: 'Navega para /contratos/:id (detalhe do contrato) quando o contrato permite visualização.',
        },
        {
          label: 'Baixar projeto de venda {arquivo}',
          location: 'Lista de projetos de venda',
          behavior: 'Baixa o PDF de projeto de venda do CRM via rota autenticada.',
        },
      ],
      tips: [
        {
          title: 'Projeto de venda x projeto técnico',
          body:
            'O projeto de venda vem do CRM (orçamento/proposta comercial). O projeto técnico operacional é versionado pela Logística em /logistica/eventos/:id e aparece no Coordenador para download em PDF.',
        },
      ],
    },
    {
      id: 'dados-operacionais',
      title: 'Dados operacionais, Técnica & Atrações',
      lead:
        'O cartão Dados operacionais concentra os dados editáveis do evento e o bloco Técnica & Atrações. Exibe também a badge de Complexidade do evento, quando cadastrada.',
      fields: [
        {
          name: 'Nome do evento *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Obrigatório no envio do formulário.',
        },
        {
          name: 'Início do evento *',
          type: 'Seletor de data e hora',
          required: 'Sim',
          rules: 'Placeholder “Selecione o início”; sem opção de limpar.',
        },
        {
          name: 'Término do evento *',
          type: 'Seletor de data e hora',
          required: 'Sim',
          rules: 'Placeholder “Selecione o término”; deve ser posterior ao início.',
        },
        {
          name: 'Local *',
          type: 'Seletor com busca',
          required: 'Sim',
          rules: 'Placeholder “Selecione o local”, busca “Buscar local...”. Ao trocar o local, o campo Evento é viagem é pré-preenchido conforme o local.',
        },
        {
          name: 'Evento é viagem',
          type: 'Interruptor',
          required: 'Não',
          rules: 'Quando ligado, marca o evento como viagem (badge Viagem em todas as telas). Pré-preenchido pelo local quando o local é marcado como Local de viagem.',
        },
        {
          name: 'Tipo de evento *',
          type: 'Seletor',
          required: 'Sim',
          rules: 'Lista os tipos de evento ativos.',
        },
        {
          name: 'Produtor responsável',
          type: 'Seletor com busca',
          required: 'Não',
          rules: 'Visível para quem tem crm:view_all. Placeholder “Selecione o produtor”.',
        },
        {
          name: 'Linha do evento',
          type: 'Seletor de opção única',
          required: 'Não',
          rules: 'Máximo de uma linha do evento; clique novamente para desmarcar.',
        },
        {
          name: 'Colaboradores (Colab)',
          type: 'Seletor múltiplo de usuários',
          required: 'Não',
          rules: 'Chips removíveis (aria “Remover colaborador”) + seletor “Adicionar colaborador...” / busca “Buscar colaborador...”. Colaboradores podem visualizar e editar o evento.',
        },
        {
          name: 'Observações operacionais / briefing técnico',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres.',
        },
        {
          name: 'Vídeo / PISO LIGHT WAY / PIXEL LINE',
          type: 'Áreas de texto (Técnica & Atrações)',
          required: 'Não',
          rules: 'Até 5000 caracteres cada, com placeholders de exemplo. Também editáveis pelo CRM e pela Agenda.',
        },
        {
          name: 'DJ / VJ / Banda',
          type: 'Seletor PF/PJ com texto livre',
          required: 'Não',
          rules: 'Vincula um cadastro PF/PJ ou usa o texto digitado sem vínculo.',
        },
      ],
      actions: [
        {
          label: 'Salvar alterações',
          location: 'Rodapé do formulário Dados operacionais',
          behavior: 'Grava os dados do evento e exibe a confirmação; exibe spinner durante o salvamento.',
          conditions: 'Somente para quem pode editar o evento e quando ele não está terminal.',
        },
      ],
      commonErrors: [
        {
          question: 'Os campos estão desabilitados',
          answer: 'O evento está Finalizado/Cancelado ou o seu perfil não tem permissão de edição sobre ele.',
        },
      ],
    },
    {
      id: 'timeline-historico',
      title: 'Timeline, Histórico de status e Integração Logística & Armazém',
      lead:
        'Na parte inferior do detalhe ficam três blocos de acompanhamento: Timeline do evento (anotações entre produção e logística), Histórico de status (event logs/auditoria do ciclo) e o cartão Equipamentos & Logística com o resumo vivo de demandas, reservas, expedição e retorno.',
      bullets: [
        'Timeline do evento: campo “Nova anotação operacional” (placeholder “Recados entre produção e logística...”) e botão Adicionar anotação. Cada anotação exibe título, tipo, data/hora, autor e número de sequência (#seq).',
        'Histórico de status: componente próprio com o título “Histórico de status”, carregando os logs de status (categoria, código de status, título, data/hora — incluindo registro manual de data/hora quando permitido), com botão para ver o histórico completo.',
        'Equipamentos & Logística: cartão com eyebrow INTEGRAÇÃO ARMAZÉM & LOGÍSTICA, botão Abrir na Logística (quando há permissão de Logística), indicadores Demandados, Alocados, Em campo, Devolvidos e Avariados, barra de progresso Alocados/Demandados, status da lista de equipamentos e badge “Revisada após envio” quando a lista foi reenviada.',
        'O cartão mostra também “Armazém: {saída} → {retorno}” ou “Janela logística pendente”. Sem permissão de Logística, informa que o resumo não está disponível e mantém a janela logística acima.',
      ],
      fields: [
        {
          name: 'Nova anotação operacional',
          type: 'Área de texto',
          required: 'Não (texto vazio é ignorado)',
          rules: 'Placeholder “Recados entre produção e logística...”. Enviada ao clicar em Adicionar anotação.',
        },
      ],
      actions: [
        {
          label: 'Adicionar anotação',
          location: 'Formulário Timeline do evento',
          behavior: 'Registra a anotação na timeline do evento e limpa o campo; mostra spinner enquanto salva.',
        },
        {
          label: 'Abrir na Logística',
          location: 'Cartão Equipamentos & Logística',
          behavior: 'Navega para /logistica/eventos/:id.',
          conditions: 'Visível com permissão de leitura de Logística.',
        },
      ],
      tips: [
        {
          title: 'Linha do tempo em tempo real',
          body:
            'O histórico de status e o resumo de logística se atualizam via SSE; ao registrar checkpoints no Coordenador, movimentar listas no Armazém ou alterar a janela na Logística, o detalhe reflete o novo estado sem recarregar.',
        },
      ],
    },
  ],
};
