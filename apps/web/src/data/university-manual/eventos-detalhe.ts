import type { ManualModule } from './types';

export const moduleEventosDetalhe: ManualModule = {
  slug: 'eventos-detalhe',
  order: 7,
  group: 'Operação',
  title: 'Eventos e Detalhe do Evento',
  shortTitle: 'Eventos e Detalhe',
  description:
    'Lista de eventos e a tela completa de cada evento: status, janela logística, contrato e projeto de venda, dados operacionais, técnica e atrações, anotações, histórico de status e resumo de Logística e Armazém.',
  icon: 'calendar-check',
  accent: 'emerald',
  estimatedMinutes: 13,
  lastUpdated: '2026-12-29',
  whereToFind: [
    'Menu lateral → Eventos (quando o item Eventos aparece no seu menu)',
    'Menu lateral → CRM / Pipeline → botão Eventos',
    'Menu lateral → Dashboard → Acesso rápido → Eventos',
    'Menu lateral → Eventos → clique no evento que deseja abrir',
  ],
  whoCanAccess: [
    'Equipe de produção, logística, coordenação e gestores com acesso a Eventos',
    'A exclusão permanente de um evento só aparece para quem recebeu essa permissão do administrador',
  ],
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
    'anotações do evento',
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
      title: 'Lista de Eventos',
      lead:
        'A tela de Eventos mostra o título “Eventos”. Cada evento aparece em uma tabela no computador e em cartões no celular, com código (ex.: E00001), nome, cliente e local, data, janela logística, produtor e colaboradores, status e ações.',
      paragraphs: [
        'O item Eventos aparece no menu lateral quando você tem acesso a Eventos e não tem acesso ao CRM. Quem trabalha com CRM abre a lista pelo botão Eventos dentro do CRM / Pipeline.',
        'A lista mostra apenas os eventos que você pode ver: quem não tem permissão para ver os eventos de outras pessoas vê somente os próprios eventos e aqueles em que é colaborador. O botão Atualizar e as atualizações automáticas mantêm a lista em dia.',
      ],
      images: [
        {
          id: 'eventos-lista',
          file: 'eventos.png',
          alt: 'Lista de Eventos com filtros e tabela de eventos.',
          caption:
            'Lista de Eventos: filtros de busca, status do evento, status do contrato, escopo, janela logística, produtor e período. A tabela mostra Evento, Cliente / Local, Data do evento, Janela logística, Produtor / Colab, Status e Ações.',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Buscar por código (ex.: E00001 ou 1), evento, cliente ou local...',
          type: 'Campo de texto',
          required: 'Não',
          rules: 'Aceita o código completo, apenas o número do código, o nome do evento, o cliente ou o local.',
        },
        {
          name: 'Status do evento',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções: Todos os status, Planejamento, Em execução, Finalizado e Cancelado.',
        },
        {
          name: 'Status do contrato',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções: Todos os contratos, Aguardando contrato, Em elaboração, Pronto e Assinado.',
        },
        {
          name: 'Escopo',
          type: 'Botões Todos, Meus eventos e Em colab',
          required: 'Não',
          rules: 'Filtra pela sua participação: todos os eventos que você pode ver, apenas os que você produz ou aqueles em que é colaborador.',
        },
        {
          name: 'Janela logística',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções: Todas, Pendente e Definida.',
        },
        {
          name: 'Produtor',
          type: 'Campo de escolha com busca',
          required: 'Não',
          rules: 'Aparece para quem pode ver todos os eventos. O texto de exemplo é “Todos os produtores”.',
        },
        {
          name: 'Data inicial / Data final',
          type: 'Calendários de seleção de data',
          required: 'Não',
          rules: 'Filtram o período do evento: a data inicial pega desde o começo do dia e a data final até o fim do dia.',
        },
      ],
      statuses: [
        {
          label: 'Planejamento',
          kind: 'Status do evento',
          meaning: 'Evento criado e ainda em planejamento, sem confirmação ou execução.',
          tone: 'zinc',
        },
        {
          label: 'Confirmado',
          kind: 'Status do evento',
          meaning: 'Evento confirmado para acontecer.',
          tone: 'sky',
        },
        {
          label: 'Em execução',
          kind: 'Status do evento',
          meaning: 'Evento em andamento. Pode ser iniciado pelo botão Iniciar execução no Detalhe do Evento.',
          tone: 'amber',
        },
        {
          label: 'Finalizado',
          kind: 'Status do evento',
          meaning: 'Evento finalizado. O andamento aparece como “Evento concluído” e a edição fica bloqueada.',
          tone: 'emerald',
        },
        {
          label: 'Cancelado',
          kind: 'Status do evento',
          meaning: 'Evento cancelado. A edição fica bloqueada e o andamento mostra “Evento cancelado”.',
          tone: 'rose',
        },
      ],
      bullets: [
        'Etiquetas da lista: Viagem (âmbar), andamento do evento, avisos paralelos, status do contrato (Aguardando contrato, Em elaboração, Pronto, Assinado ou Cancelado) e colaboradores (até três nomes “Colab · nome” e “+N” quando houver mais).',
        'Janela logística: mostra Saída e Retorno quando definida ou a etiqueta “Janela pendente”.',
        'Ações: abrir o evento clicando no nome ou no cartão, e Excluir evento para quem tem permissão de exclusão permanente. A exclusão pede confirmação na janela Excluir evento e fica registrada na Auditoria. Eventos com equipamentos em campo não podem ser excluídos.',
        'A paginação usa os botões Anterior e Próxima e mostra a página atual.',
      ],
    },
    {
      id: 'detalhe-cabecalho',
      title: 'Detalhe do evento: cabeçalho e ações de status',
      lead:
        'Ao abrir um evento, o nome dele aparece como título, seguido do código do evento, do tipo e do código do lead de origem. No cabeçalho ficam os botões Voltar, Abrir lead (para quem tem acesso ao CRM) e Excluir evento (para quem tem permissão de exclusão permanente).',
      paragraphs: [
        'O bloco principal reúne o código do evento, o andamento, os avisos paralelos, a etiqueta Viagem e o contrato atual (número) ou “Aguardando contrato”. À direita aparecem os botões para mudar o status do evento.',
        'Eventos finalizados ou cancelados mostram o aviso “Este evento está [status] e não pode mais ser editado.” e bloqueiam os formulários de janela logística, dados operacionais e anotações.',
      ],
      images: [
        {
          id: 'evento-detalhe',
          file: 'evento-detalhe.png',
          alt: 'Detalhe do evento com cabeçalho, janela logística, contrato, dados operacionais e histórico.',
          caption:
            'Detalhe do Evento: cabeçalho com etiquetas e botões de status, Janela logística, Contrato e projeto de venda, Dados operacionais com Técnica e Atrações, anotações do evento, resumo de Equipamentos e Logística e Histórico de status.',
          viewport: 'computador',
        },
      ],
      actions: [
        {
          label: 'Voltar',
          location: 'Cabeçalho do Detalhe do Evento',
          behavior: 'Volta para a lista de Eventos.',
        },
        {
          label: 'Abrir lead',
          location: 'Cabeçalho do Detalhe do Evento (para quem tem acesso ao CRM)',
          behavior: 'Abre o lead de origem dentro do CRM / Pipeline.',
        },
        {
          label: 'Excluir evento',
          location: 'Cabeçalho do Detalhe do Evento (para quem tem permissão de exclusão permanente)',
          behavior:
            'Abre a confirmação de exclusão permanente. Remove com segurança os itens planejados e as alocações que não foram retiradas e bloqueia a exclusão se houver equipamentos em campo. Depois de excluir, volta para a lista de Eventos.',
          conditions: 'Disponível para quem tem permissão de exclusão permanente e quando o evento não tem equipamentos em campo.',
        },
        {
          label: 'Iniciar execução / Finalizar evento / Cancelar evento / Mover para o próximo status',
          location: 'Cabeçalho do Detalhe do Evento (status permitidos para aquele evento)',
          behavior:
            'Abre a janela de confirmação da mudança. Em Cancelar evento, é obrigatório preencher o Motivo do cancelamento. Ao confirmar, o status muda e fica registrado no histórico.',
          conditions: 'Disponível para quem pode editar o evento e enquanto ele não estiver finalizado nem cancelado.',
        },
        {
          label: 'Recarregar',
          location: 'Aviso de erro no Detalhe do Evento',
          behavior: 'Tenta abrir o evento novamente.',
        },
      ],
      fields: [
        {
          name: 'Motivo do cancelamento *',
          type: 'Área de texto',
          required: 'Sim ao cancelar o evento',
          rules: 'Até 2000 caracteres. Aparece na janela Cancelar evento. O cancelamento não é aceito sem o motivo.',
        },
      ],
      commonErrors: [
        {
          question: 'Por que não vejo o botão Excluir evento?',
          answer: 'A exclusão permanente só aparece para quem recebeu essa permissão do administrador. Sem ela, o botão não aparece e a exclusão não é permitida.',
        },
        {
          question: '“Este evento está Finalizado e não pode mais ser editado.”',
          answer: 'Eventos finalizados ou cancelados ficam somente para consulta. Se precisar corrigir algum dado, fale com o administrador.',
        },
      ],
    },
    {
      id: 'janela-logistica',
      title: 'Janela logística',
      lead:
        'O bloco Janela logística guarda a Saída do armazém e o Retorno ao armazém definidos pela Logística. É essa janela que reserva os equipamentos no período do evento e impede que a mesma unidade seja usada em dois eventos ao mesmo tempo.',
      fields: [
        {
          name: 'Saída do armazém',
          type: 'Calendário de data e hora',
          required: 'Sim',
          rules: 'O texto de exemplo é “Selecione a saída”. Precisa de data e hora válidas e marca o início da reserva.',
        },
        {
          name: 'Retorno ao armazém',
          type: 'Calendário de data e hora',
          required: 'Sim',
          rules: 'O texto de exemplo é “Selecione o retorno”. Precisa ser depois da saída.',
        },
      ],
      actions: [
        {
          label: 'Salvar janela logística',
          location: 'Formulário Janela logística',
          behavior:
            'Confere e grava a janela. A linha de resumo passa a mostrar o período atual, quem atualizou e quando.',
          conditions: 'Disponível quando o evento não está finalizado nem cancelado e você pode editar o evento.',
        },
      ],
      statuses: [
        {
          label: 'Aguardando definição pela Logística',
          kind: 'Aviso da janela',
          meaning: 'O evento ainda não tem saída e retorno definidos. Na lista e na Logística aparece também como “Janela pendente”.',
          tone: 'amber',
        },
      ],
      bullets: [
        'Sem a janela definida, a Logística não consegue enviar a Lista 01 ao Armazém e o Armazém não consegue reservar unidades físicas para o evento. Isso evita que o mesmo equipamento seja usado por dois eventos ao mesmo tempo.',
        'Quando a Logística muda a janela, este bloco é atualizado sozinho, sem precisar recarregar a página.',
      ],
    },
    {
      id: 'contrato-projeto',
      title: 'Contrato e projeto de venda',
      lead:
        'O bloco Contrato e projeto de venda mostra o lead de origem, o valor do orçamento aprovado, o contrato atual (se houver) e os PDFs de projeto de venda anexados no CRM.',
      bullets: [
        'O lead de origem aparece com o código (ex.: Lead L00001) e, quando existe, o valor do orçamento aprovado.',
        'Contrato: número (ex.: ONE-2026-0001), status atual (Rascunho, Aguardando aprovação, Aprovado, aguardando assinatura, Assinado ou Cancelado), data de assinatura ou aprovação e o botão Abrir contrato para quem tem acesso ao contrato.',
        'Quando ainda não existe contrato, aparece “Aguardando contrato no Adm/Financeiro.” e a etiqueta “Aguardando contrato” no cabeçalho.',
        'Projeto de venda (CRM): lista as versões de projeto anexadas no lead, com nome do arquivo, versão (v01, v02...) e data. O botão de baixar entrega o PDF.',
      ],
      actions: [
        {
          label: 'Abrir contrato',
          location: 'Bloco Contrato e projeto de venda',
          behavior: 'Abre o detalhe do contrato no Adm/Financeiro quando você tem acesso ao contrato.',
        },
        {
          label: 'Baixar o projeto de venda',
          location: 'Lista de projetos de venda',
          behavior: 'Baixa o PDF do projeto de venda que foi anexado no CRM.',
        },
      ],
      tips: [
        {
          title: 'Projeto de venda e projeto técnico são diferentes',
          body:
            'O projeto de venda vem do CRM (proposta comercial e orçamento). O projeto técnico é preparado pela Logística dentro da tela de Logística do evento e aparece no Coordenador para baixar em PDF.',
        },
      ],
    },
    {
      id: 'dados-operacionais',
      title: 'Dados operacionais e Técnica e Atrações',
      lead:
        'O bloco Dados operacionais reúne os dados editáveis do evento e o quadro Técnica e Atrações. Também mostra a Complexidade do evento, quando cadastrada.',
      fields: [
        {
          name: 'Nome do evento *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Precisa estar preenchido para salvar o formulário.',
        },
        {
          name: 'Início do evento *',
          type: 'Calendário de data e hora',
          required: 'Sim',
          rules: 'O texto de exemplo é “Selecione o início”. Não permite deixar em branco.',
        },
        {
          name: 'Término do evento *',
          type: 'Calendário de data e hora',
          required: 'Sim',
          rules: 'O texto de exemplo é “Selecione o término”. Precisa ser depois do início.',
        },
        {
          name: 'Local *',
          type: 'Campo de escolha com busca',
          required: 'Sim',
          rules:
            'O texto de exemplo é “Selecione o local” e a busca mostra “Buscar local...”. Ao trocar o local, o campo Evento é viagem é preenchido conforme o cadastro do local.',
        },
        {
          name: 'Evento é viagem',
          type: 'Botão de ligar/desligar',
          required: 'Não',
          rules:
            'Quando ligado, marca o evento como viagem (etiqueta Viagem em todas as telas). Vem preenchido conforme o Local de viagem do local escolhido.',
        },
        {
          name: 'Tipo de evento *',
          type: 'Campo de escolha',
          required: 'Sim',
          rules: 'Lista os tipos de evento ativos.',
        },
        {
          name: 'Produtor responsável',
          type: 'Campo de escolha com busca',
          required: 'Não',
          rules: 'Aparece para quem pode ver todos os leads. O texto de exemplo é “Selecione o produtor”.',
        },
        {
          name: 'Linha do evento',
          type: 'Campo de escolha de uma opção',
          required: 'Não',
          rules: 'Aceita no máximo uma linha do evento. Clique novamente na linha marcada para desmarcar.',
        },
        {
          name: 'Colaboradores (Colab)',
          type: 'Campo de escolha de várias pessoas',
          required: 'Não',
          rules:
            'As pessoas escolhidas aparecem como etiquetas removíveis, com o botão acessível “Remover colaborador”. Há também o campo “Adicionar colaborador...” e a busca “Buscar colaborador...”. Colaboradores podem ver e editar o evento.',
        },
        {
          name: 'Observações operacionais / briefing técnico',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres.',
        },
        {
          name: 'Vídeo / PISO LIGHT WAY / PIXEL LINE',
          type: 'Áreas de texto em Técnica e Atrações',
          required: 'Não',
          rules: 'Até 5000 caracteres cada uma, com textos de exemplo. Também podem ser editadas pelo CRM / Pipeline e pela Agenda de Eventos.',
        },
        {
          name: 'DJ / VJ / Banda',
          type: 'Campo de escolha de pessoa física ou jurídica, com opção de texto livre',
          required: 'Não',
          rules: 'Permite vincular um cadastro de pessoa física ou jurídica ou usar o texto digitado sem vínculo.',
        },
      ],
      actions: [
        {
          label: 'Salvar alterações',
          location: 'Rodapé do formulário Dados operacionais',
          behavior:
            'Grava os dados do evento e mostra a confirmação. Enquanto salva, aparece o ícone de carregamento.',
          conditions: 'Disponível para quem pode editar o evento e enquanto ele não estiver finalizado nem cancelado.',
        },
      ],
      commonErrors: [
        {
          question: 'Os campos estão desabilitados',
          answer: 'O evento está finalizado ou cancelado, ou o seu perfil não tem permissão para editar este evento.',
        },
      ],
    },
    {
      id: 'anotacoes-e-historico',
      title: 'Anotações, Histórico de status e resumo de Logística e Armazém',
      lead:
        'Na parte de baixo do Detalhe do Evento ficam três blocos de acompanhamento: as anotações do evento (recados entre produção e logística), o Histórico de status e o bloco Equipamentos e Logística com o resumo de itens planejados, reservas, expedição e retorno.',
      bullets: [
        'Anotações do evento: campo “Nova anotação operacional” (texto de exemplo “Recados entre produção e logística...”) e botão Adicionar anotação. Cada anotação mostra título, tipo, data e hora, autor e número de ordem (ex.: #12).',
        'Histórico de status: bloco com o título “Histórico de status” que mostra as mudanças registradas (categoria, título, data e hora, inclusive quando a data e hora foram informadas manualmente) e um botão para ver o histórico completo.',
        'Equipamentos e Logística: botão Abrir na Logística (para quem tem acesso à Logística), números de Demandados, Alocados, Em campo, Devolvidos e Avariados, barra de progresso de Alocados por Demandados, status da Lista de equipamentos e o aviso “Revisada após envio” quando a lista foi reenviada.',
        'O bloco mostra também o período do Armazém (saída e retorno) ou “Janela logística pendente”. Sem acesso à Logística, aparece uma explicação no lugar do resumo.',
      ],
      fields: [
        {
          name: 'Nova anotação operacional',
          type: 'Área de texto',
          required: 'Não (texto vazio é ignorado)',
          rules: 'O texto de exemplo é “Recados entre produção e logística...”. A anotação é enviada ao clicar em Adicionar anotação.',
        },
      ],
      actions: [
        {
          label: 'Adicionar anotação',
          location: 'Formulário de anotações do evento',
          behavior: 'Registra a anotação no evento e limpa o campo. Enquanto salva, mostra o ícone de carregamento.',
        },
        {
          label: 'Abrir na Logística',
          location: 'Bloco Equipamentos e Logística',
          behavior: 'Abre o Detalhe logístico do evento.',
          conditions: 'Aparece para quem tem acesso de leitura à Logística.',
        },
      ],
      tips: [
        {
          title: 'Atualização automática',
          body:
            'O histórico de status e o resumo de Logística se atualizam sozinhos. Ao registrar o início ou fim de uma etapa no Coordenador, movimentar listas no Armazém ou mudar a janela na Logística, o Detalhe do Evento mostra o novo estado sem precisar recarregar a página.',
        },
      ],
    },
  ],
};
