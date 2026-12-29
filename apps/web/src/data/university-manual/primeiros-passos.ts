import type { ManualModule } from './types';

export const modulePrimeirosPassos: ManualModule = {
  slug: 'primeiros-passos',
  order: 1,
  group: 'Fundamentos',
  title: 'Primeiros Passos & Conceitos Gerais',
  shortTitle: 'Primeiros Passos',
  description:
    'Aprenda a entrar no Portal ONE, trocar a senha, entender o menu lateral fixo, retrátil e mobile, os perfis e permissões RBAC, a busca por código seco, a atualização em tempo real por SSE e as diferenças entre desktop e celular.',
  icon: 'rocket',
  accent: 'amber',
  estimatedMinutes: 12,
  lastUpdated: '2026-12-29',
  routes: ['/login', '/', '/universidade-one', '/universidade-one/manual'],
  permissions: ['Sessão autenticada', 'records:delete (exclusão permanente)'],
  audiences: ['Todos os usuários do Portal ONE', 'Novos colaboradores', 'Administradores'],
  overviewKeywords: [
    'login',
    'entrar',
    'senha',
    'trocar senha',
    'sair',
    'logout',
    'menu lateral',
    'sidebar',
    'drawer',
    'permissões',
    'RBAC',
    'records:delete',
    'código seco',
    'SSE',
    'tempo real',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral do Portal ONE',
      lead:
        'O Portal ONE concentra a operação comercial, logística, armazém, coordenação de campo, financeiro e administração em um único sistema com identidade visual Studio Glow.',
      paragraphs: [
        'Este manual foi escrito a partir das telas reais do sistema. Cada capítulo apresenta campos, botões, regras, status e fluxos práticos do módulo correspondente. Use a busca global no topo para localizar rapidamente um botão, campo, status ou conceito.',
        'A navegação principal ocorre pelo menu lateral esquerdo (desktop) ou drawer (celular). A barra superior mostra o título da página atual, o usuário autenticado, seus perfis e as ações de conta.',
      ],
      bullets: [
        'Acesso protegido por login com e-mail e senha; a sessão usa access token em memória e refresh token em cookie HttpOnly.',
        'O menu lateral é filtrado pelas permissões efetivas do usuário, calculadas no servidor a cada requisição privada.',
        'A área Universidade ONE está disponível para qualquer usuário autenticado, sem exigir permissão administrativa.',
        'Diversas telas recebem atualizações em tempo real por SSE (Server-Sent Events), sem recarregar a página.',
      ],
      images: [
        {
          id: 'login-desktop',
          file: 'login.png',
          alt: 'Tela de login do Portal ONE com os campos E-mail e Senha e o botão Entrar.',
          caption:
            'Tela de login: à esquerda (desktop) ficam os destaques de acesso controlado, equipe organizada e operação monitorada; à direita está o formulário com E-mail, Senha e o botão Entrar.',
          viewport: 'desktop',
        },
      ],
      callout: {
        title: 'Terminologia oficial',
        body:
          'Ao longo de todo o Portal ONE e deste manual, use os nomes oficiais das áreas: Lista de equipamentos, Kits de equipamentos, Cases, Equipamentos e Unidades.',
        tone: 'amber',
      },
    },
    {
      id: 'login-e-sessao',
      title: 'Login, sessão e saída',
      lead:
        'A rota /login é pública e redireciona usuários já autenticados para o dashboard. Após o login, o usuário é levado para a rota que tentou acessar originalmente ou para o dashboard (/).',
      steps: [
        {
          title: 'Abra o Portal ONE',
          description:
            'Acesse o endereço do sistema. Se a API não estiver configurada no build (VITE_API_URL), a tela exibe um aviso âmbar e mantém campos e botão desabilitados.',
        },
        {
          title: 'Informe e-mail e senha',
          description:
            'Digite o e-mail corporativo no campo E-mail e a senha no campo Senha. Use o ícone de olho para mostrar ou ocultar a senha.',
        },
        {
          title: 'Clique em Entrar',
          description:
            'O botão muda para “Entrando...” durante a requisição. Credenciais inválidas exibem uma mensagem genérica, sem revelar se o e-mail existe.',
        },
        {
          title: 'Sessão autenticada',
          description:
            'O sistema carrega usuário, perfis e permissões, abre a conexão SSE e mostra a rota solicitada. Ao recarregar a página, a sessão é restaurada pelo cookie de refresh.',
        },
        {
          title: 'Sair',
          description:
            'Use o botão Sair no topo (desktop) ou no rodapé do drawer (mobile). O botão mostra “Saindo...” enquanto encerra a sessão e redireciona para /login.',
        },
      ],
      fields: [
        {
          name: 'E-mail',
          type: 'Campo de texto, tipo email',
          required: 'Sim',
          rules:
            'Preenchimento obrigatório. Deve ter formato de e-mail válido e corresponde ao e-mail de login do usuário. Placeholder: “voce@empresa.com”. Autocomplete: email.',
        },
        {
          name: 'Senha',
          type: 'Campo de senha (alterna texto/oculto)',
          required: 'Sim',
          rules:
            'Preenchimento obrigatório. O botão de olho alterna entre mostrar e ocultar a senha (aria-label “Mostrar senha”/“Ocultar senha”). Autocomplete: current-password.',
        },
      ],
      actions: [
        {
          label: 'Entrar',
          location: 'Formulário de login',
          behavior:
            'Valida os campos nativos, envia as credenciais para /api/public/auth/login e, em caso de sucesso, redireciona para a rota original ou dashboard.',
          conditions:
            'Desabilitado enquanto envia ou quando VITE_API_URL é inválida. Durante o envio exibe “Entrando...”.',
        },
        {
          label: 'Mostrar senha / Ocultar senha',
          location: 'Ícone de olho dentro do campo Senha',
          behavior: 'Alterna a visibilidade da senha digitada.',
        },
        {
          label: 'Trocar senha',
          location: 'Barra superior (desktop)',
          behavior: 'Abre o diálogo de troca de senha.',
        },
        {
          label: 'Senha',
          location: 'Rodapé do drawer mobile',
          behavior: 'Abre o diálogo de troca de senha no celular.',
        },
        {
          label: 'Sair',
          location: 'Barra superior (desktop) e rodapé do drawer mobile',
          behavior:
            'Encerra a sessão no servidor, limpa o contexto e navega para /login. Exibe “Saindo...” e fica desabilitado durante a operação.',
        },
      ],
      statuses: [
        {
          label: 'Entrando...',
          kind: 'Estado do botão',
          meaning: 'Requisição de login em andamento.',
          when: 'Enquanto a chamada de autenticação não termina.',
          tone: 'amber',
        },
        {
          label: 'Saindo...',
          kind: 'Estado do botão',
          meaning: 'Logout em andamento.',
          when: 'Enquanto a sessão é encerrada.',
          tone: 'zinc',
        },
        {
          label: 'Aviso de API não configurada',
          kind: 'Alerta',
          meaning:
            'VITE_API_URL ausente ou inválida: o login fica indisponível até o build ser corrigido.',
          when: 'Exibido acima do formulário quando a configuração falha.',
          tone: 'amber',
        },
      ],
      tips: [
        {
          title: 'Sessão segura',
          body:
            'O access token fica apenas em memória; o refresh token é armazenado em cookie HttpOnly e rotacionado a cada uso. Não compartilhe sua senha nem cookies de sessão.',
        },
        {
          title: 'Sessão expirada',
          body:
            'Se a sessão cair, o sistema tenta renovar automaticamente. Em caso de falha, redireciona para /login preservando a rota original para retornar após entrar.',
        },
      ],
      commonErrors: [
        {
          question: '“Muitas tentativas. Aguarde alguns minutos e tente novamente.”',
          answer:
            'O login possui limite de tentativas para proteção contra força bruta. Aguarde o período indicado ou solicite suporte ao administrador.',
        },
        {
          question: 'O botão Entrar está desabilitado',
          answer:
            'Verifique o aviso âmbar no topo do formulário: normalmente indica VITE_API_URL ausente/inválida no ambiente de build.',
        },
      ],
    },
    {
      id: 'trocar-senha',
      title: 'Trocar senha',
      lead:
        'O diálogo “Trocar senha” é acessado pelo botão Trocar senha no topo (desktop) ou pelo botão Senha no drawer mobile. Ao alterar a senha, as demais sessões abertas do usuário são encerradas.',
      fields: [
        {
          name: 'Senha atual',
          type: 'Campo de senha',
          required: 'Sim',
          rules:
            'Informe a senha atual correta. Autocomplete: current-password. Desabilitado durante o envio.',
        },
        {
          name: 'Nova senha',
          type: 'Campo de senha',
          required: 'Sim',
          rules:
            'Mínimo de 8 caracteres. Autocomplete: new-password. Deve ser diferente da senha atual (validação do servidor).',
        },
        {
          name: 'Confirmar nova senha',
          type: 'Campo de senha',
          required: 'Sim',
          rules:
            'Deve ser idêntica à Nova senha. Se divergir, o sistema exibe “A confirmação da nova senha não confere.”',
        },
      ],
      actions: [
        {
          label: 'Alterar senha',
          location: 'Rodapé do diálogo Trocar senha',
          behavior:
            'Valida os campos, envia a alteração e exibe “Senha alterada com sucesso. Sua sessão atual continua ativa.” O botão vira “Salvando...” e depois fica desabilitado.',
          conditions:
            'Exige senha atual correta, nova senha com pelo menos 8 caracteres e confirmação igual.',
        },
        {
          label: 'Cancelar / Fechar',
          location: 'Rodapé do diálogo',
          behavior:
            'Fecha o diálogo. Depois do sucesso, o rótulo do botão passa a ser “Fechar”.',
        },
      ],
      steps: [
        {
          title: 'Abra o diálogo',
          description: 'Clique em “Trocar senha” (desktop) ou “Senha” (mobile).',
        },
        {
          title: 'Preencha os três campos',
          description:
            'Informe a Senha atual, a Nova senha (mínimo 8 caracteres) e a confirmação.',
        },
        {
          title: 'Confirme',
          description:
            'Clique em “Alterar senha”. Em caso de sucesso, feche o diálogo; as demais sessões serão encerradas.',
        },
      ],
      commonErrors: [
        {
          question: '“A confirmação da nova senha não confere.”',
          answer:
            'A Nova senha e a Confirmar nova senha precisam ser exatamente iguais, incluindo maiúsculas, minúsculas e símbolos.',
        },
        {
          question: 'A senha atual foi rejeitada',
          answer: 'Confirme se a senha digitada está correta e tente novamente.',
        },
      ],
    },
    {
      id: 'menu-e-navegacao',
      title: 'Menu lateral, sidebar retrátil, drawer e cabeçalho',
      lead:
        'O menu lateral esquerdo agrupa os módulos de Operação e Administração. Em /agenda-de-eventos e /logistica, a sidebar fica recolhida em 68px e expande para 256px em overlay ao passar o mouse ou receber foco.',
      bullets: [
        'Sidebar expandida padrão (256px): exibe o logo P1/PortalONE, os grupos Operação e Administração, os itens permitidos ao usuário e o rodapé com o botão Universidade ONE.',
        'Sidebar retrátil (68px) em /agenda-de-eventos e /logistica: exibe apenas os ícones; title/aria-label mostram o nome de cada item; ao passar o mouse ou focar, expande para 256px em overlay.',
        'O item Eventos aparece no menu quando o usuário tem events:read/events:manage e não tem permissão de CRM; usuários com CRM acessam Eventos pelo próprio item CRM/Pipeline.',
        'Drawer mobile (abaixo de lg): aberto pelos botões “Abrir menu” (ícone hambúrguer) ou pelo avatar “Abrir conta e navegação”; fecha ao clicar em qualquer item, no X ou fora.',
        'Barra superior: mostra o título da página atual, “Painel administrativo”, avatar, nome, perfis, botão Trocar senha e Sair (desktop). No mobile mostra botão de menu e avatar.',
        'Rodapé do menu: botão Universidade ONE (ícone GraduationCap + texto “Universidade ONE” e sublabel “Manual e treinamentos”). Visível para qualquer usuário autenticado, inclusive perfis restritos; na sidebar recolhida mostra o ícone com title “Universidade ONE”; no drawer fecha o drawer ao clicar.',
      ],
      actions: [
        {
          label: 'Universidade ONE',
          location: 'Rodapé do menu lateral esquerdo e do drawer mobile',
          behavior:
            'Abre o hub da Universidade ONE em /universidade-one. No drawer mobile, fecha o menu ao navegar.',
          conditions:
            'Disponível para qualquer usuário autenticado, sem exigir permissão administrativa.',
        },
        {
          label: 'Abrir menu',
          location: 'Barra superior mobile (ícone de hambúrguer)',
          behavior: 'Abre o drawer de navegação e conta.',
          conditions: 'Visível apenas abaixo do breakpoint lg.',
        },
        {
          label: 'Abrir conta e navegação',
          location: 'Avatar circular na barra superior mobile',
          behavior: 'Abre o mesmo drawer de navegação e conta.',
          conditions: 'Visível apenas abaixo do breakpoint lg.',
        },
        {
          label: 'Fechar menu',
          location: 'Canto superior direito do drawer mobile (ícone X)',
          behavior: 'Fecha o drawer sem navegar.',
        },
        {
          label: 'Dashboard',
          location: 'Menu lateral > Operação',
          behavior: 'Navega para /.',
        },
        {
          label: 'Meus Eventos',
          location: 'Menu lateral > Operação',
          behavior: 'Navega para /meus-eventos.',
        },
        {
          label: 'CRM / Pipeline',
          location: 'Menu lateral > Operação',
          behavior: 'Navega para /crm.',
          conditions: 'Exige crm:read, crm:manage ou crm:view_all.',
        },
        {
          label: 'Agenda de Eventos',
          location: 'Menu lateral > Operação',
          behavior: 'Navega para /agenda-de-eventos.',
          conditions:
            'Exige events:read, events:manage, crm:read, crm:manage, crm:view_all ou settings:manage.',
        },
        {
          label: 'Eventos',
          location: 'Menu lateral > Operação',
          behavior: 'Navega para /eventos.',
          conditions:
            'Exige events:read/events:manage e não possuir permissão de CRM.',
        },
        {
          label: 'Armazém',
          location: 'Menu lateral > Operação',
          behavior: 'Navega para /armazem.',
          conditions: 'Exige equipment:read ou equipment:manage.',
        },
        {
          label: 'Logística',
          location: 'Menu lateral > Operação',
          behavior: 'Navega para /logistica.',
          conditions: 'Exige logistics:read ou logistics:manage.',
        },
        {
          label: 'Coordenador',
          location: 'Menu lateral > Operação',
          behavior: 'Navega para /coordenador.',
          conditions:
            'Exige coordinator:read, coordinator:manage ou coordinator:view_all.',
        },
        {
          label: 'Adm/Financeiro',
          location: 'Menu lateral > Operação',
          behavior: 'Navega para /adm-financeiro.',
          conditions:
            'Exige contracts:read, contracts:manage, contracts:view_all, finance:read ou finance:manage.',
        },
        {
          label: 'Pessoas',
          location: 'Menu lateral > Operação',
          behavior: 'Navega para /pessoas.',
          conditions: 'Exige people:read.',
        },
        {
          label: 'Locais',
          location: 'Menu lateral > Operação',
          behavior: 'Navega para /locais.',
          conditions: 'Exige venues:read.',
        },
        {
          label: 'Usuários',
          location: 'Menu lateral > Administração',
          behavior: 'Navega para /usuarios.',
          conditions: 'Exige users:read ou roles:read.',
        },
        {
          label: 'Configurações',
          location: 'Menu lateral > Administração',
          behavior: 'Navega para /configuracoes.',
          conditions: 'Exige settings:read.',
        },
        {
          label: 'Auditoria',
          location: 'Menu lateral > Administração',
          behavior: 'Navega para /auditoria.',
          conditions: 'Exige audit:read.',
        },
      ],
      statuses: [
        {
          label: 'Item ativo',
          kind: 'Navegação',
          meaning:
            'O item da página atual recebe fundo escuro, texto branco e ponto âmbar; na sidebar recolhida o ícone fica âmbar.',
          tone: 'amber',
        },
        {
          label: 'Sem perfil',
          kind: 'Conta',
          meaning:
            'Exibido quando o usuário autenticado não possui perfis vinculados.',
          tone: 'zinc',
        },
        {
          label: 'Acesso não autorizado',
          kind: 'Bloqueio RBAC',
          meaning:
            'Tela exibida ao tentar abrir rota sem a permissão exigida: “Seu perfil não possui a permissão necessária para acessar esta área.” com botão “Voltar ao dashboard”.',
          tone: 'rose',
        },
      ],
      images: [
        {
          id: 'menu-dashboard',
          file: 'dashboard.png',
          alt: 'Dashboard do Portal ONE com menu lateral esquerdo, grupos Operação e Administração e rodapé Universidade ONE.',
          caption:
            'Dashboard com o menu lateral expandido: grupos Operação e Administração, item ativo destacado, barra superior com usuário e ações de conta e, no rodapé, o botão Universidade ONE.',
          viewport: 'desktop',
        },
      ],
      tips: [
        {
          title: 'Sidebar retrátil no Agenda e Logística',
          body:
            'Nessas duas telas a sidebar começa recolhida para liberar espaço. Passe o mouse ou foque pelo teclado para expandir em overlay sem empurrar o conteúdo.',
        },
        {
          title: 'Itens somem conforme o perfil',
          body:
            'Se um módulo não aparece no menu, o seu perfil não possui a permissão correspondente. Solicite ajuste ao administrador em Usuários > Perfis e permissões.',
        },
      ],
    },
    {
      id: 'perfis-e-permissoes',
      title: 'Perfis, permissões RBAC e records:delete',
      lead:
        'O acesso é negado por padrão. Cada perfil reúne permissões granulares e o servidor revalida sessão, usuário ativo e permissões efetivas em toda requisição privada.',
      paragraphs: [
        'A autorização é aplicada no backend por middleware (requirePermission / requireAnyPermission) e também refletida na interface (menus, botões e rotas protegidas). Uma rota sem permissão retorna 403; sem autenticação retorna 401.',
        'O perfil Administrador (admin) mantém todas as permissões do catálogo. Os perfis padrão do seed incluem Administrador, Operações, Adm/Financeiro, Comercial e Técnico, podendo receber novas permissões em atualizações sem sobrescrever dados de negócio.',
      ],
      bullets: [
        'Permissões de leitura/gestão por módulo: crm:*, events:*, logistics:*, equipment:*, coordinator:*, contracts:*, finance:*, people:*, venues:*, users:*, roles:*, settings:*, audit:*.',
        'A permissão especial records:delete controla exclusões permanentes em todo o sistema (eventos, leads, contratos, modelos, kits, pessoas, locais, usuários etc.). Não é herdada por ser admin: precisa estar atribuída ao perfil.',
        'O perfil admin sempre recebe todas as permissões do catálogo, inclusive records:delete quando presente no catálogo.',
        'Colaboradores de um lead (crm_lead_collaborators) recebem edição total do lead, tarefas, documentos e contratos vinculados, mesmo sem crm:manage.',
      ],
      commonErrors: [
        {
          question: 'Por que não vejo o botão Excluir?',
          answer:
            'As ações de exclusão exigem a permissão records:delete. Sem ela, o botão não é renderizado e a rota de exclusão retorna 403.',
        },
        {
          question: 'Meu perfil mudou, mas o menu não atualizou?',
          answer:
            'As permissões são revalidadas no servidor a cada requisição privada. Recarregue a página ou aguarde a próxima navegação para refazer a leitura da sessão.',
        },
      ],
    },
    {
      id: 'busca-codigo-seco',
      title: 'Busca por código seco (1 → E00001 / L00001 / 00001)',
      lead:
        'As buscas do Portal ONE reconhecem códigos numéricos "secos". Digitar apenas o número localiza o registro correspondente sem precisar do prefixo.',
      bullets: [
        'Evento: digitar 1 encontra E00001 (código gerado como E + número com no mínimo 5 dígitos).',
        'Lead: digitar 1 encontra L00001 (código gerado como L + número com no mínimo 5 dígitos).',
        'Armazém: digitar 1 encontra o código físico 00001 (cases, equipamentos, modelos e kits usam códigos numéricos com zeros à esquerda).',
        'A busca também aceita o código completo (E00001, L00001, 00001) e prioriza correspondências exatas de código.',
        'Em listas com múltiplos campos, a busca textual combina código, nome, cliente, local, produtor, coordenador e outros campos exibidos na tela.',
      ],
      fields: [
        {
          name: 'Campo de busca (varia por tela)',
          type: 'Texto com debounce ou filtro instantâneo',
          required: 'Não',
          rules:
            'Aceita código completo ou número seco, além de nome/cliente/local conforme a tela. Em Agenda, My Events, Logistics, CRM, Coordinator, Warehouse e Partner screens o comportamento é consistente. Limite típico de 120–200 caracteres.',
        },
      ],
      tips: [
        {
          title: 'Atalho prático',
          body:
            'Recebeu “E00042” por telefone? Basta digitar “42” na busca de eventos, Agenda ou Logística. O mesmo vale para leads (“L00042” → 42) e códigos do Armazém (“00042” → 42).',
        },
      ],
    },
    {
      id: 'tempo-real-sse',
      title: 'Atualização em tempo real (SSE sem recarregar)',
      lead:
        'O Portal ONE mantém uma conexão SSE autenticada por aba. Quando outro usuário (ou você em outra aba) altera dados relevantes, as telas abertas atualizam silenciosamente sem reload.',
      bullets: [
        'Domínios de eventos: events, logistics_events, logistics_team, equipment_lists, warehouse, warehouse_inventory, coordinator, contracts, crm, finance, my_events, settings.',
        'Mudanças de ciclo de vida e tags do evento são publicadas em lote nos canais events, logistics_events, logistics_team, coordinator, warehouse e crm.',
        'Listas de presença, checkpoints, contrato, retorno, estoque e filas de separação atualizam automaticamente as abas abertas.',
        'Ao reconectar após queda, o cliente solicita um resync e recarrega os dados da tela.',
        'Meus Eventos usa o domínio my_events com entrega direcionada apenas aos usuários afetados.',
      ],
      tips: [
        {
          title: 'Não é necessário F5',
          body:
            'Aguarde alguns instantes após uma ação em outra aba. Se precisar forçar, use o botão Atualizar existente na maioria das telas.',
        },
      ],
    },
    {
      id: 'mobile-desktop',
      title: 'Uso no celular vs. desktop',
      lead:
        'O Portal ONE é mobile-first: abaixo do breakpoint lg (1024px) o menu vira drawer, tabelas viram cards e formulários priorizam alvos de toque de 44px.',
      bullets: [
        'Desktop (1440x900, 1920x1080): sidebar fixa de 256px (ou 68px retrátil em Agenda/Logística), tabelas completas e múltiplas colunas.',
        'Tablet/desktop intermediário (1280x800): layout adapta colunas e mantém a barra superior compacta.',
        'Celular (390x844): drawer com botão Universidade ONE no rodapé, cards empilhados, filtros em grade e diálogos com corpo rolável e cabeçalho/rodapé fixos.',
        'Nenhuma tela deve apresentar rolagem horizontal; tabelas largas usam rolagem interna controlada (ex.: Agenda e Kanban) sem estourar a página.',
      ],
      actions: [
        {
          label: 'Abrir menu (mobile)',
          location: 'Barra superior mobile',
          behavior: 'Abre o drawer lateral com navegação, Universidade ONE e ações de conta.',
        },
      ],
    },
  ],
};
