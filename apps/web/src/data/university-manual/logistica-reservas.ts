import type { ManualModule } from './types';

export const moduleLogisticaReservas: ManualModule = {
  slug: 'logistica-reservas',
  order: 10,
  group: 'Operação',
  title: 'Logística e Reservas',
  shortTitle: 'Logística e Reservas',
  description:
    'Planejamento da Logística: eventos com janela e projeto técnico com versões, Lista de equipamentos com envio e histórico ao Armazém, abas de planejamento, acompanhamento e Romaneio, Kits de equipamentos e quadro de Equipes com equipe sugerida, bloqueios de agenda e equipe de execução.',
  icon: 'truck',
  accent: 'sky',
  estimatedMinutes: 22,
  lastUpdated: '2027-01-02',
  whereToFind: [
    'Menu lateral → Logística',
    'Menu lateral → Logística → aba Lista de equipamentos',
    'Menu lateral → Logística → aba Kits de equipamentos',
    'Menu lateral → Logística → aba Equipes',
    'Menu lateral → Logística → abrir um evento ou um Kit de equipamentos',
  ],
  whoCanAccess: [
    'Equipe de Logística, planejamento, produção e gestores com acesso a Logística',
    'Montar e editar listas, enviar ao Armazém, reabrir listas, cuidar de Kits de equipamentos e equipes exige permissão de gerenciamento da Logística',
    'A exclusão permanente de Kits e de configurações de equipe sugerida só aparece para quem recebeu essa permissão do administrador',
  ],
  audiences: ['Logística', 'Planejamento', 'Produção', 'Armazém', 'Gestores'],
  overviewKeywords: [
    'logística',
    'reservas',
    'lista de equipamentos',
    'kits de equipamentos',
    'equipes',
    'janela logística',
    'projeto técnico',
    'romaneio',
    'envio ao armazém',
    'demandas planejadas',
    'alocação',
    'equipe sugerida',
    'equipe de execução',
    'definir equipe',
    'agenda bloqueada',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral da Logística e Reservas',
      lead:
        'A tela Logística e Reservas tem o subtítulo “Defina janelas logísticas, monte listas de equipamentos por evento aplicando Kits de equipamentos ou modelos e acompanhe a separação física do Armazém.”.',
      paragraphs: [
        'No topo existem três abas: Lista de equipamentos (a primeira a abrir), Kits de equipamentos e Equipes. A aba Lista de equipamentos mostra os eventos, seus indicadores e permite abrir o detalhe logístico de cada evento.',
        'Nesta tela, o menu lateral começa recolhido e se abre ao passar o mouse ou usar o teclado. As informações são atualizadas sozinhas quando há mudanças nas listas, na Logística, na equipe, nos contratos ou no Armazém.',
        'Quem tem permissão para gerenciar a Logística pode montar e editar listas, enviar ao Armazém, reabrir listas, criar e editar Kits de equipamentos e cuidar das equipes. Quem tem apenas leitura consulta as telas. Para excluir registros de vez, é preciso ter a permissão de exclusão permanente.',
      ],
      images: [
        {
          id: 'logistica-lista',
          file: 'logistica.png',
          alt: 'Tela Logística e Reservas com indicadores, filtros e lista de eventos.',
          caption:
            'Logística e Reservas (aba Lista de equipamentos): indicadores Janela Pendente, Listas em Rascunho, Enviadas ao Armazém e Em Campo / Avarias; busca; alternância Lista e Calendário; filtros por status do equipamento, janela e filtros avançados; cartões de evento com janela, progresso, Projeto técnico e Montar Lista ou Abrir Reserva.',
          viewport: 'computador',
        },
      ],
      callout: {
        title: 'A Lista de equipamentos tem versões',
        body:
          'Cada envio cria uma versão (Lista 01, Lista 02...). Se a Logística editar um evento que já foi enviado e houver diferenças, o próximo envio vira uma lista complementar com itens adicionados e retirados, mantendo o histórico de quem enviou, reabriu e concluiu.',
        tone: 'sky',
      },
    },
    {
      id: 'aba-lista-eventos',
      title: 'Aba Lista de equipamentos: indicadores, filtros, Lista e Calendário',
      lead:
        'A aba Lista de equipamentos mostra os indicadores no topo, os filtros de busca e status e os eventos em duas visões: Lista (cartões detalhados) e Calendário (visão do mês).',
      bullets: [
        'Indicadores: Janela Pendente (eventos aguardando saída ou retorno), Listas em Rascunho (em montagem pela Logística), Enviadas ao Armazém (liberadas para a fila de Expedição) e Em Campo / Avarias (unidades retiradas e avarias dos últimos 30 dias).',
        'Busca: o texto de exemplo é “Buscar E00001 ou 1, evento, cliente ou local...”. Aceita apenas o número do código do evento (1 encontra E00001).',
        'A alternância Lista e Calendário fica no grupo “Modo de visualização de eventos”.',
        'Filtros em botões: status do equipamento (Todos os status, Aguardando definição, Planejando equipamentos, Lista eqp. env. ao armazém, Em separação e Equipamento separado), Janela Pendente e Janela Definida. O botão Filtros abre os filtros avançados.',
        'Filtros avançados: Status do Evento (Todos, Planejamento, Em execução, Finalizado e Cancelado), Progresso de Separação no Armazém (Todo o progresso, Sem alocação, Parcial, Completo e Em campo), Data inicial e Data final.',
        'O botão Limpar tira todos os filtros; o botão Atualizar recarrega a tela; em caso de erro aparece o botão Tentar novamente.',
      ],
      fields: [
        {
          name: 'Buscar E00001 ou 1, evento, cliente ou local...',
          type: 'Campo de texto com pequena pausa enquanto você digita',
          required: 'Não',
          rules: 'Busca pelo código completo ou apenas pelo número, nome do evento, cliente ou local.',
        },
        {
          name: 'Filtros',
          type: 'Botão que mostra os filtros avançados',
          required: 'Não',
          rules: 'Agrupa Status do Evento, Progresso de Separação no Armazém e o período (Data inicial e Data final).',
        },
      ],
      statuses: [
        {
          label: 'Rascunho / Em edição',
          kind: 'Status da lista logística',
          meaning: 'A lista ainda está sendo montada ou foi reaberta para edição. O cartão mostra o botão Montar Lista.',
          tone: 'amber',
        },
        {
          label: 'Enviada ao Armazém',
          kind: 'Status da lista logística',
          meaning: 'A lista foi enviada e está na fila de separação do Armazém. O botão do cartão passa a ser Abrir Reserva.',
          tone: 'sky',
        },
        {
          label: 'Revisada após envio',
          kind: 'Aviso do cartão',
          meaning: 'A lista foi reaberta e reenviada depois do envio original.',
          tone: 'amber',
        },
        {
          label: 'Janela pendente',
          kind: 'Aviso do cartão',
          meaning: 'O evento ainda não tem a saída e o retorno definidos pela Logística.',
          tone: 'amber',
        },
      ],
      actions: [
        {
          label: 'Projeto técnico',
          location: 'Cartão do evento (mostra a versão atual, como v2 ou v3, quando existe)',
          behavior:
            'Abre a janela Projeto Técnico com o histórico de versões, o envio de uma nova versão em PDF (até 25 MB) e o botão para baixar as versões.',
        },
        {
          label: 'Montar Lista / Abrir Reserva',
          location: 'Cartão do evento',
          behavior: 'Abre o detalhe logístico do evento.',
        },
        {
          label: 'Mês anterior / Próximo mês',
          location: 'Cabeçalho do Calendário',
          behavior: 'Muda o mês mostrado no Calendário; cada dia mostra os eventos do período.',
        },
      ],
      tips: [
        {
          title: 'Projeto técnico com versões',
          body:
            'O botão Projeto técnico mostra a versão atual (ex.: v3). Envie um novo PDF para criar a próxima versão. O Coordenador baixa sozinho a versão atual no detalhe do evento.',
        },
      ],
    },
    {
      id: 'detalhe-logistico',
      title: 'Detalhe logístico do evento',
      lead:
        'O detalhe logístico abre com o cabeçalho do evento (código, nome, cliente, local, janela logística, status do ciclo de vida, avisos paralelos e Viagem) e o botão Editar janela logística ou Definir janela logística. Abaixo ficam o painel de listas com versões e as abas 1. Planejamento & Lista, 2. Acompanhamento Armazém e 3. Romaneio.',
      paragraphs: [
        'O painel “Envio e histórico ao Armazém” mostra cada Lista enviada, o histórico de status, o resumo das alterações (Equipamentos retirados e adicionados) e as ações Enviar Lista 01 ao armazém, Reenviar a lista ao armazém, Editar lista e Imprimir lista.',
        'A aba 1. Planejamento & Lista tem o catálogo disponível no período (à esquerda) e as Demandas Planejadas (à direita). O catálogo alterna entre as subabas Kits de equipamentos e Equipamentos e Cases, calcula o que está disponível na janela do evento e bloqueia itens indisponíveis. Cada kit e cada modelo mostra uma etiqueta com a unidade do Armazém à qual pertencem, e um filtro opcional permite mostrar todas as unidades ou apenas uma unidade escolhida. A disponibilidade física de cada modelo considera somente os itens da unidade do próprio modelo.',
        'Quando um item do catálogo está total ou parcialmente indisponível no período, os cartões de Equipamentos e Cases e de Kits mostram o botão Ver onde está. Ele abre a janela Onde estão os equipamentos com o item, o período logístico do evento, a faixa de resumo (disponível agora, total físico, avulsos fora de Cases, outros eventos, neste evento, manutenção e Cases) e as seções Em outros eventos, Neste evento, Em manutenção / O.S. e Cases vinculados. Os atalhos Abrir evento →, Abrir O.S. → e Abrir Case → levam direto ao registro correspondente. O botão fica oculto quando todas as unidades do item estão disponíveis no período e continua visível quando o cartão mostra 0 / 0 disp. ou quando adicionar ou aplicar está desabilitado. A janela é atualizada sozinha quando há mudanças na Logística, no Armazém, em manutenção ou nos eventos, sem recarregar a página.',
        'A aba 2. Acompanhamento Armazém é somente para consulta: mostra o andamento das alocações, saídas, retornos e avarias conforme o Armazém trabalha. A aba 3. Romaneio gera o Romaneio de Expedição e Conferência para imprimir.',
      ],
      images: [
        {
          id: 'logistica-evento',
          file: 'logistica-evento.png',
          alt: 'Detalhe logístico do evento com o catálogo disponível no período, filtro de unidade e as abas 1. Planejamento & Lista, 2. Acompanhamento Armazém e 3. Romaneio.',
          caption:
            'Detalhe logístico do evento: catálogo disponível no período com busca, filtro de unidade, filtro de categoria, etiquetas de unidade e botão Ver onde está nos itens com alguma indisponibilidade; abaixo e ao lado ficam as Demandas Planejadas e as abas 1. Planejamento & Lista, 2. Acompanhamento Armazém e 3. Romaneio.',
          viewport: 'computador',
        },
        {
          id: 'logistica-kits',
          file: 'logistica-kits.png',
          alt: 'Aba Kits de equipamentos da Logística com indicadores e cartões de kits.',
          caption:
            'Aba Kits de equipamentos: indicadores de Kits de equipamentos ativos, prontos no estoque e componentes cadastrados; filtros de busca, unidade, categoria e status; cartões com etiqueta de unidade, composição, saldo físico que pode ser montado e ações Editar e Excluir.',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Janela logística (janela)',
          type: 'Calendários de data e hora',
          required: 'Sim para enviar a Lista 01',
          rules:
            'Define a saída (retirada no Armazém) e o retorno. Sem a janela definida, a lista não pode ser enviada ao Armazém e o Armazém não consegue reservar unidades físicas.',
        },
        {
          name: 'Buscar no catálogo do período',
          type: 'Campo de texto',
          required: 'Não',
          rules:
            'Em Kits: “Buscar kit por código (ex.: 1 ou 00004), nome ou descrição...”. Em Equipamentos e Cases: “Buscar case ou equipamento por código (ex.: 1 ou 00001), nome ou categoria...”.',
        },
        {
          name: 'Filtrar catálogo por categoria',
          type: 'Campo de escolha de categoria com busca',
          required: 'Não',
          rules: 'O texto de exemplo é “Todas as categorias” e a busca mostra “Filtrar categoria...”.',
        },
        {
          name: 'Filtrar catálogo do período por unidade',
          type: 'Lista de escolha',
          required: 'Não',
          rules:
            'Começa em “Todas as unidades” e lista as unidades ativas que operam como Armazém. Ao escolher uma unidade, o catálogo mostra apenas os kits e modelos daquela unidade e recalcula a disponibilidade na janela do evento.',
        },
        {
          name: 'Multiplicador do kit / Quantidade do modelo',
          type: 'Campo numérico com botões de menos e mais',
          required: 'Sim para aplicar ou adicionar',
          rules:
            'Define quantas vezes o kit será aplicado ou quantas unidades do modelo ou Case serão adicionadas. O limite é a quantidade disponível na janela do evento.',
        },
        {
          name: 'Buscar nas demandas planejadas',
          type: 'Campo de texto',
          required: 'Não',
          rules:
            'O texto de exemplo é “Buscar na lista por código (ex.: 1 ou 00001), nome, kit ou observação...”. Também é possível filtrar por categoria.',
        },
      ],
      actions: [
        {
          label: 'Editar janela logística / Definir janela logística',
          location: 'Cabeçalho do detalhe do evento',
          behavior: 'Abre a janela da janela logística (saída e retorno). Aparece para quem pode gerenciar a Logística enquanto o evento não está finalizado nem cancelado.',
        },
        {
          label: 'Enviar Lista 01 ao armazém',
          location: 'Painel Envio e histórico ao Armazém',
          behavior:
            'Envia a primeira lista com versão ao Armazém. Fica disponível quando a janela está definida e existe pelo menos uma demanda planejada. Depois do envio, as Demandas Planejadas ficam bloqueadas até a lista ser reaberta.',
          conditions: 'Precisa de permissão para gerenciar a Logística, janela definida e demandas planejadas. A lista passa a ser Enviada ao Armazém e entra na fila de Expedição.',
        },
        {
          label: 'Editar lista',
          location: 'Lista enviada ou lista ativa no painel de listas',
          behavior:
            'Reabre a lista para edição na Logística e no Armazém. Enquanto a lista está em edição, o Armazém fica bloqueado para aquela lista. Enquanto a Lista 01 aguarda o início da separação no Armazém, é preciso reabrir a lista para alterar as demandas.',
        },
        {
          label: 'Reenviar Lista 01 ao armazém',
          location: 'Lista em edição',
          behavior: 'Reenvia a lista consolidada ao Armazém mantendo o mesmo número de lista.',
        },
        {
          label: 'Enviar Lista 02 ao armazém',
          location: 'Painel quando há alterações pendentes',
          behavior:
            'Cria e envia uma lista complementar (ex.: Lista 02) com os itens adicionados e retirados em relação à última lista enviada. Mostra o resumo com os totais adicionados e retirados.',
        },
        {
          label: 'Imprimir lista',
          location: 'Lista com versão',
          behavior: 'Abre a versão para impressão da Lista de equipamentos do evento.',
        },
        {
          label: 'Aplicar Kit de equipamentos',
          location: 'Catálogo disponível no período (subaba Kits de equipamentos)',
          behavior:
            'Aplica a quantidade escolhida do kit, incluindo os Cases e Equipamentos que fazem parte dele nas Demandas Planejadas da lista atual.',
        },
        {
          label: 'Adicionar',
          location: 'Catálogo (subaba Equipamentos e Cases)',
          behavior: 'Adiciona a quantidade escolhida do modelo ou Case às Demandas Planejadas.',
        },
        {
          label: 'Ver onde está',
          location: 'Cartões de Equipamentos e Cases e de Kits no catálogo disponível no período',
          behavior:
            'Abre a janela Onde estão os equipamentos com o período logístico do evento, a faixa de resumo e as seções Em outros eventos, Neste evento, Em manutenção / O.S. e Cases vinculados. Em cada seção, os atalhos Abrir evento →, Abrir O.S. → e Abrir Case → abrem o respectivo registro. A janela mostra a quantidade reservada em cada evento, a previsão de retorno das ordens de serviço, os códigos físicos separados e as unidades vinculadas a Cases.',
          conditions:
            'Aparece somente quando o item está total ou parcialmente indisponível no período, inclusive com 0 / 0 disp. ou com o botão de adicionar ou aplicar desabilitado. Fica oculto quando todas as unidades estão disponíveis. A janela se atualiza sozinha quando há mudanças na Logística, no Armazém, em manutenção ou nos eventos.',
        },
        {
          label: 'Por Kits e Avulsos / Lista Completa',
          location: 'Cabeçalho das Demandas Planejadas',
          behavior:
            'Alterna a forma de ver as demandas: agrupadas por kit (com Cases e Equipamentos Avulsos) ou em uma lista completa, uma linha após a outra.',
        },
        {
          label: 'Editar demanda',
          location: 'Linha da demanda (ícone de lápis)',
          behavior: 'Abre a janela para alterar a quantidade, as observações e os dados da demanda.',
          conditions: 'Fica bloqueado enquanto a lista aguarda o início no Armazém ou quando o evento está finalizado ou cancelado.',
        },
        {
          label: 'Remover Kit de equipamentos',
          location: 'Cabeçalho do grupo do kit nas Demandas Planejadas',
          behavior: 'Remove da lista o grupo de itens que foi aplicado por aquele kit.',
        },
      ],
      statuses: [
        {
          label: '1. Planejamento & Lista',
          kind: 'Aba do detalhe logístico',
          meaning: 'Montagem das Demandas Planejadas com o catálogo e a visão por kits e avulsos. Mostra o total de linhas.',
          tone: 'amber',
        },
        {
          label: '2. Acompanhamento Armazém',
          kind: 'Aba do detalhe logístico',
          meaning: 'Consulta somente para leitura das alocações e do andamento de separação, saída e retorno feito pelo Armazém.',
          tone: 'sky',
        },
        {
          label: '3. Romaneio',
          kind: 'Aba do detalhe logístico',
          meaning: 'Romaneio de Expedição e Conferência para impressão, com a lista planejada, as unidades físicas e os campos de assinatura.',
          tone: 'zinc',
        },
        {
          label: 'Lista 01 / Lista 02 (complementar)',
          kind: 'Versões da lista',
          meaning:
            'Cada envio gera um número de lista. As listas enviadas depois de uma reabertura com diferenças são marcadas como complementares e mostram o que foi adicionado e retirado.',
          tone: 'violet',
        },
      ],
      commonErrors: [
        {
          question: 'O botão Enviar Lista 01 ao armazém está desabilitado',
          answer:
            'Passe o mouse para ver a dica: é preciso definir a janela logística e adicionar pelo menos uma demanda planejada. Também é necessário ter permissão para gerenciar a Logística.',
        },
        {
          question: '“O catálogo está bloqueado enquanto a lista aguarda o início da separação no Armazém.”',
          answer:
            'Use Editar lista para reabrir a lista antes de alterar as Demandas Planejadas. Enquanto o Armazém não iniciar a separação, a lista fica bloqueada para edição direta.',
        },
        {
          question: '“Indisponível no período” / “Indisponível na janela”',
          answer:
            'Não há quantidade suficiente do modelo, Case ou kit na janela logística por causa de reservas de outros eventos, manutenção, avaria ou falta de cadastro. Clique em Ver onde está no cartão do item para abrir a janela Onde estão os equipamentos e conferir em quais eventos, ordens de serviço ou Cases as unidades estão. No caso de um kit, a janela lista cada componente que está limitando a quantidade.',
        },
      ],
      steps: [
        {
          title: 'Consultar onde estão as unidades',
          description:
            'No catálogo disponível no período, localize o cartão do modelo, Case ou Kit com alguma indisponibilidade. O cartão mostra o saldo com o selo, por exemplo, 3 / 5 disp. ou 0 / 0 disp., e o botão Ver onde está. Clique em Ver onde está para abrir a janela Onde estão os equipamentos; confira o período logístico, a faixa de resumo e as seções Em outros eventos, Neste evento, Em manutenção / O.S. e Cases vinculados.',
        },
        {
          title: 'Abrir o evento, a ordem de serviço ou o Case',
          description:
            'Na janela Onde estão os equipamentos, use Abrir evento → para ir ao evento que reserva as unidades, Abrir O.S. → para ir à ordem de serviço em manutenção ou Abrir Case → para abrir o Case que contém as unidades vinculadas. Para fechar a janela, use Fechar, o X, a tecla Esc ou clique fora dela.',
        },
      ],
      tips: [
        {
          title: 'Demandas planejadas e realizadas',
          body:
            'As Demandas Planejadas ficam bloqueadas quando a lista aguarda o início no Armazém. Reabra a lista, faça as mudanças e reenvie (ou envie a próxima lista complementar) para consolidar as alterações.',
        },
      ],
    },
    {
      id: 'kits-equipamentos',
      title: 'Aba Kits de equipamentos',
      lead:
        'A aba Kits de equipamentos cadastra receitas reutilizáveis de Cases e Equipamentos para aplicar rapidamente em qualquer evento. Cada kit pertence a uma unidade do Armazém, tem um código numérico único do Armazém, uma categoria opcional e uma composição com quantidades.',
      paragraphs: [
        'A aba mostra indicadores de kits ativos, prontos no estoque e componentes cadastrados, busca por código, nome ou descrição, filtro de unidade (Todas as unidades ou uma unidade específica), filtro de categoria e filtros de exibição (Somente Ativos, Todos os Kits de equipamentos e Arquivados). Cada cartão mostra código, nome, categoria, etiqueta da unidade do Armazém, composição, saldo físico que pode ser montado e as ações Editar Kit de equipamentos e Excluir (para quem tem permissão de exclusão permanente).',
        'A criação e a edição acontecem em uma tela própria, aberta pelos botões Novo Kit de equipamentos ou Editar Kit de equipamentos. No computador, a tela fica dividida em duas colunas de mesmo tamanho (50% para o catálogo de modelos à esquerda e 50% para a composição do kit à direita). Qualquer modelo de equipamento da unidade pode compor Kits de equipamentos, tanto os controlados por código individual quanto os controlados por quantidade. Unidades ou quantidades vinculadas a Cases físicos saem da disponibilidade avulsa; para reservar esses itens, use o Case correspondente.',
        'O formulário do kit tem o campo obrigatório Unidade do Armazém, que lista apenas as unidades ativas que operam como Armazém. Quando existe uma única unidade de armazém disponível, ela já vem selecionada. O catálogo de modelos mostra somente Cases e modelos de equipamento da unidade escolhida, controlados por código individual ou por quantidade, com o saldo disponível para reserva fora de Cases, manutenção e saídas; cada modelo traz a etiqueta da sua unidade. Se a unidade for trocada com itens já adicionados, esses itens são removidos com um aviso, pois um kit só pode conter modelos da própria unidade.',
      ],
      fields: [
        {
          name: 'Unidade do Armazém *',
          type: 'Lista de escolha',
          required: 'Sim',
          rules:
            'Lista as unidades ativas que operam como Armazém. Se existir apenas uma unidade, ela já vem selecionada. Ao trocar de unidade com itens no kit, os itens de outra unidade são removidos e aparece o aviso de itens incompatíveis removidos. O kit e todos os seus itens ficam vinculados à unidade escolhida.',
        },
        {
          name: 'Nome do kit de equipamentos *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Mínimo de 2 caracteres. O texto de exemplo é “Ex.: Kit de equipamentos P.A. Line Array Médio”.',
        },
        {
          name: 'Código (opcional)',
          type: 'Texto numérico',
          required: 'Não',
          rules:
            'Somente números, único entre Cases, Equipamentos e Kits de equipamentos. Ex.: 00001 ou 1. Se ficar em branco, o código é gerado automaticamente pela sequência única do Armazém.',
        },
        {
          name: 'Categoria (opcional)',
          type: 'Campo de escolha de categoria',
          required: 'Não',
          rules: 'Opção “Sem categoria” e as categorias ativas do catálogo.',
        },
        {
          name: 'Descrição técnica',
          type: 'Área de texto',
          required: 'Não',
          rules: 'O texto de exemplo é “Aplicação recomendada, capacidade de público ou observações de montagem...”.',
        },
        {
          name: 'Quantidade para adicionar o modelo',
          type: 'Campo numérico com botões de menos e mais',
          required: 'Sim para incluir o item',
          rules: 'Número inteiro entre 1 e 999. Cada linha do kit usa apenas um modelo de item ou um modelo de Case.',
        },
      ],
      actions: [
        {
          label: 'Novo Kit de equipamentos',
          location: 'Cabeçalho da aba Kits de equipamentos',
          behavior: 'Abre a tela de criação de um novo Kit de equipamentos.',
        },
        {
          label: 'Salvar Kit de equipamentos',
          location: 'Tela do kit',
          behavior:
            'Confere unidade, nome, código e composição e grava o kit. Validações: unidade obrigatória, nome obrigatório, código só com números, pelo menos um modelo, todos os modelos da mesma unidade e quantidades inteiras de 1 a 999.',
        },
        {
          label: 'Editar Kit de equipamentos',
          location: 'Cartão do kit',
          behavior: 'Abre o kit para edição.',
        },
        {
          label: 'Excluir',
          location: 'Cartão do kit',
          behavior: 'Exclui o kit permanentemente depois da confirmação, para quem tem permissão de exclusão permanente.',
        },
      ],
      commonErrors: [
        {
          question: '“Selecione a unidade do Armazém para o Kit de equipamentos.”',
          answer:
            'Escolha uma unidade ativa que opera como Armazém no campo Unidade do Armazém antes de salvar o kit.',
        },
        {
          question: '“Adicione ao menos um modelo de case ou equipamento ao kit de equipamentos.”',
          answer: 'Inclua pelo menos um Case ou modelo de equipamento na composição do kit antes de salvar.',
        },
        {
          question: '“As quantidades do kit de equipamentos devem ser inteiras entre 1 e 999.”',
          answer: 'Ajuste a quantidade de cada linha para um número inteiro entre 1 e 999.',
        },
        {
          question: '“O item citado pertence a outra unidade de armazém. Um Kit de equipamentos só pode conter modelos da própria unidade.”',
          answer:
            'Remova os itens de outra unidade e adicione novamente os modelos que aparecem no catálogo da unidade escolhida no kit.',
        },
      ],
    },
    {
      id: 'equipes',
      title: 'Aba Equipes: quadro por evento, equipe sugerida e escalação',
      lead:
        'A aba Equipes mostra um quadro horizontal com uma coluna para cada evento em operação. Cada coluna reúne o coordenador, o valor da coordenação, a indicação de viagem, as etapas de campo e as pessoas escaladas, com edição de datas, funções, valores, presença e bloqueios de agenda.',
      paragraphs: [
        'No topo do quadro ficam a Busca rápida (código, evento, local, produtor ou coordenador), o filtro por Linha do evento, os filtros rápidos (Todos, Sem equipe e Viagem), o botão Mostrar passados e o botão Atualizar. Quando o quadro é aberto a partir de um evento específico, aparece o aviso “Exibindo apenas o evento selecionado” com o botão Ver todos os eventos.',
        'Cada coluna de evento traz no cabeçalho a data, o código, o nome, o cliente e o local, o produtor e a janela logística. Também tem o bloco de Coordenador com o botão de selecionar ou trocar e o campo Cachê coord., o botão “Esse evento é viagem?”, os botões para adicionar etapa (Montagem, Execução e Desmontagem) com Data e Hora de início, a lista de Etapas e os botões Equipe de execução e Definir equipe.',
        'As pessoas escaladas aparecem em cartões com a etiqueta de presença (Presente ou Faltou), a etiqueta de atraso quando marcadas com atraso, a função (clique para abrir Selecionar função), a etiqueta azul de Técnico de execução, a origem “Adicionado em campo” quando a pessoa foi incluída pelo Coordenador e os campos de valores Cachê, Viagem (quando o evento é viagem), Variável e Observação.',
        'Quando uma pessoa é marcada como ausente (Faltou) na etapa, o cartão fica vermelho com a mensagem “Faltou nesta etapa — valores zerados”, e os campos de valores ficam zerados e desabilitados. Isso reflete exatamente o cálculo dos ganhos. Quando a pessoa chega atrasada, a presença é registrada com o tempo de atraso e aparece a etiqueta âmbar correspondente.',
      ],
      images: [
        {
          id: 'logistica-equipes',
          file: 'logistica-equipes.png',
          alt: 'Aba Equipes da Logística com o quadro por evento, etapas e pessoas escaladas.',
          caption:
            'Aba Equipes: quadro horizontal por evento com coordenador, Cachê coord., viagem, etapas, cartões de pessoas com função, presença e valores, além dos botões Definir equipe e Equipe de execução.',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Buscar eventos no quadro de equipes',
          type: 'Campo de texto',
          required: 'Não',
          rules: 'O texto de exemplo é “Buscar por código (ex.: E00001 ou 1), evento, local, produtor ou coordenador...”.',
        },
        {
          name: 'Linha do evento',
          type: 'Janela com caixas de seleção',
          required: 'Não',
          rules: 'Seleciona uma ou mais linhas do evento. Tem a busca “Buscar linha do evento...” e o botão Limpar.',
        },
        {
          name: 'Cachê coord.',
          type: 'Campo de dinheiro (R$)',
          required: 'Não',
          rules: 'Valor da coordenação do evento. Fica desabilitado até que um coordenador seja escolhido. Quando há coordenador, o texto de exemplo é “0,00”.',
        },
        {
          name: 'Esse evento é viagem?',
          type: 'Botão de ligar/desligar',
          required: 'Não',
          rules: 'Quando ligado, mostra o campo Viagem nos cartões das pessoas e destaca o bloco em âmbar.',
        },
        {
          name: 'Data (ao adicionar etapa)',
          type: 'Calendário de seleção de data',
          required: 'Sim',
          rules: 'O texto de exemplo é “Selecionar data”. Define a data do dia da etapa escolhida (Montagem, Execução ou Desmontagem).',
        },
        {
          name: 'Hora de início',
          type: 'Campo de horário (HH:MM)',
          required: 'Não',
          rules: 'Usa o formato de horas e minutos (ex.: 08:30). É opcional ao adicionar a etapa.',
        },
        {
          name: 'Cachê / Viagem / Variável / Observação (pessoa)',
          type: 'Campos de dinheiro e observação no cartão da pessoa',
          required: 'Não',
          rules:
            'Valores em reais. Cachê e Viagem vêm preenchidos pela função escolhida; Variável é um ajuste livre. Quando a pessoa falta, todos ficam zerados e desabilitados. Observação guarda uma anotação livre.',
        },
        {
          name: 'Buscar pessoa na equipe',
          type: 'Campo de texto (janela Definir equipe)',
          required: 'Não',
          rules: 'O texto de exemplo é “Buscar por nome ou função...”. Lista as pessoas que podem ser escaladas em cada etapa, com função e agenda.',
        },
        {
          name: 'Buscar pessoa na equipe de execução / Filtrar por cargo',
          type: 'Busca e filtro (janela Equipe de execução)',
          required: 'Não',
          rules:
            'O texto de exemplo é “Buscar por nome ou cargo...” e o filtro mostra “Todos os cargos”. Aparecem apenas pessoas com cargo marcado como Técnico de execução.',
        },
        {
          name: 'Data do dia de Execução *',
          type: 'Calendário de seleção de data',
          required: 'Sim quando ainda não existe dia de Execução',
          rules: 'Permite criar o primeiro dia de Execução na janela Equipe de execução pelo botão Criar dia de Execução.',
        },
        {
          name: 'Buscar função...',
          type: 'Campo de texto (janela Selecionar função)',
          required: 'Não',
          rules:
            'Lista as funções ativas do cadastro e as funções livres. Cada opção mostra o cachê e, em evento de viagem, o adicional de viagem.',
        },
      ],
      actions: [
        {
          label: 'Selecionar coordenador / trocar coordenador',
          location: 'Bloco Coordenador da coluna do evento',
          behavior:
            'Abre a janela Selecionar coordenador com a busca “Buscar coordenador por nome ou função...”, mostrando a função e o Cachê padrão. Ao escolher, o campo Cachê coord. fica habilitado.',
        },
        {
          label: 'Adicionar Montagem / Adicionar Execução / Adicionar Desmontagem',
          location: 'Área de criar etapa da coluna',
          behavior: 'Cria um novo dia na etapa escolhida com a data e a hora de início opcional.',
        },
        {
          label: 'Editar etapa do dia (ex.: Editar Montagem de 14/01/2027)',
          location: 'Cartão do dia da etapa',
          behavior: 'Abre a edição da data e dos horários de início e fim do dia, no formato de horas e minutos (HH:MM).',
        },
        {
          label: 'Excluir etapa do dia (ex.: Excluir Montagem de 14/01/2027)',
          location: 'Cartão do dia da etapa',
          behavior: 'Exclui o dia da etapa depois da confirmação.',
        },
        {
          label: 'Definir equipe',
          location: 'Seção Etapas da coluna do evento',
          behavior:
            'Abre a janela Definir equipe com a Equipe sugerida (planejada por tipo e complexidade do evento) e as pessoas disponíveis por etapa. Pessoas com agenda bloqueada no período da etapa aparecem em vermelho, com o cadeado e a etiqueta de bloqueio, e não podem ser incluídas.',
        },
        {
          label: 'Equipe de execução',
          location: 'Seção Etapas da coluna do evento',
          behavior:
            'Abre a janela Equipe de execução (em azul) com os dias de Execução, a busca por nome ou cargo, o filtro de cargos técnicos e a seleção de pessoas por dia. Também bloqueia pessoas com agenda bloqueada em destaque vermelho.',
        },
        {
          label: 'Salvar equipe',
          location: 'Rodapé da janela Definir equipe',
          behavior:
            'Grava as marcações de etapas por pessoa. Se a equipe ficar abaixo da sugerida, abre a confirmação “Confirmar equipe sugerida” com os avisos de planejamento antes de concluir.',
        },
        {
          label: 'Salvar equipe de execução',
          location: 'Rodapé da janela Equipe de execução',
          behavior: 'Grava a equipe técnica de execução do evento, atualiza a coluna e mostra “Equipe técnica de execução atualizada.”.',
        },
        {
          label: 'Alterar função da pessoa',
          location: 'Etiqueta de função no cartão da pessoa',
          behavior: 'Abre a janela Selecionar função e atualiza a função e os valores padrão da pessoa (Cachê e Viagem).',
        },
        {
          label: 'Remover pessoa da etapa',
          location: 'Ícone X no cartão da pessoa',
          behavior: 'Tira a pessoa daquela etapa.',
        },
        {
          label: 'Ver todos os eventos',
          location: 'Aviso de evento selecionado',
          behavior: 'Tira o filtro do evento específico e volta ao quadro com todos os eventos.',
        },
      ],
      statuses: [
        {
          label: 'Presente',
          kind: 'Presença',
          meaning: 'Presença confirmada na etapa (etiqueta verde).',
          tone: 'emerald',
        },
        {
          label: 'Faltou',
          kind: 'Presença',
          meaning:
            'Pessoa ausente na etapa (etiqueta vermelha). O cartão fica vermelho, os valores ficam zerados e aparece “Faltou nesta etapa — valores zerados”.',
          tone: 'rose',
        },
        {
          label: 'Atrasou 15 min (exemplo)',
          kind: 'Presença com atraso',
          meaning: 'Presença marcada depois do início da etapa. Mostra uma etiqueta âmbar com a quantidade de minutos de atraso.',
          tone: 'amber',
        },
        {
          label: 'Adicionado em campo',
          kind: 'Origem',
          meaning: 'Pessoa incluída pelo Coordenador durante a operação (etiqueta violeta).',
          tone: 'violet',
        },
        {
          label: 'Técnico de execução',
          kind: 'Cargo',
          meaning: 'Pessoa com cargo técnico habilitado. Aparece na janela Equipe de execução e recebe uma etiqueta azul no cartão.',
          tone: 'sky',
        },
        {
          label: 'Agenda bloqueada',
          kind: 'Bloqueio no quadro de equipe',
          meaning:
            'Pessoa com bloqueio de agenda no período de uma etapa aparece em um cartão vermelho com cadeado e etiqueta. Não pode ser marcada; se já estava escalada, pode ser removida.',
          tone: 'rose',
        },
        {
          label: 'Equipe sugerida',
          kind: 'Planejamento',
          meaning:
            'Quantidade planejada por cargo ou função para o tipo e a complexidade do evento (Configurações → Logística). Mostra avisos quando a equipe salva fica abaixo do planejado.',
          tone: 'amber',
        },
      ],
      commonErrors: [
        {
          question: '“Crie ao menos uma etapa antes de definir a equipe.”',
          answer: 'Adicione pelo menos um dia em Montagem, Execução ou Desmontagem antes de clicar em Definir equipe.',
        },
        {
          question: 'Pessoa em vermelho sem poder ser marcada',
          answer:
            'Ela tem um bloqueio de agenda que cobre a data daquela etapa (criado em Meus Eventos → Bloquear agenda). O cartão mostra o período bloqueado. Escolha outra pessoa ou ajuste a etapa.',
        },
        {
          question: '“Nenhum usuário ativo possui cargo técnico de execução...”',
          answer:
            'Marque o cargo como Técnico de execução em Configurações → Usuários → Cargos, ou na edição do cargo na própria lista, para que os usuários apareçam na Equipe de execução.',
        },
        {
          question: 'A data da etapa não salva',
          answer: 'Use o formato de horas e minutos (ex.: 08:30) e escolha uma data válida no calendário de seleção.',
        },
      ],
      tips: [
        {
          title: 'Valores zerados quando a pessoa falta',
          body:
            'A falta em uma etapa zera Cachê, Viagem e Variável daquela pessoa naquele dia. Isso aparece no detalhamento de ganhos em Meus Eventos e na NF-e do colaborador.',
        },
        {
          title: 'Equipe sugerida por tipo e complexidade',
          body:
            'O administrador define a equipe sugerida em Configurações → Logística → Equipe sugerida. A janela Definir equipe compara o planejado com o selecionado e avisa quando a equipe fica abaixo do planejado.',
        },
      ],
    },
  ],
};
