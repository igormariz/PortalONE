import type { ManualModule } from './types';

export const modulePrimeirosPassos: ManualModule = {
  slug: 'primeiros-passos',
  order: 1,
  group: 'Fundamentos',
  title: 'Primeiros Passos e Conceitos Gerais',
  shortTitle: 'Primeiros Passos',
  description:
    'Aprenda a entrar no Portal ONE, trocar a senha, usar o menu lateral e o menu do celular, entender perfis e permissões, buscar pelo código do registro, acompanhar a atualização automática das telas e usar o sistema no celular e no computador.',
  icon: 'rocket',
  accent: 'amber',
  estimatedMinutes: 12,
  lastUpdated: '2026-12-29',
  whereToFind: [
    'Acesso pelo endereço do Portal ONE (tela de entrada)',
    'Menu lateral → qualquer item liberado para o seu perfil',
    'Rodapé do menu lateral → Universidade ONE',
  ],
  whoCanAccess: [
    'Qualquer pessoa com acesso ao Portal ONE',
    'A exclusão permanente de registros só aparece para quem recebeu essa permissão do administrador',
  ],
  audiences: ['Todos os usuários do Portal ONE', 'Novos colaboradores', 'Administradores'],
  overviewKeywords: [
    'entrar',
    'senha',
    'trocar senha',
    'sair',
    'menu lateral',
    'menu do celular',
    'permissões',
    'perfis',
    'excluir registros',
    'código do evento',
    'código do lead',
    'código do armazém',
    'atualização automática',
    'celular',
    'computador',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral do Portal ONE',
      lead:
        'O Portal ONE reúne em um único sistema a operação comercial, a logística, o armazém, a coordenação de campo, o financeiro e a administração, com a identidade visual Studio Glow.',
      paragraphs: [
        'Este manual foi escrito a partir das telas reais do sistema. Cada capítulo mostra os campos, botões, regras, status e passos práticos do módulo correspondente. Use a busca no topo para encontrar rapidamente um botão, campo, status ou assunto.',
        'No computador, a navegação principal fica no menu lateral esquerdo. No celular, esse menu abre em um painel lateral. A barra do topo mostra o nome da página atual e, à direita, os dados da sua conta.',
      ],
      bullets: [
        'O acesso é protegido por e-mail e senha. Ao fechar o navegador ou clicar em Sair, a sua sessão é encerrada com segurança.',
        'O menu lateral mostra apenas os módulos liberados para o seu perfil. As mesmas regras valem para os botões e telas do sistema.',
        'A área Universidade ONE está disponível para qualquer pessoa que consiga entrar no Portal ONE, sem precisar de permissão de administrador.',
        'Muitas telas se atualizam sozinhas quando outra pessoa altera um dado importante, sem precisar recarregar a página.',
      ],
      images: [
        {
          id: 'tela-entrada-computador',
          file: 'login.png',
          alt: 'Tela de entrada do Portal ONE com os campos E-mail e Senha e o botão Entrar.',
          caption:
            'Tela de entrada no computador: à esquerda aparecem os destaques do acesso controlado, da equipe organizada e da operação monitorada; à direita ficam os campos E-mail, Senha e o botão Entrar.',
          viewport: 'computador',
        },
      ],
      callout: {
        title: 'Nomes oficiais das áreas',
        body:
          'Ao longo de todo o Portal ONE e deste manual, use os nomes oficiais: Lista de equipamentos, Kits de equipamentos, Cases, Equipamentos e Unidades.',
        tone: 'amber',
      },
    },
    {
      id: 'entrar-e-sair',
      title: 'Entrar, continuar conectado e sair',
      lead:
        'A tela de entrada é aberta pelo endereço do Portal ONE. Quem já está conectado é levado direto para o Dashboard. Depois de entrar, você vai para a tela que tentou abrir ou para o Dashboard.',
      steps: [
        {
          title: 'Abra o Portal ONE',
          description:
            'Acesse o endereço do sistema. Se o sistema ainda não estiver configurado para conectar ao serviço, aparece um aviso âmbar e os campos e o botão ficam desativados.',
        },
        {
          title: 'Informe e-mail e senha',
          description:
            'Digite o seu e-mail no campo E-mail e a senha no campo Senha. Use o ícone de olho para mostrar ou esconder a senha.',
        },
        {
          title: 'Clique em Entrar',
          description:
            'O botão muda para “Entrando...” enquanto o sistema confere os dados. Se o e-mail ou a senha estiverem errados, aparece uma mensagem genérica, sem revelar se o e-mail existe no sistema.',
        },
        {
          title: 'Use o sistema',
          description:
            'O Portal ONE carrega o seu nome, os seus perfis e as suas permissões e abre a tela solicitada. Se a página for recarregada, o seu acesso é mantido enquanto a sessão estiver válida.',
        },
        {
          title: 'Sair',
          description:
            'Use o botão Sair no topo (no computador) ou no rodapé do menu lateral (no celular). O botão mostra “Saindo...” enquanto encerra o acesso e depois volta para a tela de entrada.',
        },
      ],
      fields: [
        {
          name: 'E-mail',
          type: 'Campo de texto com formato de e-mail',
          required: 'Sim',
          rules:
            'Preenchimento obrigatório. Precisa ser um e-mail válido e igual ao e-mail de acesso cadastrado para você. O texto de exemplo é “voce@empresa.com”.',
        },
        {
          name: 'Senha',
          type: 'Campo de senha (pode mostrar ou esconder)',
          required: 'Sim',
          rules:
            'Preenchimento obrigatório. O botão de olho alterna entre mostrar e esconder a senha. A leitura de tela anuncia “Mostrar senha” ou “Ocultar senha”.',
        },
      ],
      actions: [
        {
          label: 'Entrar',
          location: 'Formulário de entrada',
          behavior:
            'Confere os campos, valida o e-mail e a senha e, se estiverem corretos, abre a tela solicitada ou o Dashboard.',
          conditions:
            'Fica desativado enquanto o envio acontece ou quando o sistema ainda não está configurado para conectar. Durante o envio mostra “Entrando...”.',
        },
        {
          label: 'Mostrar senha / Ocultar senha',
          location: 'Ícone de olho dentro do campo Senha',
          behavior: 'Mostra ou esconde a senha digitada.',
        },
        {
          label: 'Trocar senha',
          location: 'Barra superior no computador',
          behavior: 'Abre a janela para alterar a sua senha.',
        },
        {
          label: 'Senha',
          location: 'Rodapé do menu lateral no celular',
          behavior: 'Abre a janela para alterar a sua senha no celular.',
        },
        {
          label: 'Sair',
          location: 'Barra superior no computador e rodapé do menu lateral no celular',
          behavior:
            'Encerra a sua sessão no sistema, limpa os dados de acesso e volta para a tela de entrada. Mostra “Saindo...” e fica desativado durante a saída.',
        },
      ],
      statuses: [
        {
          label: 'Entrando...',
          kind: 'Texto do botão',
          meaning: 'O sistema está conferindo o seu e-mail e a sua senha.',
          when: 'Enquanto a entrada não termina.',
          tone: 'amber',
        },
        {
          label: 'Saindo...',
          kind: 'Texto do botão',
          meaning: 'A saída da conta está em andamento.',
          when: 'Enquanto a sessão é encerrada.',
          tone: 'zinc',
        },
        {
          label: 'Aviso de configuração pendente',
          kind: 'Alerta âmbar',
          meaning:
            'O sistema não recebeu o endereço de conexão necessário. Por isso, a entrada fica indisponível até a configuração ser corrigida.',
          when: 'Aparece acima do formulário quando o sistema não está configurado corretamente.',
          tone: 'amber',
        },
      ],
      tips: [
        {
          title: 'Cuide da sua senha',
          body:
            'Não compartilhe a sua senha nem deixe a sua conta aberta em computadores de uso comum. Ao terminar, clique em Sair.',
        },
        {
          title: 'Quando a sessão expira',
          body:
            'Se o seu acesso vencer, o sistema tenta renovar automaticamente. Se não conseguir, leva você de volta para a tela de entrada e, depois de entrar de novo, abre a tela em que você estava.',
        },
      ],
      commonErrors: [
        {
          question: '“Muitas tentativas. Aguarde alguns minutos e tente novamente.”',
          answer:
            'O sistema limita a quantidade de tentativas de entrada para proteger a sua conta. Aguarde o tempo indicado ou peça ajuda ao administrador.',
        },
        {
          question: 'O botão Entrar está desativado',
          answer:
            'Verifique o aviso âmbar no topo do formulário. Normalmente ele indica que o sistema ainda não foi configurado para conectar; nesse caso, avise o administrador.',
        },
      ],
    },
    {
      id: 'trocar-senha',
      title: 'Trocar senha',
      lead:
        'A janela “Trocar senha” é aberta pelo botão Trocar senha no topo (no computador) ou pelo botão Senha no menu lateral do celular. Ao alterar a senha, as outras pessoas conectadas com a sua conta são desconectadas.',
      fields: [
        {
          name: 'Senha atual',
          type: 'Campo de senha',
          required: 'Sim',
          rules: 'Informe a senha que você usa hoje. O campo fica desabilitado durante o salvamento.',
        },
        {
          name: 'Nova senha',
          type: 'Campo de senha',
          required: 'Sim',
          rules: 'Precisa ter pelo menos 8 caracteres e ser diferente da senha atual.',
        },
        {
          name: 'Confirmar nova senha',
          type: 'Campo de senha',
          required: 'Sim',
          rules: 'Precisa ser igual à Nova senha. Se não for, aparece “A confirmação da nova senha não confere.”.',
        },
      ],
      actions: [
        {
          label: 'Alterar senha',
          location: 'Rodapé da janela Trocar senha',
          behavior:
            'Confere os campos, salva a nova senha e mostra “Senha alterada com sucesso. Sua sessão atual continua ativa.”. Durante o salvamento, o botão mostra “Salvando...” e depois fica desativado.',
          conditions: 'Precisa da senha atual correta, de uma nova senha com pelo menos 8 caracteres e da confirmação igual.',
        },
        {
          label: 'Cancelar / Fechar',
          location: 'Rodapé da janela',
          behavior: 'Fecha a janela. Depois de salvar com sucesso, o botão passa a se chamar “Fechar”.',
        },
      ],
      steps: [
        {
          title: 'Abra a janela',
          description: 'Clique em “Trocar senha” (no computador) ou em “Senha” (no celular).',
        },
        {
          title: 'Preencha os três campos',
          description: 'Informe a Senha atual, a Nova senha (mínimo de 8 caracteres) e a confirmação.',
        },
        {
          title: 'Confirme',
          description:
            'Clique em “Alterar senha”. Se der certo, feche a janela. As outras sessões abertas com a sua conta serão encerradas.',
        },
      ],
      commonErrors: [
        {
          question: '“A confirmação da nova senha não confere.”',
          answer:
            'A Nova senha e a Confirmar nova senha precisam ser exatamente iguais, incluindo letras maiúsculas, minúsculas e símbolos.',
        },
        {
          question: 'A senha atual foi rejeitada',
          answer: 'Confira se a senha digitada está correta e tente novamente.',
        },
      ],
    },
    {
      id: 'menu-e-navegacao',
      title: 'Menu lateral, menu recolhido, menu do celular e topo',
      lead:
        'O menu lateral esquerdo agrupa os módulos de Operação e Administração. Na Agenda de Eventos e na Logística, o menu começa recolhido: aparecem só os ícones e, ao passar o mouse ou usar o teclado, ele se abre por cima da tela.',
      bullets: [
        'Menu lateral aberto (tamanho normal): mostra o logo P1 / PortalONE, os grupos Operação e Administração, os itens liberados para você e, no rodapé, o botão Universidade ONE.',
        'Menu lateral recolhido: aparece na Agenda de Eventos e na Logística. Mostra apenas os ícones; ao passar o mouse ou focar pelo teclado, abre por cima do conteúdo sem empurrar a página.',
        'O item Eventos aparece no menu quando você tem acesso a Eventos e não tem acesso ao CRM. Quem tem CRM abre Eventos pelo próprio CRM / Pipeline.',
        'No celular, o menu abre pelos botões “Abrir menu” (ícone de três traços) ou pelo avatar “Abrir conta e navegação”. Ele fecha ao clicar em qualquer item, no X ou fora do painel.',
        'A barra do topo mostra o nome da página atual, “Painel administrativo”, o seu avatar, nome e perfis, além dos botões Trocar senha e Sair (no computador). No celular aparecem o botão de menu e o avatar.',
        'No rodapé do menu fica o botão Universidade ONE, com o ícone de formatura e o texto “Universidade ONE” e “Manual e treinamentos”. Ele aparece para qualquer pessoa conectada, inclusive perfis restritos. No menu recolhido, aparece só o ícone com a dica “Universidade ONE”.',
      ],
      actions: [
        {
          label: 'Universidade ONE',
          location: 'Rodapé do menu lateral esquerdo e do menu do celular',
          behavior:
            'Abre a tela inicial da Universidade ONE. No celular, fecha o menu ao abrir a Universidade ONE.',
          conditions: 'Disponível para qualquer pessoa conectada, sem precisar de permissão de administrador.',
        },
        {
          label: 'Abrir menu',
          location: 'Barra superior no celular (ícone de três traços)',
          behavior: 'Abre o menu lateral com a navegação, a Universidade ONE e as ações da conta.',
          conditions: 'Aparece apenas em telas de celular e tablets menores.',
        },
        {
          label: 'Abrir conta e navegação',
          location: 'Avatar circular na barra superior no celular',
          behavior: 'Abre o mesmo menu lateral com navegação e ações da conta.',
          conditions: 'Aparece apenas em telas de celular e tablets menores.',
        },
        {
          label: 'Fechar menu',
          location: 'Canto superior direito do menu do celular (ícone X)',
          behavior: 'Fecha o menu sem abrir outra tela.',
        },
        {
          label: 'Dashboard',
          location: 'Menu lateral → Operação',
          behavior: 'Abre o Dashboard.',
        },
        {
          label: 'Meus Eventos',
          location: 'Menu lateral → Operação',
          behavior: 'Abre a sua agenda de eventos.',
        },
        {
          label: 'CRM / Pipeline',
          location: 'Menu lateral → Operação',
          behavior: 'Abre o funil de vendas.',
          conditions: 'Aparece para quem tem acesso ao CRM / Pipeline.',
        },
        {
          label: 'Agenda de Eventos',
          location: 'Menu lateral → Operação',
          behavior: 'Abre a Agenda de Eventos.',
          conditions: 'Aparece para quem tem acesso à Agenda de Eventos ou ao CRM, ou para administradores.',
        },
        {
          label: 'Eventos',
          location: 'Menu lateral → Operação',
          behavior: 'Abre a lista de Eventos.',
          conditions: 'Aparece para quem tem acesso a Eventos e não tem acesso ao CRM.',
        },
        {
          label: 'Armazém',
          location: 'Menu lateral → Operação',
          behavior: 'Abre o Armazém e Expedição.',
          conditions: 'Aparece para quem tem acesso ao Armazém.',
        },
        {
          label: 'Logística',
          location: 'Menu lateral → Operação',
          behavior: 'Abre Logística e Reservas.',
          conditions: 'Aparece para quem tem acesso à Logística.',
        },
        {
          label: 'Coordenador',
          location: 'Menu lateral → Operação',
          behavior: 'Abre o Painel do Coordenador.',
          conditions: 'Aparece para quem tem acesso ao Coordenador.',
        },
        {
          label: 'Adm/Financeiro',
          location: 'Menu lateral → Operação',
          behavior: 'Abre o Adm/Financeiro.',
          conditions: 'Aparece para quem tem acesso a Contratos ou ao Financeiro.',
        },
        {
          label: 'Pessoas',
          location: 'Menu lateral → Operação',
          behavior: 'Abre o cadastro de Pessoas.',
          conditions: 'Aparece para quem tem acesso a Pessoas.',
        },
        {
          label: 'Locais',
          location: 'Menu lateral → Operação',
          behavior: 'Abre o cadastro de Locais de eventos.',
          conditions: 'Aparece para quem tem acesso a Locais.',
        },
        {
          label: 'Usuários',
          location: 'Menu lateral → Administração',
          behavior: 'Abre a tela de Usuários e Perfis e permissões.',
          conditions: 'Aparece para quem tem acesso a Usuários ou a Perfis e permissões.',
        },
        {
          label: 'Configurações',
          location: 'Menu lateral → Administração',
          behavior: 'Abre as Configurações do sistema.',
          conditions: 'Aparece para quem tem acesso às Configurações.',
        },
        {
          label: 'Auditoria',
          location: 'Menu lateral → Administração',
          behavior: 'Abre a Auditoria.',
          conditions: 'Aparece para quem tem acesso à Auditoria.',
        },
      ],
      statuses: [
        {
          label: 'Item ativo',
          kind: 'Navegação',
          meaning:
            'O item da página atual fica com fundo escuro, texto branco e um ponto âmbar. No menu recolhido, o ícone fica âmbar.',
          tone: 'amber',
        },
        {
          label: 'Sem perfil',
          kind: 'Conta',
          meaning: 'Aparece quando a pessoa conectada não tem nenhum perfil vinculado.',
          tone: 'zinc',
        },
        {
          label: 'Acesso não autorizado',
          kind: 'Bloqueio de acesso',
          meaning:
            'Tela mostrada ao tentar abrir uma área sem permissão: “Seu perfil não possui a permissão necessária para acessar esta área.”, com o botão “Voltar ao dashboard”.',
          tone: 'rose',
        },
      ],
      images: [
        {
          id: 'menu-dashboard',
          file: 'dashboard.png',
          alt: 'Dashboard do Portal ONE com o menu lateral esquerdo, os grupos Operação e Administração e o rodapé Universidade ONE.',
          caption:
            'Dashboard com o menu lateral aberto: grupos Operação e Administração, item ativo destacado, barra superior com usuário e ações da conta e, no rodapé, o botão Universidade ONE.',
          viewport: 'computador',
        },
      ],
      tips: [
        {
          title: 'Menu recolhido na Agenda e na Logística',
          body:
            'Nessas duas telas, o menu começa recolhido para dar mais espaço ao conteúdo. Passe o mouse ou use o teclado para abrir o menu por cima da página.',
        },
        {
          title: 'Itens somem conforme o perfil',
          body:
            'Se um módulo não aparece no menu, o seu perfil não tem permissão para ele. Peça o ajuste ao administrador em Usuários → Perfis e permissões.',
        },
      ],
    },
    {
      id: 'perfis-e-permissoes',
      title: 'Perfis, permissões e exclusão de registros',
      lead:
        'O acesso é negado por padrão: você só vê e faz aquilo que o seu perfil permitir. Cada perfil reúne um conjunto de permissões, e o sistema confere essas permissões sempre que você abre uma tela ou clica em uma ação.',
      paragraphs: [
        'As mesmas regras valem para o menu, os botões e as telas. Se você tentar abrir uma área sem permissão, aparece “Seu perfil não possui a permissão necessária para acessar esta área.” Se a sua sessão tiver expirado, o sistema pede para entrar novamente.',
        'O perfil Administrador tem todas as permissões. Os perfis padrão que já vêm no sistema são Administrador, Operações, Adm/Financeiro, Comercial e Técnico. Novas permissões podem ser incluídas em atualizações futuras sem apagar os dados do sistema.',
      ],
      bullets: [
        'Cada módulo tem permissões de leitura e de gerenciamento. A leitura permite consultar; o gerenciamento permite criar, editar e executar ações.',
        'A permissão de exclusão permanente controla quem pode apagar registros de vez no sistema (eventos, leads, contratos, modelos, Kits de equipamentos, pessoas, locais, usuários e outros). Ela precisa ser dada ao perfil pelo administrador e não é liberada automaticamente só por ser administrador.',
        'O perfil Administrador sempre recebe as permissões do catálogo, inclusive a permissão de exclusão permanente quando ela está disponível.',
        'Quem foi incluído como colaborador de um lead pode editar aquele lead, as tarefas, os documentos e o contrato vinculado, mesmo sem permissão geral de gerenciamento do CRM.',
      ],
      commonErrors: [
        {
          question: 'Por que não vejo o botão Excluir?',
          answer:
            'As ações de exclusão permanente só aparecem para quem recebeu essa permissão do administrador. Sem ela, o botão não aparece e a exclusão não é permitida.',
        },
        {
          question: 'Meu perfil mudou, mas o menu não atualizou?',
          answer:
            'As permissões são conferidas a cada tela aberta. Recarregue a página ou navegue para outra tela para ver o menu atualizado.',
        },
      ],
    },
    {
      id: 'busca-codigo-seco',
      title: 'Busca pelo número do código (ex.: 1 → E00001, L00001 ou 00001)',
      lead:
        'As buscas do Portal ONE aceitam apenas o número do código. Você não precisa digitar o prefixo: basta digitar o número para encontrar o registro correspondente.',
      bullets: [
        'Evento: digitar 1 encontra E00001. O código do evento é formado pela letra E seguida do número com pelo menos 5 dígitos.',
        'Lead: digitar 1 encontra L00001. O código do lead é formado pela letra L seguida do número com pelo menos 5 dígitos.',
        'Armazém: digitar 1 encontra o código físico 00001. Cases, Equipamentos, modelos e Kits de equipamentos usam códigos numéricos com zeros à esquerda.',
        'A busca também aceita o código completo (E00001, L00001 ou 00001) e dá prioridade para o código exato.',
        'Nas listas com vários campos, a busca procura pelo código, nome, cliente, local, produtor, coordenador e outros dados que aparecem na tela.',
      ],
      fields: [
        {
          name: 'Campo de busca (varia conforme a tela)',
          type: 'Texto com filtro automático ou filtro instantâneo',
          required: 'Não',
          rules:
            'Aceita o código completo, apenas o número do código, o nome do evento, o cliente ou o local, conforme a tela. Funciona da mesma forma na Agenda de Eventos, em Meus Eventos, na Logística, no CRM / Pipeline, no Coordenador, no Armazém e nas demais listas. Normalmente aceita até 120 a 200 caracteres.',
        },
      ],
      tips: [
        {
          title: 'Atalho prático',
          body:
            'Recebeu “E00042” por telefone? Digite apenas “42” na busca de Eventos, da Agenda ou da Logística. O mesmo vale para leads (“L00042” → 42) e para códigos do Armazém (“00042” → 42).',
        },
      ],
    },
    {
      id: 'tempo-real',
      title: 'Atualização automática das telas',
      lead:
        'Quando outra pessoa — ou você em outra aba — altera um dado importante, as telas abertas são atualizadas automaticamente, sem precisar recarregar a página.',
      bullets: [
        'A Agenda de Eventos, o CRM / Pipeline, o Detalhe do Evento, o Armazém, a Logística, o Coordenador, os Contratos, o Financeiro e Meus Eventos recebem as mudanças sozinhos.',
        'Quando o status do evento ou os avisos paralelos mudam, a atualização aparece em todas as telas abertas que mostram aquele evento.',
        'Listas de presença, registros de início e fim de etapa, contrato, retorno de equipamentos, estoque e fila de separação também aparecem atualizados sem recarregar.',
        'Se a conexão cair e voltar, o sistema busca novamente os dados da tela para garantir que você veja a informação mais recente.',
        'Em Meus Eventos, a atualização é enviada apenas para as pessoas envolvidas no evento.',
      ],
      tips: [
        {
          title: 'Não precisa recarregar a página',
          body:
            'Depois de uma ação feita em outra aba, aguarde alguns instantes. Se precisar forçar a atualização, use o botão Atualizar que aparece na maioria das telas.',
        },
      ],
    },
    {
      id: 'celular-e-computador',
      title: 'Uso no celular e no computador',
      lead:
        'O Portal ONE funciona bem no celular e no computador. Em telas menores, o menu lateral vira um painel que abre na hora em que você toca no botão de menu, as tabelas viram cartões e os botões ficam maiores para facilitar o toque.',
      bullets: [
        'No computador: o menu lateral fica fixo na esquerda (ou recolhido na Agenda de Eventos e na Logística), as tabelas mostram todas as colunas e os formulários aparecem lado a lado quando há espaço.',
        'Em telas médias, como notebooks e tablets: as colunas se ajustam à largura da tela e a barra superior continua compacta.',
        'No celular: o botão Universidade ONE fica no rodapé do menu lateral; os cartões ficam empilhados; os filtros se organizam em uma ou duas colunas; as janelas têm cabeçalho e rodapé fixos e o conteúdo rola por dentro.',
        'Nenhuma tela deve ter rolagem para os lados. Tabelas muito largas, como a Agenda de Eventos e o Kanban do CRM, têm uma rolagem própria dentro da área da tabela, sem alargar a página.',
      ],
      actions: [
        {
          label: 'Abrir menu (no celular)',
          location: 'Barra superior no celular',
          behavior: 'Abre o menu lateral com a navegação, a Universidade ONE e as ações da conta.',
        },
      ],
    },
  ],
};
