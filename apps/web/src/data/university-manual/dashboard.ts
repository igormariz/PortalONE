import type { ManualModule } from './types';

export const moduleDashboard: ManualModule = {
  slug: 'dashboard',
  order: 3,
  group: 'Fundamentos',
  title: 'Dashboard',
  shortTitle: 'Dashboard',
  description:
    'Painel inicial do Portal ONE: saudação personalizada, indicadores comerciais e do armazém conforme o perfil, atalhos de acesso rápido e o cartão Sua conta.',
  icon: 'layout-dashboard',
  accent: 'emerald',
  estimatedMinutes: 6,
  lastUpdated: '2026-12-29',
  routes: ['/'],
  permissions: ['dashboard:view (rota autenticada)', 'Seções e atalhos filtrados por permissão'],
  audiences: ['Todos os usuários autenticados'],
  overviewKeywords: [
    'dashboard',
    'página inicial',
    'visão geral',
    'indicadores',
    'acesso rápido',
    'sua conta',
    'permissões efetivas',
    'último login',
    'seção comercial',
    'operação do galpão',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral do Dashboard',
      lead:
        'O Dashboard é a página inicial do Portal ONE (rota /). Ele reúne, em um só lugar, a saudação ao usuário, os indicadores dos módulos liberados para o perfil, os atalhos de acesso rápido e os dados da própria conta.',
      paragraphs: [
        'O cabeçalho usa o eyebrow VISÃO GERAL e o título dinâmico “Olá, {primeiro nome}.” com o subtítulo “Seu painel reúne os indicadores e atalhos dos módulos liberados para o seu perfil em um só lugar.”.',
        'Os atalhos de navegação do próprio cabeçalho aparecem conforme o perfil: Comercial & CRM (quando há permissão de CRM), Armazém (quando há permissão de armazém), Acesso rápido (quando existe ao menos um link liberado) e Sua conta (sempre presente).',
        'O conteúdo é montado dinamicamente: quem não tem permissão de CRM ou Armazém não vê os blocos de indicadores correspondentes e recebe um cartão explicando que ainda não há módulos de indicadores habilitados para o perfil.',
      ],
      images: [
        {
          id: 'dashboard-desktop',
          file: 'dashboard.png',
          alt: 'Dashboard do Portal ONE com saudação, indicadores e cartão Sua conta.',
          caption:
            'Dashboard em desktop: cabeçalho VISÃO GERAL com saudação, seções de indicadores conforme permissão, grade de Acesso rápido e, ao final, o cartão Sua conta com perfis e permissões efetivas.',
          viewport: 'desktop',
        },
      ],
      bullets: [
        'Rota: /.',
        'Acesso: qualquer usuário autenticado; cada bloco e atalho exige a permissão do módulo correspondente.',
        'Atualiza os indicadores em tempo real quando o módulo publica mudanças (CRM, eventos, contratos, armazém etc.).',
        'A seção Sua conta mostra nome, e-mail, perfis vinculados, número de permissões efetivas, último login e data de criação da conta.',
      ],
    },
    {
      id: 'indicadores-crm',
      title: 'Seção Comercial & CRM',
      lead:
        'Exibida quando o usuário possui ao menos uma permissão de CRM (crm:read, crm:manage ou crm:view_all). O bloco tem âncora #comercial-crm e o título “Visão comercial do pipeline”.',
      bullets: [
        'Filtros de período: 7 dias, 30 dias, 90 dias, Este mês, Este ano, Tudo e Personalizado (com data inicial e data final).',
        'Escopo: Todos, Meus leads ou Em colab (conforme permissões).',
        'Filtros adicionais por produtor, origem, tipo de evento, linha do evento e complexidade, quando houver dados.',
        'KPIs principais: Pipeline Ativo, Ganhos / Receita Fechada, Taxa de Conversão e Agenda & Follow-ups (tarefas atrasadas e em breve).',
        'Quando o perfil pode ver todos os leads e existem leads sem produtor, aparece o alerta de leads em Triagem aguardando atribuição.',
      ],
      fields: [
        {
          name: 'Período',
          type: 'Seletor de período',
          required: 'Não',
          rules:
            'Opções 7 dias, 30 dias, 90 dias, Este mês, Este ano, Tudo e Personalizado. Em Personalizado, informe Data inicial e Data final.',
        },
        {
          name: 'Escopo do dashboard',
          type: 'Seletor',
          required: 'Não',
          rules:
            'Opções Todos, Meus leads e Em colab, conforme as permissões do usuário. O filtro de produtor aparece quando o perfil pode ver todos os leads.',
        },
      ],
      tips: [
        {
          title: 'Filtros combinados',
          body:
            'O botão de filtros avançados mostra um contador com a quantidade de filtros ativos. Use o período Personalizado para fechar um mês específico e comparar com o pipeline.',
        },
      ],
    },
    {
      id: 'indicadores-armazem',
      title: 'Seção Armazém (Operação do galpão)',
      lead:
        'Exibida quando o usuário possui permissão de Armazém (equipment:read ou equipment:manage). O bloco tem âncora #dashboard-armazem e o link “Abrir Armazém”.',
      bullets: [
        'Grupo Expedição: Aguardando Separação, Prontos p/ Saída, Eventos em Campo e Com Avaria.',
        'Grupo Inventário: Equipamentos Ativos, Cases Completos, Cases Incompletos e Manutenção / Avaria.',
        'Cada cartão de KPI é clicável e leva ao Armazém; os dados são carregados do backend e atualizados por eventos em tempo real.',
      ],
      tips: [
        {
          title: 'KPI como atalho',
          body:
            'Clique em um cartão de indicador para abrir o Armazém já na visão correspondente e agir sobre a pendência (por exemplo, separação ou cases incompletos).',
        },
      ],
    },
    {
      id: 'acesso-rapido',
      title: 'Acesso rápido',
      lead:
        'Grade de cartões com os módulos liberados para o perfil. Cada cartão mostra ícone, título e uma descrição curta. A âncora da seção é #acesso-rapido.',
      bullets: [
        'CRM / Pipeline — retome leads, tarefas e negociações em andamento (crm:read, crm:manage ou crm:view_all).',
        'Armazém — fila de expedição, separação física, listas e catálogo técnico (equipment:read ou equipment:manage).',
        'Eventos — acompanhe a agenda e o status operacional dos eventos (events:read ou events:manage).',
        'Logística — janelas, Lista de equipamentos e Kits de equipamentos (logistics:read ou logistics:manage).',
        'Coordenador — status de campo, etapas multi-dia e lista de presença (coordinator:read, coordinator:manage ou coordinator:view_all).',
        'Adm/Financeiro — contratos, modelos e pendências administrativas (contracts:read, contracts:manage, contracts:view_all ou finance:read/finance:manage).',
        'Pessoas — clientes, assessorias, fornecedores e MEIs (people:read).',
        'Locais — espaços e endereços oficiais dos eventos (venues:read).',
        'Usuários — acessos, status e perfis da equipe (users:read).',
        'Perfis e permissões — define o que cada perfil acessa (roles:read); o cartão abre /usuarios?tab=perfis.',
        'Configurações — parâmetros e catálogos do sistema (settings:read).',
        'Auditoria — logins, mudanças e ações administrativas (audit:read).',
      ],
      tips: [
        {
          title: 'Atalhos somem conforme o perfil',
          body:
            'Se um módulo não aparece no Acesso rápido, o seu perfil não possui a permissão correspondente. Peça ajuste ao administrador em Usuários → Perfis e permissões.',
        },
      ],
    },
    {
      id: 'sua-conta',
      title: 'Sua conta',
      lead:
        'Cartão fixo no final da página (âncora #sua-conta) com os dados da sessão e um resumo da segurança.',
      bullets: [
        'Nome completo e e-mail do usuário autenticado, com avatar de iniciais.',
        'Badge de status da conta: Ativa (verde) ou Inativa (cinza).',
        'Perfis vinculados exibidos como badges; quando não há perfis, mostra “Nenhum perfil”.',
        'Indicadores: Permissões efetivas, Último login e Conta criada em.',
        'Aviso de segurança: “Sessão protegida com access token em memória e refresh token em cookie HttpOnly.”',
      ],
      actions: [
        {
          label: 'Trocar senha',
          location: 'Barra superior (desktop)',
          behavior: 'Abre o diálogo para alterar a senha da própria conta.',
        },
        {
          label: 'Sair',
          location: 'Barra superior (desktop) e rodapé do drawer mobile',
          behavior: 'Encerra a sessão e volta para /login.',
        },
      ],
      statuses: [
        {
          label: 'Ativa',
          kind: 'Status da conta',
          meaning: 'Usuário ativo e apto a autenticar.',
          tone: 'emerald',
        },
        {
          label: 'Inativa',
          kind: 'Status da conta',
          meaning: 'Conta desativada; não autentica nem mantém sessões.',
          tone: 'zinc',
        },
      ],
      commonErrors: [
        {
          question: '“Ainda não há módulos de indicadores habilitados para o seu perfil”',
          answer:
            'O seu perfil não possui permissão de CRM nem de Armazém. Os atalhos de outros módulos liberados continuam aparecendo em Acesso rápido; para ver os indicadores, solicite a permissão ao administrador.',
        },
        {
          question: 'O Dashboard demora para carregar os indicadores',
          answer:
            'Cada seção carrega seus próprios dados e é atualizada em tempo real. Se uma seção falhar, use o botão de tentar novamente exibido no próprio bloco; as demais continuam funcionando.',
        },
      ],
    },
  ],
};
