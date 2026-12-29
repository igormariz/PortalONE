import type { ManualModule } from './types';

export const moduleAgendaEventos: ManualModule = {
  slug: 'agenda-eventos',
  order: 6,
  group: 'Comercial e Planejamento',
  title: 'Agenda de Eventos',
  shortTitle: 'Agenda de Eventos',
  description:
    'Visão consolidada de eventos, reservas de leads e bloqueios de agenda: legenda de 8 cores, filtros combinados, tabela de 12 colunas e edição rápida das informações do evento ou do lead em um único diálogo.',
  icon: 'calendar-days',
  accent: 'sky',
  estimatedMinutes: 12,
  lastUpdated: '2026-12-29',
  routes: ['/agenda-de-eventos'],
  permissions: [
    'events:read',
    'events:manage',
    'crm:read',
    'crm:manage',
    'crm:view_all',
    'settings:manage',
  ],
  audiences: ['Produção', 'Comercial', 'Logística', 'Coordenadores', 'Gestores'],
  overviewKeywords: [
    'agenda',
    'agenda de eventos',
    'legenda',
    'cores',
    'pink',
    'cênica',
    'one nice experience',
    'reserva',
    'bloqueio',
    'agenda bloqueada',
    'mudança de data',
    'cancelado',
    'kanban de agenda',
    'editar informações do evento',
    'linha do evento',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral da Agenda de Eventos',
      lead:
        'A rota /agenda-de-eventos abre a Agenda de Eventos com o subtítulo “Eventos, reservas e bloqueios por linha do evento.” e o contador de registros ao lado do título. A sidebar fica retrátil (68px) nesta tela e na Logística, expandindo para 256px ao passar o mouse ou focar.',
      paragraphs: [
        'Cada linha da Agenda representa um evento real (EVENT), uma reserva de lead ainda no CRM (LEAD) ou um bloqueio de agenda de um usuário (SCHEDULE_BLOCK). Quando um evento ou lead participa de mais de uma linha do evento, podem existir linhas separadas por linha.',
        'A Agenda é somente leitura para consulta: a edição de dados acontece pelo botão de lápis na coluna AÇÕES, que abre o diálogo “Editar informações do evento” somente para registros onde o seu perfil tem permissão de edição.',
        'A tela recebe atualizações em tempo real (eventos, CRM, equipe, listas, contratos, armazém e coordenador) e recarrega silenciosamente os dados sem recarregar a página.',
      ],
      images: [
        {
          id: 'agenda-desktop',
          file: 'agenda-eventos.png',
          alt: 'Agenda de Eventos com legenda de cores, filtros e tabela de 12 colunas.',
          caption:
            'Agenda de Eventos em desktop: legenda clicável de 8 cores, filtros de busca/mês/ano/linha/complexidade, tabela com 12 colunas (incluindo STATUS / ETAPAS, EQP. CRÍTICOS e ARTISTAS) e coluna AÇÕES fixa à direita.',
          viewport: 'desktop',
        },
      ],
      callout: {
        title: 'Quem pode abrir e quem pode editar',
        body:
          'A rota aceita qualquer uma das permissões de leitura listadas. A edição de um registro exige ser administrador (settings:manage ou perfil admin), ser o produtor responsável ou ser colaborador do item. Bloqueios de agenda nunca são editáveis pela Agenda.',
        tone: 'sky',
      },
    },
    {
      id: 'legenda',
      title: 'Legenda de cores (8 tons)',
      lead:
        'A legenda fica acima dos filtros e cada cor é um botão de filtro: clique em uma cor para exibir apenas linhas daquele tom; clique novamente ou use Limpar para remover o filtro de tom.',
      statuses: [
        {
          label: 'Reserva e/ou contrato em andamento',
          kind: 'Legenda amarela (YELLOW_RESERVED)',
          meaning: 'Lead em reserva de data que ainda não virou evento (ou aguarda contrato em andamento).',
          when: 'Linha de LEAD reservado em linha comum.',
          tone: 'amber',
        },
        {
          label: 'Coordenador com a agenda bloqueada',
          kind: 'Legenda azul (BLUE_BLOCKED)',
          meaning: 'Período em que o coordenador bloqueou a própria agenda. A linha inteira fica azul com “AGENDA BLOQUEADA”.',
          when: 'Linha de SCHEDULE_BLOCK criada em Meus Eventos → Bloquear agenda.',
          tone: 'sky',
        },
        {
          label: 'Mudança de data do Evento (7 dias)',
          kind: 'Legenda laranja (ORANGE_DATE_CHANGED)',
          meaning: 'O evento teve a data civil alterada nos últimos 7 dias. A linha fica laranja como alerta de mudança recente.',
          when: 'Quando a data do evento é alterada para outro dia e ainda está dentro da janela de 7 dias.',
          tone: 'amber',
        },
        {
          label: 'Evento cancelado',
          kind: 'Legenda vermelha (RED_CANCELED)',
          meaning: 'Evento com status CANCELADO. A linha fica vermelha.',
          when: 'Quando o status do evento é CANCELADO.',
          tone: 'rose',
        },
        {
          label: 'PINK · Evento fechado',
          kind: 'Legenda rosa (PINK_CLOSED)',
          meaning: 'Evento fechado (não cancelado) cuja linha do evento é PINK.',
          when: 'Linha do evento PINK em registro EVENT.',
          tone: 'rose',
        },
        {
          label: 'PINK · Data Reservada',
          kind: 'Legenda roxa (PINK_RESERVED)',
          meaning: 'Reserva de lead (ainda não fechado) na linha PINK.',
          when: 'Linha do evento PINK em registro LEAD.',
          tone: 'violet',
        },
        {
          label: 'CÊNICA · Evento fechado',
          kind: 'Legenda verde-limão (CENICA_CLOSED)',
          meaning: 'Evento fechado cuja linha do evento é CÊNICA.',
          when: 'Linha do evento CÊNICA em registro EVENT.',
          tone: 'emerald',
        },
        {
          label: 'CÊNICA · Data Reservada',
          kind: 'Legenda verde-escura (CENICA_RESERVED)',
          meaning: 'Reserva de lead na linha CÊNICA.',
          when: 'Linha do evento CÊNICA em registro LEAD.',
          tone: 'emerald',
        },
      ],
      bullets: [
        'Linhas de eventos em linhas comuns (sem linha PINK/CÊNICA e sem cancelamento/mudança recente) usam o tom DEFAULT_CLOSED (fundo claro alternado).',
        'A legenda tem botão Limpar quando existe um tom selecionado e o item ativo recebe anel de destaque.',
        'A coluna STATUS / ETAPAS também pode exibir badges de ciclo de vida que não correspondem à legenda de tom (por exemplo, “Evento concluído”), pois o tom é calculado separadamente do ciclo de vida.',
      ],
    },
    {
      id: 'filtros',
      title: 'Busca e filtros',
      lead:
        'Os filtros ficam em uma barra abaixo da legenda e filtram os registros no cliente após o carregamento. O botão Atualizar refaz a consulta no servidor.',
      fields: [
        {
          name: 'Busca rápida na agenda',
          type: 'Campo de texto com debounce de 300 ms',
          required: 'Não',
          rules:
            'Placeholder “Buscar código (E00001, L00001 ou 1), contratante, evento, local...”. Aceita código seco (1 → E00001 ou L00001), contratante, assessoria, evento, local, gerente de projeto, coordenador, DJ/VJ/banda, vídeo, piso light way, pixel line, status do ciclo de vida e labels das tags paralelas.',
        },
        {
          name: 'Mês',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções Todos os meses + Janeiro a Dezembro. Filtra pelo mês de eventDate.',
        },
        {
          name: 'Ano',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções Todos os anos + anos do atual-2 ao atual+2 e anos presentes nas linhas.',
        },
        {
          name: 'Linha do evento',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções Linha: Todas, Linha: One Nice Experience, Linha: Pink e Linha: Cênica.',
        },
        {
          name: 'Complexidade',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções Complexidade: Todas + complexidades ativas.',
        },
      ],
      actions: [
        {
          label: 'Limpar busca',
          location: 'Ícone X dentro do campo de busca',
          behavior: 'Limpa o texto da busca rápida.',
        },
        {
          label: 'Atualizar',
          location: 'Barra de filtros',
          behavior: 'Recarrega as linhas da Agenda; exibe spinner enquanto sincroniza.',
        },
        {
          label: 'Limpar (legenda)',
          location: 'Ao lado da legenda quando há tom ativo',
          behavior: 'Remove o filtro de cor e volta a exibir todos os tons.',
        },
      ],
      bullets: [
        'Os filtros de Mês, Ano, Linha, Complexidade, Tom e Busca podem ser combinados.',
        'A busca também prioriza registros cujo código completo coincide com o termo digitado.',
        'A contagem de registros no cabeçalho reflete o resultado dos filtros.',
      ],
    },
    {
      id: 'tabela-colunas',
      title: 'Tabela e as 12 colunas',
      lead:
        'A tabela tem largura mínima de 1320px com rolagem horizontal interna (barra superior sincronizada) e coluna AÇÕES fixa à direita. As linhas têm fundo colorido conforme o tom e o texto se adapta para manter contraste.',
      bullets: [
        '1. DATA DO EVENTO (cabeçalho âmbar): data inicial em pill DD/MM/AAAA; o tooltip mostra o período completo quando há data final diferente.',
        '2. STATUS / ETAPAS (cabeçalho azul): badge do ciclo de vida ou “Agenda bloqueada”, tags paralelas e chips das etapas de campo (Montagem, Execução, Desmontagem) com status e fração de dias; eventos sem etapas mostram “Sem etapas”; leads não exibem etapas.',
        '3. COMPLEXIDADE: badge colorida conforme o nome (Extrema roxa, Alta laranja, Média azul, Baixa lima) ou “—”.',
        '4. CONTRATANTE: nome do cliente em negrito ou “AGENDA BLOQUEADA” em linhas de bloqueio.',
        '5. ASSESSORIA: nome da assessoria ou “—”.',
        '6. EVENTO: código (eventCode ou leadCode) em mono + nome do evento.',
        '7. LOCAL: nome do local ou “—”.',
        '8. GERENTE DE PROJETO: nome do produtor responsável ou “—”.',
        '9. COORDENADOR: nome do coordenador (ou do usuário bloqueado em linhas de bloqueio).',
        '10. EQP. CRÍTICOS (cabeçalho amarelo): blocos “Vídeo:”, “Piso Light Way:” e “Pixel Line:” com os textos preenchidos ou “—”.',
        '11. ARTISTAS (cabeçalho laranja): blocos “DJ:”, “VJ:” e “Banda:” com os textos preenchidos ou “—”.',
        '12. AÇÕES (fixa à direita): lápis “Editar informações do evento” quando o registro é editável para o seu perfil; caso contrário, “—”.',
      ],
      tips: [
        {
          title: 'Role a tabela sem perder a coluna AÇÕES',
          body:
            'A coluna AÇÕES fica fixa à direita. Em telas menores, use a barra de rolagem superior da tabela ou arraste horizontalmente com o touchpad.',
        },
        {
          title: 'Etapas com vários dias',
          body:
            'Os chips de etapa mostram “(concluídos/total)” quando a fase tem mais de um dia planejado e trazem tooltip com o status de cada etapa.',
        },
      ],
    },
    {
      id: 'status-e-etapas',
      title: 'Status, tags e etapas na coluna STATUS / ETAPAS',
      lead:
        'A coluna STATUS / ETAPAS combina três camadas: o status oficial do ciclo de vida (ou Agenda bloqueada), as tags paralelas e os chips das etapas de campo do evento.',
      statuses: [
        {
          label: 'Agenda bloqueada',
          kind: 'Bloqueio',
          meaning: 'Linha azul de um bloqueio de agenda de usuário. As colunas mostram “AGENDA BLOQUEADA” e o nome do usuário em Coordenador.',
          when: 'Registro SCHEDULE_BLOCK.',
          tone: 'sky',
        },
        {
          label: 'Lead evoluindo',
          kind: 'Status do ciclo de vida',
          meaning: 'Reserva de lead ativa no CRM ainda sem evento criado.',
          when: 'Linha de LEAD.',
          tone: 'zinc',
        },
        {
          label: 'Evento cancelado',
          kind: 'Status do ciclo de vida',
          meaning: 'Evento cancelado; linha vermelha.',
          when: 'Evento com status CANCELADO.',
          tone: 'rose',
        },
        {
          label: 'Evento concluído',
          kind: 'Status do ciclo de vida',
          meaning: 'Ciclo operacional encerrado (retorno conferido ou evento finalizado).',
          tone: 'emerald',
        },
        {
          label: 'Não iniciada / Em andamento / Finalizada',
          kind: 'Status da etapa de campo',
          meaning:
            'Chips de cada fase (Montagem, Execução, Desmontagem): Não iniciada (branco/cinza), Em andamento (âmbar) e Finalizada (verde), com ponto colorido correspondente.',
          tone: 'sky',
        },
        {
          label: 'Contrato pendente',
          kind: 'Tag paralela',
          meaning: 'Lead/evento ainda sem contrato assinado.',
          tone: 'amber',
        },
        {
          label: 'Equipe pendente',
          kind: 'Tag paralela',
          meaning: 'Faltam pessoas em ao menos um dia de etapa de campo.',
          tone: 'sky',
        },
        {
          label: 'Revisão de eqp.',
          kind: 'Tag paralela',
          meaning: 'Lista de equipamentos reaberta para edição ou delta/Lista 02+ ainda não concluída.',
          tone: 'violet',
        },
      ],
      bullets: [
        'O status do ciclo de vida considera cancelamento, andamento das listas de equipamentos, checkpoints de campo e retorno — consulte o capítulo Ciclo de Vida Global para o fluxo completo.',
        'A busca da Agenda encontra pelo código/label do status e pelas labels das tags (por exemplo, buscar “Aguardando conf. eqp.” ou “cuidado” localiza as linhas correspondentes).',
      ],
    },
    {
      id: 'editar',
      title: 'Editar informações do evento',
      lead:
        'O botão de lápis na coluna AÇÕES abre o diálogo “Editar informações do evento” (EVENT) ou “Atualize os dados do lead em reserva na agenda.” (LEAD). O diálogo tem atalhos de seção no topo e salva o evento em uma única ação.',
      paragraphs: [
        'Para EVENT, a edição inclui dados do evento, técnica & atrações, comercial & equipe, cliente, assessoria, local, observações e documentos. Ao alterar a data para outro dia civil, aparece o aviso “Ao alterar a data, o evento ficará destacado em laranja na Agenda por 7 dias.” e o evento passa a usar o tom ORANGE_DATE_CHANGED.',
        'O status do evento é alterado no próprio diálogo (somente EVENT): a lista mostra o status atual e os próximos permitidos. Se o novo status for CANCELADO, o campo “Motivo do cancelamento” fica disponível. A mudança chama a mesma rota de status do detalhe do evento.',
        'Para LEAD (reserva), o diálogo edita os dados do lead em reserva sem alterar status de evento (não há campo de status nem coordenador). Documentos de orçamento/projeto do lead podem ser baixados por blob autenticado.',
      ],
      fields: [
        {
          name: 'Nome do evento *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Máximo de 200 caracteres. Mínimo de 2 caracteres; erro “Informe o nome do evento.”.',
        },
        {
          name: 'Tipo do evento',
          type: 'Seletor',
          required: 'Sim para EVENT',
          rules: 'Opções “Não informado” + tipos ativos. Erro “Selecione o tipo do evento.” quando vazio em EVENT.',
        },
        {
          name: 'Complexidade do evento',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções “Não informada” + complexidades ativas.',
        },
        {
          name: 'Data e hora',
          type: 'Seletor de data e hora',
          required: 'Sim',
          rules: 'Placeholder “Selecione data e hora”. Erro “Informe a data e hora do evento.” se vazio ou inválida.',
        },
        {
          name: 'Duração do evento',
          type: 'Dois campos numéricos (Horas e Minutos)',
          required: 'Sim',
          rules: 'Duração total deve ser maior que zero; erro “Informe uma duração maior que zero.”. A Data final é calculada somando a duração.',
        },
        {
          name: 'Linha do evento',
          type: 'Seletor de opção única',
          required: 'Não',
          rules: 'Máximo de uma linha; clicar na opção ativa desmarca.',
        },
        {
          name: 'Status do evento',
          type: 'Seletor (somente EVENT)',
          required: 'Não',
          rules: 'Lista o status atual e os próximos status permitidos pelo evento (ex.: Planejamento, Confirmado, Em execução, Finalizado, Cancelado).',
        },
        {
          name: 'Motivo do cancelamento',
          type: 'Texto (aparece quando status = Cancelado)',
          required: 'Não',
          rules: 'Até 2000 caracteres. Placeholder “Opcional”.',
        },
        {
          name: 'Vídeo / PISO LIGHT WAY / PIXEL LINE',
          type: 'Áreas de texto (Técnica & Atrações)',
          required: 'Não',
          rules: 'Até 5000 caracteres cada, preenchidos conforme o briefing técnico.',
        },
        {
          name: 'DJ / VJ / Banda',
          type: 'Seletor PF/PJ com opção de texto livre',
          required: 'Não',
          rules: 'Permite vincular cadastro PF/PJ ou usar texto livre.',
        },
        {
          name: 'Origem do lead',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções “Não informada” + origens ativas.',
        },
        {
          name: 'Valor previsto pelo cliente',
          type: 'Campo monetário (R$)',
          required: 'Não',
          rules: 'Máscara de centavos, placeholder “0,00”.',
        },
        {
          name: 'Produtor responsável',
          type: 'Seletor com busca',
          required: 'Sim na prática (padrão sem produtor)',
          rules: 'Placeholder “Selecione o produtor”; sem opção de limpar.',
        },
        {
          name: 'Coordenador',
          type: 'Seletor com busca (somente EVENT)',
          required: 'Não',
          rules: 'Placeholder “Sem coordenador”, busca “Buscar coordenador...”, permite limpar.',
        },
        {
          name: 'Colaboradores (Colab)',
          type: 'Seletor múltiplo de usuários',
          required: 'Não',
          rules: 'Colaboradores também podem visualizar e editar o item na Agenda de Eventos.',
        },
        {
          name: 'Contrato como *',
          type: 'Seletor (PF ou PJ)',
          required: 'Quando cliente é PF e PJ',
          rules: 'Aparece quando o cliente vinculado possui PF e PJ; escolha qual documento será usado no contrato.',
        },
        {
          name: 'Cliente',
          type: 'Seletor de pessoa com busca',
          required: 'Sim para EVENT',
          rules: 'Erro “Selecione o cliente do evento.” quando vazio em EVENT. Aviso âmbar quando ainda não vinculado.',
        },
        {
          name: 'Assessoria',
          type: 'Seletor de pessoa com busca',
          required: 'Não',
          rules: 'Opcional; busca pessoas da classificação assessoria.',
        },
        {
          name: 'Local do evento',
          type: 'Seletor de local com busca',
          required: 'Sim para EVENT',
          rules: 'Erro “Selecione o local do evento.” quando vazio em EVENT.',
        },
        {
          name: 'Observações operacionais / briefing técnico',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres. Placeholder “Observações sobre o evento...”.',
        },
      ],
      actions: [
        {
          label: 'Editar informações do evento',
          location: 'Coluna AÇÕES da tabela (ícone lápis)',
          behavior: 'Abre o diálogo de edição do EVENT ou LEAD correspondente.',
          conditions: 'Visível apenas quando canEditInfo é verdadeiro (admin, produtor ou colaborador).',
        },
        {
          label: 'Salvar alterações',
          location: 'Rodapé do diálogo de edição',
          behavior:
            'Valida os campos, salva o evento/lead e fecha o diálogo recarregando a Agenda. Em EVENT, se o status mudou, chama a alteração de status com motivo quando cancelado. Botão “Salvando...” durante o envio.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé do diálogo',
          behavior: 'Fecha sem salvar; desabilitado durante o salvamento.',
        },
        {
          label: 'Baixar',
          location: 'Seção Documentos do diálogo',
          behavior: 'Baixa o PDF de orçamento/projeto vinculado via blob autenticado.',
        },
      ],
      commonErrors: [
        {
          question: '“Selecione o cliente do evento.” / “Selecione o local do evento.”',
          answer: 'Eventos exigem cliente e local vinculados. Escolha um cadastro existente ou crie um pelos botões de cadastro rápido.',
        },
        {
          question: '“Informe a data e hora do evento.”',
          answer: 'Escolha data e hora no seletor (DatePicker/DateTimePicker). Campos de data nativos do navegador não são usados no Portal ONE.',
        },
        {
          question: 'O lápis não aparece na minha linha',
          answer:
            'Você não é administrador, produtor responsável nem colaborador do registro. Bloqueios de agenda também nunca são editáveis pela Agenda.',
        },
      ],
    },
  ],
};
