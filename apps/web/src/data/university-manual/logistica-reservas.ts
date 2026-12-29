import type { ManualModule } from './types';

export const moduleLogisticaReservas: ManualModule = {
  slug: 'logistica-reservas',
  order: 9,
  group: 'Operação',
  title: 'Logística & Reservas',
  shortTitle: 'Logística & Reservas',
  description:
    'Planejamento logístico completo: eventos com janela e projeto técnico versionado, Lista de equipamentos com envio e histórico ao Armazém, abas de planejamento/acompanhamento/romaneio, Kits de equipamentos e quadro de Equipes com equipe sugerida, bloqueios de agenda e execução técnica.',
  icon: 'truck',
  accent: 'sky',
  estimatedMinutes: 22,
  lastUpdated: '2026-12-29',
  routes: ['/logistica', '/logistica/eventos/:id', '/logistica/kits/novo', '/logistica/kits/:kitId'],
  permissions: ['logistics:read', 'logistics:manage', 'records:delete (exclusões)'],
  audiences: ['Logística', 'Planejamento', 'Produção', 'Armazém', 'Gestores'],
  overviewKeywords: [
    'logística',
    'logistica',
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
      title: 'Visão geral da Logística & Reservas',
      lead:
        'A rota /logistica tem o eyebrow OPERAÇÃO & PLANEJAMENTO, o título “Logística & Reservas” e o subtítulo que resume o fluxo: definir janelas logísticas, montar Listas de equipamentos por evento aplicando Kits de equipamentos ou modelos e acompanhar a separação física do Armazém.',
      paragraphs: [
        'A tela tem três abas no topo: Lista de equipamentos (padrão), Kits de equipamentos e Equipes. A aba Lista de equipamentos lista os eventos, seus indicadores e permite abrir o detalhe logístico do evento (/logistica/eventos/:id).',
        'Nesta rota a sidebar fica retrátil (68px) e expande em overlay ao passar o mouse/foco. A tela recebe eventos em tempo real de listas, logística, equipe, contratos e armazém, recarregando silenciosamente.',
        'A permissão logistics:manage libera montar/editar listas, enviar ao Armazém, reabrir listas, criar/editar Kits de equipamentos e gerenciar equipes. logistics:read permite apenas consulta. Para excluir registros (kits, configurações de equipe sugerida) é necessário records:delete.',
      ],
      images: [
        {
          id: 'logistica-lista',
          file: 'logistica.png',
          alt: 'Tela Logística & Reservas com KPIs, filtros e lista de eventos.',
          caption:
            'Logística & Reservas (aba Lista de equipamentos): KPIs Janela Pendente, Listas em Rascunho, Enviadas ao Armazém e Em Campo / Avarias; busca, alternância Lista/Calendário, filtros por status de equipamento, janela e filtros avançados; cartões de evento com janela, progresso, Projeto técnico e Montar Lista/Abrir Reserva.',
          viewport: 'desktop',
        },
      ],
      callout: {
        title: 'A Lista de equipamentos é versionada',
        body:
          'Cada envio cria uma versão (Lista 01, Lista 02...). Se a Logística editar um evento já enviado e houver diferenças, o próximo envio vira uma lista delta com itens adicionados e retirados, mantendo o histórico de quem enviou, reabriu e concluiu.',
        tone: 'sky',
      },
    },
    {
      id: 'aba-lista-eventos',
      title: 'Aba Lista de equipamentos: KPIs, filtros, Lista e Calendário',
      lead:
        'A aba Lista de equipamentos mostra os KPIs do topo, os filtros de busca/status e os eventos em duas visualizações: Lista (cartões detalhados) e Calendário (visão mensal).',
      bullets: [
        'KPIs: Janela Pendente (eventos aguardando saída/retorno), Listas em Rascunho (em montagem pela Logística), Enviadas ao Armazém (liberadas na fila de Expedição) e Em Campo / Avarias (unidades retiradas e avarias nos últimos 30 dias).',
        'Busca: placeholder “Buscar E00001 ou 1, evento, cliente ou local...”. Aceita código seco do evento (1 → E00001).',
        'Alternância Lista / Calendário no grupo “Modo de visualização de eventos”.',
        'Filtros em pills: status de equipamento (Todos os status, Aguardando definição, Planejando equipamentos, Lista eqp. env. ao armazém, Em separação, Equipamento separado), Janela Pendente e Janela Definida. O botão Filtros abre os filtros avançados.',
        'Filtros avançados: Status do Evento (Todos, Planejamento, Em execução, Finalizado, Cancelado), Progresso de Separação no Armazém (Todo o progresso, Sem alocação, Parcial, Completo, Em campo), Data inicial e Data final.',
        'Botão Limpar remove todos os filtros; botão Atualizar recarrega; erro mostra Tentar novamente.',
      ],
      fields: [
        {
          name: 'Buscar E00001 ou 1, evento, cliente ou local...',
          type: 'Campo de texto com debounce',
          required: 'Não',
          rules: 'Busca por código completo ou seco, nome do evento, cliente ou local.',
        },
        {
          name: 'Filtros',
          type: 'Botão que expande filtros avançados',
          required: 'Não',
          rules: 'Agrupa Status do Evento, Progresso de Separação no Armazém e o período (Data inicial / Data final).',
        },
      ],
      statuses: [
        {
          label: 'Rascunho / Em edição',
          kind: 'Status da lista logística',
          meaning: 'A lista ainda está sendo montada ou foi reaberta para edição; o cartão mostra o botão Montar Lista.',
          tone: 'amber',
        },
        {
          label: 'Enviada ao Armazém',
          kind: 'Status da lista logística',
          meaning: 'A lista foi enviada e está na fila de separação do Armazém; o botão do cartão vira Abrir Reserva.',
          tone: 'sky',
        },
        {
          label: 'Revisada após envio',
          kind: 'Badge do cartão',
          meaning: 'A lista foi reaberta e reenviada depois do envio original (logisticsListUpdatedAt > logisticsListSentAt).',
          tone: 'amber',
        },
        {
          label: 'Janela pendente',
          kind: 'Badge do cartão',
          meaning: 'O evento ainda não tem saída e retorno definidos pela Logística.',
          tone: 'amber',
        },
      ],
      actions: [
        {
          label: 'Projeto técnico',
          location: 'Cartão do evento (badge vN quando há versão atual)',
          behavior:
            'Abre o diálogo Projeto Técnico com o histórico de versões, envio de nova versão em PDF (até 25 MB) e download.',
        },
        {
          label: 'Montar Lista / Abrir Reserva',
          location: 'Cartão do evento',
          behavior: 'Abre o detalhe logístico do evento em /logistica/eventos/:id.',
        },
        {
          label: 'Mês anterior / Próximo mês',
          location: 'Cabeçalho do Calendário',
          behavior: 'Navega entre os meses da visão Calendário; cada dia mostra os eventos do período.',
        },
      ],
      tips: [
        {
          title: 'Projeto técnico versionado',
          body:
            'O botão Projeto técnico mostra a versão atual (ex.: v3). Envie um novo PDF para criar a próxima versão; o Coordenador baixa automaticamente a versão atual no detalhe do evento.',
        },
      ],
    },
    {
      id: 'detalhe-logistico',
      title: 'Detalhe logístico do evento (/logistica/eventos/:id)',
      lead:
        'O detalhe logístico abre com o cabeçalho de chamada do evento (código, nome, cliente, local, janela logística, ciclo de vida, tags e Viagem) e o botão Editar janela logística / Definir janela logística. Abaixo ficam o painel de listas versionadas e as abas 1. Planejamento & Lista, 2. Acompanhamento Armazém e 3. Romaneio.',
      paragraphs: [
        'O painel “Envio e histórico ao Armazém” (LISTAS VERSIONADAS DE EQUIPAMENTOS) mostra cada Lista enviada, o histórico de status, preview de delta (Equipamentos retirados / adicionados) e as ações Enviar Lista 01 ao armazém, Reenviar {listLabel} ao armazém, Editar lista e Imprimir lista.',
        'A aba 1. Planejamento & Lista tem o catálogo disponível no período (à esquerda) e as Demandas Planejadas (à direita). O catálogo alterna entre as subabas Kits de equipamentos e Equipamentos e Cases, calcula a disponibilidade na janela do evento e bloqueia itens indisponíveis.',
        'A aba 2. Acompanhamento Armazém é somente leitura: mostra o progresso físico das alocações, check-outs, retornos e avarias conforme o Armazém opera. A aba 3. Romaneio gera o Romaneio de Expedição & Conferência imprimível.',
      ],
      images: [
        {
          id: 'logistica-evento',
          file: 'logistica-evento.png',
          alt: 'Detalhe logístico do evento com abas 1. Planejamento & Lista, 2. Acompanhamento Armazém e 3. Romaneio.',
          caption:
            'Detalhe logístico do evento: cabeçalho com janela logística, painel de listas versionadas e abas 1. Planejamento & Lista (catálogo + Demandas Planejadas com visão Por Kits e Avulsos ou Lista Completa), 2. Acompanhamento Armazém e 3. Romaneio.',
          viewport: 'desktop',
        },
        {
          id: 'logistica-kits',
          file: 'logistica-kits.png',
          alt: 'Aba Kits de equipamentos da Logística com KPIs e cards de kits.',
          caption:
            'Aba Kits de equipamentos: KPIs de kits ativos, prontos no estoque e componentes mapeados, filtros por busca/categoria/status e cards com composição, saldo físico montável e ações Editar e Excluir.',
          viewport: 'desktop',
        },
      ],
      fields: [
        {
          name: 'Janela logística (diálogo)',
          type: 'Seletores de data e hora',
          required: 'Sim para enviar a Lista 01',
          rules:
            'Define a saída (retirada no Armazém) e o retorno. Sem janela definida, a lista não pode ser enviada ao Armazém e a alocação física não roda.',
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
          type: 'Seletor de categoria com busca',
          required: 'Não',
          rules: 'Placeholder “Todas as categorias”, busca “Filtrar categoria...”.',
        },
        {
          name: 'Multiplicador de {kit} / Quantidade de {modelo}',
          type: 'Campo numérico com stepper',
          required: 'Sim para aplicar/adicionar',
          rules:
            'Define quantas vezes o kit será aplicado ou quantas unidades do modelo/ case serão adicionadas. Limitado à disponibilidade na janela do evento.',
        },
        {
          name: 'Buscar nas demandas planejadas',
          type: 'Campo de texto',
          required: 'Não',
          rules:
            'Placeholder “Buscar na lista por código (ex.: 1 ou 00001), nome, kit ou observação...”. Filtrável também por categoria.',
        },
      ],
      actions: [
        {
          label: 'Editar janela logística / Definir janela logística',
          location: 'Cabeçalho do detalhe do evento',
          behavior: 'Abre o diálogo de janela logística (saída e retorno). Visível com logistics:manage e evento não terminal.',
        },
        {
          label: 'Enviar Lista 01 ao armazém',
          location: 'Painel Envio e histórico ao Armazém',
          behavior:
            'Envia a primeira lista versionada ao Armazém. Habilitado com janela definida e ao menos uma demanda planejada. Depois do envio as Demandas Planejadas ficam bloqueadas até reabertura.',
          conditions: 'Exige logistics:manage, janela definida e demandas; a lista vira Enviada ao Armazém e entra na fila de Expedição.',
        },
        {
          label: 'Editar lista',
          location: 'Lista enviada / lista ativa no painel de listas',
          behavior:
            'Reabre a lista para edição (status EDITING na Logística e no Armazém). Enquanto estiver em edição, o Armazém fica bloqueado para aquela lista. Enquanto a Lista 01 aguarda início de separação no Armazém, é preciso reabrir para alterar as demandas.',
        },
        {
          label: 'Reenviar {listLabel} ao armazém',
          location: 'Lista em edição',
          behavior: 'Reenvia a lista consolidada ao Armazém mantendo o número da lista.',
        },
        {
          label: 'Enviar {nextListLabel} ao armazém',
          location: 'Painel quando há alterações pendentes (delta)',
          behavior:
            'Cria e envia uma lista delta (ex.: Lista 02) com itens adicionados e retirados em relação à última lista enviada. Exibe preview com totais adicionados/retirados.',
        },
        {
          label: 'Imprimir lista',
          location: 'Lista versionada',
          behavior: 'Abre o layout de impressão da lista de equipamentos do evento.',
        },
        {
          label: 'Aplicar Kit de equipamentos',
          location: 'Catálogo disponível no período (subaba Kits de equipamentos)',
          behavior:
            'Aplica o multiplicador escolhido do kit, explodindo seus cases e equipamentos nas Demandas Planejadas da lista atual.',
        },
        {
          label: 'Adicionar',
          location: 'Catálogo (subaba Equipamentos e Cases)',
          behavior: 'Adiciona a quantidade escolhida do modelo ou case às Demandas Planejadas.',
        },
        {
          label: 'Por Kits e Avulsos / Lista Completa',
          location: 'Cabeçalho das Demandas Planejadas',
          behavior:
            'Alterna a visualização das demandas: agrupada por kit (+ Cases e Equipamentos Avulsos) ou lista completa linear.',
        },
        {
          label: 'Editar demanda',
          location: 'Linha da demanda (ícone lápis)',
          behavior: 'Abre o diálogo para alterar quantidade, observações e dados da demanda.',
          conditions: 'Bloqueado enquanto a lista aguarda início no Armazém ou o evento está terminal.',
        },
        {
          label: 'Remover kit de equipamentos',
          location: 'Cabeçalho do grupo de kit nas Demandas Planejadas',
          behavior: 'Remove o grupo de itens aplicados por aquele kit da lista.',
        },
      ],
      statuses: [
        {
          label: '1. Planejamento & Lista',
          kind: 'Aba do detalhe logístico',
          meaning: 'Montagem das Demandas Planejadas com catálogo e visão por kits/avulsos; mostra o total de linhas.',
          tone: 'amber',
        },
        {
          label: '2. Acompanhamento Armazém',
          kind: 'Aba do detalhe logístico',
          meaning: 'Consulta somente leitura das alocações e do progresso de separação/saída/retorno feito pelo Armazém.',
          tone: 'sky',
        },
        {
          label: '3. Romaneio',
          kind: 'Aba do detalhe logístico',
          meaning: 'Romaneio de Expedição & Conferência para impressão, com lista planejada, unidades físicas e campos de assinatura.',
          tone: 'zinc',
        },
        {
          label: 'Lista 01 / Lista 02 (Delta)',
          kind: 'Versionamento de listas',
          meaning:
            'Cada envio gera um número de lista. Listas posteriores a uma reabertura com diferenças são marcadas como Delta e mostram adicionados/retirados.',
          tone: 'violet',
        },
      ],
      commonErrors: [
        {
          question: 'O botão Enviar Lista 01 ao armazém está desabilitado',
          answer:
            'Confira o tooltip: é necessário definir a janela logística e adicionar ao menos uma demanda planejada. Também é preciso logistics:manage.',
        },
        {
          question: '“O catálogo está bloqueado enquanto a lista aguarda o início da separação no Armazém.”',
          answer:
            'Use Editar lista para reabrir a lista antes de alterar as Demandas Planejadas. Enquanto o Armazém não iniciar a separação, a lista permanece bloqueada para edição direta.',
        },
        {
          question: '“Indisponível no período” / “Indisponível na janela”',
          answer:
            'Não há saldo suficiente do modelo/case/kit na janela logística por causa de reservas sobrepostas, manutenção/avaria ou falta de cadastro. Veja no texto do item qual componente limita o kit.',
        },
      ],
      tips: [
        {
          title: 'Kanban de demanda x Realização',
          body:
            'As Demandas Planejadas ficam bloqueadas quando a lista aguarda início no Armazém. Reabra a lista, edite e reenvie (ou envie a próxima lista delta) para consolidar as mudanças.',
        },
      ],
    },
    {
      id: 'kits-equipamentos',
      title: 'Aba Kits de equipamentos',
      lead:
        'A aba Kits de equipamentos cadastra receitas reutilizáveis de Cases e Equipamentos para aplicar rapidamente em qualquer evento. Cada kit tem código único numérico do Armazém, categoria opcional e composição com quantidades.',
      paragraphs: [
        'A aba mostra KPIs de kits ativos, prontos no estoque e componentes mapeados, busca por código/nome/descrição, filtro de categoria e filtros de exibição (Somente Ativos, Todos os Kits de equipamentos, Arquivados). Cada card exibe código, nome, categoria, composição, saldo físico montável e ações Editar Kit de equipamentos e Excluir (records:delete).',
        'A criação e edição usam a página própria (/logistica/kits/novo e /logistica/kits/:kitId) com layout 50/50 (50% catálogo de modelos à esquerda e 50% composição do kit à direita no desktop). Equipamentos do tipo Em Case não entram avulsos em Kits de equipamentos; use Cases e Equipamentos Individuais.',
      ],
      fields: [
        {
          name: 'Nome do kit de equipamentos *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Mínimo de 2 caracteres. Placeholder “Ex.: Kit de equipamentos P.A. Line Array Médio”.',
        },
        {
          name: 'Código (opcional)',
          type: 'Texto numérico',
          required: 'Não',
          rules:
            'Somente números, único entre Cases, Equipamentos e Kits de equipamentos. Ex.: 00001 ou 1; em branco gera automaticamente pela sequência única do Armazém.',
        },
        {
          name: 'Categoria (opcional)',
          type: 'Seletor de categoria',
          required: 'Não',
          rules: 'Opção “Sem categoria” + categorias ativas do catálogo.',
        },
        {
          name: 'Descrição técnica',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Placeholder “Aplicação recomendada, capacidade de público ou observações de montagem...”.',
        },
        {
          name: 'Quantidade para adicionar {modelo}',
          type: 'Campo numérico com stepper',
          required: 'Sim para incluir o item',
          rules: 'Quantidade inteira entre 1 e 999. Cada linha do kit referencia exatamente um modelo de item ou um modelo de case.',
        },
      ],
      actions: [
        {
          label: 'Novo Kit de equipamentos',
          location: 'Cabeçalho da aba Kits de equipamentos',
          behavior: 'Navega para /logistica/kits/novo (visível com logistics:manage).',
        },
        {
          label: 'Salvar Kit de equipamentos',
          location: 'Página do kit',
          behavior:
            'Valida nome, código e composição e grava o kit. Erros: nome obrigatório, código somente números, ao menos um modelo, quantidades inteiras de 1 a 999.',
        },
        {
          label: 'Editar Kit de equipamentos',
          location: 'Card do kit',
          behavior: 'Abre o kit em /logistica/kits/:kitId para edição (com logistics:manage).',
        },
        {
          label: 'Excluir',
          location: 'Card do kit',
          behavior: 'Exclui o kit permanentemente após confirmação (visível com records:delete).',
        },
      ],
      commonErrors: [
        {
          question: '“Adicione ao menos um modelo de case ou equipamento ao kit de equipamentos.”',
          answer: 'Inclua pelo menos um Case ou Equipamento Individual na composição do kit antes de salvar.',
        },
        {
          question: '“As quantidades do kit de equipamentos devem ser inteiras entre 1 e 999.”',
          answer: 'Ajuste a quantidade de cada linha para um número inteiro entre 1 e 999.',
        },
      ],
    },
    {
      id: 'equipes',
      title: 'Aba Equipes: quadro por evento, equipe sugerida e escalação',
      lead:
        'A aba Equipes exibe um quadro Kanban horizontal com uma coluna por evento operacional. Cada coluna concentra coordenador, valor de coordenação, viagem, etapas de campo e pessoas escaladas — com edição de datas, funções, valores, presença e bloqueios de agenda.',
      paragraphs: [
        'No topo do quadro ficam a Busca rápida (código, evento, local, produtor ou coordenador), o filtro por Linha do evento, os filtros rápidos (Todos, Sem equipe, Viagem), o interruptor Mostrar passados e o botão Atualizar. Quando aberto a partir de um evento específico, o quadro mostra “Exibindo apenas o evento selecionado” com o botão Ver todos os eventos.',
        'Cada coluna de evento traz cabeçalho com data, código, nome, cliente/local, produtor e janela logística; um bloco de Coordenador com botão de selecionar/trocar e o campo Cachê coord.; o interruptor “Esse evento é viagem?”; os botões de adicionar etapa (Montagem, Execução, Desmontagem) com Data * e Hora de início; a lista de Etapas e os botões Equipe de execução e Definir equipe.',
        'As pessoas escaladas aparecem em cartões com badge de presença (Presente / Faltou), badge de atraso quando marcado com atraso, função (clique para abrir Selecionar função), tag azul de Técnico de execução, origem “Adicionado em campo” quando incluída pelo Coordenador, campos de valores Cachê, Viagem (se evento é viagem), Variável e OBS.',
        'Quando uma pessoa é marcada como ausente (Faltou) na etapa, o cartão fica vermelho com a faixa “Faltou nesta etapa — valores zerados” e os campos de valores são exibidos em zero e desabilitados, refletindo exatamente o cálculo financeiro. Em atraso, a presença é registrada com o tempo de atraso e o badge âmbar correspondente.',
      ],
      images: [
        {
          id: 'logistica-equipes',
          file: 'logistica-equipes.png',
          alt: 'Aba Equipes da Logística com quadro por evento, etapas e pessoas escaladas.',
          caption:
            'Aba Equipes: quadro horizontal por evento com coordenador, cachê coord., viagem, etapas, cartões de pessoas com função, presença e valores, além dos botões Definir equipe e Equipe de execução.',
          viewport: 'desktop',
        },
      ],
      fields: [
        {
          name: 'Buscar eventos no quadro de equipes',
          type: 'Campo de texto',
          required: 'Não',
          rules: 'Placeholder “Buscar por código (ex.: E00001 ou 1), evento, local, produtor ou coordenador...”.',
        },
        {
          name: 'Linha do evento',
          type: 'Popover com caixas de seleção',
          required: 'Não',
          rules: 'Seleciona uma ou mais linhas do evento; tem busca interna “Buscar linha do evento...” e botão Limpar.',
        },
        {
          name: 'Cachê coord.',
          type: 'Campo monetário (R$)',
          required: 'Não',
          rules: 'Valor da coordenação do evento; desabilitado até que um coordenador seja selecionado. Placeholder “0,00” quando há coordenador.',
        },
        {
          name: 'Esse evento é viagem?',
          type: 'Interruptor',
          required: 'Não',
          rules: 'Quando ligado, exibe o campo Viagem nos cartões das pessoas e destaca o bloco em âmbar.',
        },
        {
          name: 'Data * (adicionar etapa)',
          type: 'Seletor de data (DatePicker)',
          required: 'Sim',
          rules: 'Placeholder “Selecionar data”. Define a data do dia da etapa escolhida (Montagem, Execução ou Desmontagem).',
        },
        {
          name: 'Hora de início',
          type: 'Campo de horário (HH:MM)',
          required: 'Não',
          rules: 'Placeholder “HH:MM”, máscara de horário. Opcional ao adicionar a etapa.',
        },
        {
          name: 'Cachê / Viagem / Variável / OBS. (pessoa)',
          type: 'Campos monetários e observação no cartão da pessoa',
          required: 'Não',
          rules:
            'Valores em reais (centavos). Cachê e Viagem são pré-preenchidos pela função selecionada; Variável é ajuste livre. Quando a pessoa falta, todos ficam zerados e desabilitados. OBS. guarda observação livre.',
        },
        {
          name: 'Buscar pessoa na equipe',
          type: 'Campo de texto (diálogo Definir equipe)',
          required: 'Não',
          rules: 'Placeholder “Buscar por nome ou função...”. Lista pessoas elegíveis por etapa, indicando função e agenda.',
        },
        {
          name: 'Buscar pessoa na equipe de execução / Filtrar por cargo',
          type: 'Busca e filtro (diálogo Equipe de execução)',
          required: 'Não',
          rules:
            'Placeholder “Buscar por nome ou cargo...”, filtro “Todos os cargos (N)”. Mostra apenas usuários com cargo marcado como Técnico de execução.',
        },
        {
          name: 'Data do dia de Execução *',
          type: 'Seletor de data',
          required: 'Sim quando não há dia de Execução',
          rules: 'Permite criar o primeiro dia de Execução no diálogo Equipe de execução (botão Criar dia de Execução).',
        },
        {
          name: 'Buscar função...',
          type: 'Campo de texto (diálogo Selecionar função)',
          required: 'Não',
          rules:
            'Lista funções ativas do cadastro e funções livres; cada opção mostra o cachê e, em evento de viagem, o adicional de viagem.',
        },
      ],
      actions: [
        {
          label: 'Selecionar coordenador / trocar coordenador',
          location: 'Bloco Coordenador da coluna do evento',
          behavior:
            'Abre o diálogo Selecionar coordenador com busca “Buscar coordenador por nome ou função...”, exibindo função e Cachê padrão. Ao selecionar, o campo Cachê coord. é habilitado.',
        },
        {
          label: 'Adicionar Montagem / Adicionar Execução / Adicionar Desmontagem',
          location: 'Criador de etapa da coluna',
          behavior: 'Cria um novo dia na fase escolhida com data e hora de início opcional.',
        },
        {
          label: 'Editar {etapa} de {data}',
          location: 'Cartão do dia da etapa',
          behavior: 'Abre a edição da data e dos horários de início/fim do dia (formato HH:MM).',
        },
        {
          label: 'Excluir {etapa} de {data}',
          location: 'Cartão do dia da etapa',
          behavior: 'Exclui o dia da etapa após confirmação.',
        },
        {
          label: 'Definir equipe',
          location: 'Seção Etapas da coluna do evento',
          behavior:
            'Abre o diálogo Definir equipe com a Equipe sugerida (planejada por tipo e complexidade) e as pessoas elegíveis por etapa. Pessoas com agenda bloqueada no período da etapa aparecem em vermelho com o cadeado/badge de bloqueio e não podem ser incluídas.',
        },
        {
          label: 'Equipe de execução',
          location: 'Seção Etapas da coluna do evento',
          behavior:
            'Abre o diálogo Equipe de execução (azul) com os dias de Execução, busca por nome/cargo, filtro de cargos técnicos e seleção de pessoas por dia. Também bloqueia pessoas com agenda bloqueada em destaque vermelho.',
        },
        {
          label: 'Salvar equipe',
          location: 'Rodapé do diálogo Definir equipe',
          behavior:
            'Grava as marcações de etapas por pessoa. Se a equipe ficar abaixo da sugerida, abre a confirmação “Confirmar equipe sugerida” com os avisos de planejamento antes de concluir.',
        },
        {
          label: 'Salvar equipe de execução',
          location: 'Rodapé do diálogo Equipe de execução',
          behavior: 'Grava a equipe técnica de execução do evento; a coluna é atualizada e a mensagem “Equipe técnica de execução atualizada.” é exibida.',
        },
        {
          label: 'Alterar função de {pessoa}',
          location: 'Chip de função no cartão da pessoa',
          behavior: 'Abre o diálogo Selecionar função e atualiza função e valores padrão da pessoa (Cachê/Viagem).',
        },
        {
          label: 'Remover {pessoa} da etapa',
          location: 'Ícone X no cartão da pessoa',
          behavior: 'Remove a pessoa daquela etapa.',
        },
        {
          label: 'Ver todos os eventos',
          location: 'Aviso de foco de evento',
          behavior: 'Limpa o filtro de evento específico e volta ao quadro completo.',
        },
      ],
      statuses: [
        {
          label: 'Presente',
          kind: 'Presença',
          meaning: 'Presença confirmada na etapa (badge verde).',
          tone: 'emerald',
        },
        {
          label: 'Faltou',
          kind: 'Presença',
          meaning: 'Pessoa ausente na etapa (badge vermelha). O cartão fica vermelho, os valores são zerados e o texto “Faltou nesta etapa — valores zerados” aparece.',
          tone: 'rose',
        },
        {
          label: 'Atraso (badge de minutos)',
          kind: 'Presença',
          meaning: 'Presença marcada com atraso; exibe badge âmbar com a quantidade de minutos (ex.: atraso de 15 minuto(s)).',
          tone: 'amber',
        },
        {
          label: 'Adicionado em campo',
          kind: 'Origem',
          meaning: 'Pessoa incluída pelo Coordenador durante a operação (tag violeta).',
          tone: 'violet',
        },
        {
          label: 'Técnico de execução',
          kind: 'Cargo',
          meaning: 'Pessoa com cargo técnico habilitado; aparece no diálogo Equipe de execução e recebe tag azul no cartão.',
          tone: 'sky',
        },
        {
          label: 'Agenda bloqueada',
          kind: 'Bloqueio no diálogo de equipe',
          meaning:
            'Pessoa com bloqueio de agenda no período de uma etapa aparece em cartão vermelho com cadeado/badge e não pode ser marcada; se já estava escalada, pode ser removida.',
          tone: 'rose',
        },
        {
          label: 'Equipe sugerida',
          kind: 'Planejamento',
          meaning:
            'Quantidade planejada por cargo/função para o tipo e a complexidade do evento (Configurações → Logística). Exibe avisos quando a equipe salva fica abaixo do planejado.',
          tone: 'amber',
        },
      ],
      commonErrors: [
        {
          question: '“Crie ao menos uma etapa antes de definir a equipe.”',
          answer: 'Adicione pelo menos um dia em Montagem, Execução ou Desmontagem antes de abrir Definir equipe.',
        },
        {
          question: 'Pessoa em vermelho sem poder ser marcada',
          answer:
            'Ela possui bloqueio de agenda cobrindo a data daquela etapa (criado em Meus Eventos → Bloquear agenda). O cartão mostra o período bloqueado; escolha outra pessoa ou ajuste a etapa.',
        },
        {
          question: '“Nenhum usuário ativo possui cargo técnico de execução...”',
          answer:
            'Marque o cargo como Técnico de execução em Configurações → Usuários → Cargos (ou na edição inline do cargo) para que os usuários apareçam na Equipe de execução.',
        },
        {
          question: 'A data da etapa não salva',
          answer: 'Use o formato HH:MM para horários de início e fim e escolha uma data válida no seletor de data.',
        },
      ],
      tips: [
        {
          title: 'Valores zerados ao faltar',
          body:
            'A falta em uma etapa zera Cachê, Viagem e Variável daquela pessoa naquele dia e se reflete no detalhamento de ganhos (Meus Eventos) e na NF-e do colaborador.',
        },
        {
          title: 'Equipe sugerida por tipo e complexidade',
          body:
            'O administrador define a equipe sugerida em Configurações → Logística → Equipe sugerida. O diálogo Definir equipe compara o planejado com o selecionado e avisa quando o nível fica abaixo do planejado.',
        },
      ],
    },
  ],
};
