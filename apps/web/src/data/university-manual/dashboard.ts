import type { ManualModule } from './types';

export const moduleDashboard: ManualModule = {
  slug: 'dashboard',
  order: 3,
  group: 'Fundamentos',
  title: 'Dashboard',
  shortTitle: 'Dashboard',
  description:
    'Tela inicial do Portal ONE: saudação com o seu nome, indicadores de vendas e do Armazém conforme o seu perfil, atalhos de acesso rápido e o bloco Sua conta.',
  icon: 'layout-dashboard',
  accent: 'emerald',
  estimatedMinutes: 6,
  lastUpdated: '2026-12-29',
  whereToFind: [
    'Menu lateral → Dashboard',
    'Também é a primeira tela que abre depois de entrar no Portal ONE',
  ],
  whoCanAccess: [
    'Qualquer pessoa com acesso ao Portal ONE',
    'Cada bloco e atalho aparece somente se o seu perfil tiver acesso ao módulo correspondente',
  ],
  audiences: ['Todos os usuários do Portal ONE'],
  overviewKeywords: [
    'dashboard',
    'página inicial',
    'visão geral',
    'indicadores',
    'acesso rápido',
    'sua conta',
    'permissões',
    'último acesso',
    'área comercial',
    'operações do armazém',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral do Dashboard',
      lead:
        'O Dashboard é a página inicial do Portal ONE. Em um só lugar, você vê uma saudação com o seu nome, os indicadores dos módulos liberados para o seu perfil, os atalhos de acesso rápido e os dados da sua conta.',
      paragraphs: [
        'No topo aparece o título “Olá, [seu primeiro nome].” e o texto “Seu painel reúne os indicadores e atalhos dos módulos liberados para o seu perfil em um só lugar.”.',
        'Os atalhos do cabeçalho aparecem conforme o seu perfil: Comercial e CRM (quando você tem acesso ao CRM), Armazém (quando tem acesso ao Armazém), Acesso rápido (quando existe algum atalho liberado) e Sua conta (sempre aparece).',
        'Se o seu perfil não tiver acesso ao CRM nem ao Armazém, esses blocos de indicadores não aparecem. Em vez deles, surge um aviso explicando que ainda não há indicadores liberados para o seu perfil.',
      ],
      images: [
        {
          id: 'dashboard-computador',
          file: 'dashboard.png',
          alt: 'Dashboard do Portal ONE com saudação, indicadores e o bloco Sua conta.',
          caption:
            'Dashboard no computador: no topo ficam a saudação e os atalhos de navegação; no meio aparecem os indicadores liberados para o perfil; no fim ficam a grade de Acesso rápido e o bloco Sua conta com perfis e permissões.',
          viewport: 'computador',
        },
      ],
      bullets: [
        'Onde fica: Menu lateral → Dashboard. Também é a primeira tela após entrar no sistema.',
        'Quem pode ver: qualquer pessoa com acesso ao Portal ONE. Cada bloco e atalho depende do módulo liberado para o perfil.',
        'Os indicadores se atualizam sozinhos quando alguém altera dados no CRM, em Eventos, em Contratos ou no Armazém.',
        'No bloco Sua conta aparecem o seu nome, e-mail, perfis vinculados, quantidade de permissões, último acesso e data de criação da conta.',
      ],
    },
    {
      id: 'indicadores-crm',
      title: 'Bloco Comercial e CRM',
      lead:
        'Aparece quando o seu perfil tem acesso ao CRM. O bloco traz o título “Visão comercial do pipeline” e mostra como estão os leads e as vendas.',
      bullets: [
        'Filtros de período: 7 dias, 30 dias, 90 dias, Este mês, Este ano, Tudo e Personalizado (com data inicial e data final).',
        'Escopo: Todos, Meus leads ou Em colab, conforme o que o seu perfil pode ver.',
        'Filtros extras por produtor, origem, tipo de evento, linha do evento e complexidade, quando existirem dados.',
        'Indicadores principais: Pipeline Ativo, Ganhos / Receita Fechada, Taxa de Conversão e Agenda e retornos (tarefas atrasadas e que vencem em breve).',
        'Quando o seu perfil pode ver todos os leads e existem leads sem produtor, aparece um aviso de leads em Triagem aguardando um responsável.',
      ],
      fields: [
        {
          name: 'Período',
          type: 'Campo de escolha',
          required: 'Não',
          rules:
            'Permite escolher 7 dias, 30 dias, 90 dias, Este mês, Este ano, Tudo ou Personalizado. Em Personalizado, informe a Data inicial e a Data final.',
        },
        {
          name: 'Escopo do dashboard',
          type: 'Campo de escolha',
          required: 'Não',
          rules:
            'Permite escolher Todos, Meus leads ou Em colab, conforme as permissões do seu perfil. O filtro de produtor só aparece para quem pode ver todos os leads.',
        },
      ],
      tips: [
        {
          title: 'Combinação de filtros',
          body:
            'O botão de filtros avançados mostra quantos filtros estão ativos. Use o período Personalizado para fechar um mês específico e comparar com o funil de vendas.',
        },
      ],
    },
    {
      id: 'indicadores-armazem',
      title: 'Bloco Armazém (operações do galpão)',
      lead:
        'Aparece quando o seu perfil tem acesso ao Armazém. O bloco traz o botão “Abrir Armazém” e mostra os números principais do galpão.',
      bullets: [
        'Grupo Expedição: Aguardando Separação, Prontos p/ Saída, Eventos em Campo e Com Avaria.',
        'Grupo Inventário: Equipamentos Ativos, Cases Completos, Cases Incompletos e Manutenção / Avaria.',
        'Cada cartão de indicador pode ser clicado e leva ao Armazém. Os números são atualizados automaticamente quando o Armazém registra movimentações.',
      ],
      tips: [
        {
          title: 'Indicador como atalho',
          body:
            'Clique em um cartão de indicador para abrir o Armazém já na visão correspondente e resolver a pendência, como uma separação parada ou um case incompleto.',
        },
      ],
    },
    {
      id: 'acesso-rapido',
      title: 'Acesso rápido',
      lead:
        'Grade de cartões com os módulos liberados para o seu perfil. Cada cartão mostra um ícone, o nome do módulo e uma descrição curta.',
      bullets: [
        'CRM / Pipeline — acompanhe leads, tarefas e negociações em andamento.',
        'Armazém — fila de expedição, separação, listas e catálogo de Cases, Equipamentos e Categorias.',
        'Eventos — acompanhe a agenda e o andamento dos eventos.',
        'Logística — janelas, Lista de equipamentos e Kits de equipamentos.',
        'Coordenador — status de campo, etapas de vários dias e lista de presença.',
        'Adm/Financeiro — contratos, modelos e pendências administrativas.',
        'Pessoas — clientes, assessorias, fornecedores e MEIs.',
        'Locais — espaços e endereços usados nos eventos.',
        'Usuários — acessos, status e perfis da equipe.',
        'Perfis e permissões — define o que cada perfil pode acessar; o cartão abre a aba de perfis em Usuários.',
        'Configurações — parâmetros e cadastros auxiliares do sistema.',
        'Auditoria — acessos, mudanças e ações administrativas.',
      ],
      tips: [
        {
          title: 'Os atalhos mudam conforme o perfil',
          body:
            'Se um módulo não aparece no Acesso rápido, o seu perfil não tem permissão para ele. Peça o ajuste ao administrador em Usuários → Perfis e permissões.',
        },
      ],
    },
    {
      id: 'sua-conta',
      title: 'Sua conta',
      lead:
        'Bloco fixo no final da página com os dados do seu acesso e um resumo das suas permissões.',
      bullets: [
        'Nome completo e e-mail da pessoa que está usando o sistema, com as iniciais na foto de perfil.',
        'Etiqueta de status da conta: Ativa (verde) ou Inativa (cinza).',
        'Perfis vinculados aparecem como etiquetas. Se não houver nenhum, aparece “Nenhum perfil”.',
        'Indicadores: Permissões efetivas, Último acesso e Conta criada em.',
        'Aviso de segurança: a sessão fica protegida e o sistema encerra o acesso quando você clica em Sair.',
      ],
      actions: [
        {
          label: 'Trocar senha',
          location: 'Barra superior no computador',
          behavior: 'Abre a janela para alterar a senha da sua própria conta.',
        },
        {
          label: 'Sair',
          location: 'Barra superior no computador e rodapé do menu lateral no celular',
          behavior: 'Encerra o seu acesso e volta para a tela de entrada do Portal ONE.',
        },
      ],
      statuses: [
        {
          label: 'Ativa',
          kind: 'Status da conta',
          meaning: 'A conta está liberada para entrar no Portal ONE.',
          tone: 'emerald',
        },
        {
          label: 'Inativa',
          kind: 'Status da conta',
          meaning: 'A conta está desativada e não consegue entrar nem continuar conectada.',
          tone: 'zinc',
        },
      ],
      commonErrors: [
        {
          question: '“Ainda não há módulos de indicadores habilitados para o seu perfil”',
          answer:
            'O seu perfil não tem acesso ao CRM nem ao Armazém. Os atalhos dos outros módulos liberados continuam aparecendo em Acesso rápido. Para ver os indicadores, peça a liberação ao administrador.',
        },
        {
          question: 'O Dashboard demora para mostrar os indicadores',
          answer:
            'Cada bloco busca as próprias informações e se atualiza sozinho. Se um bloco falhar, clique no botão de tentar novamente que aparece nele. Os demais continuam funcionando.',
        },
      ],
    },
  ],
};
