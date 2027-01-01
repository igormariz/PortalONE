import type { ManualModule } from './types';

export const moduleCadastrosAdministracao: ManualModule = {
  slug: 'cadastros-administracao',
  order: 13,
  group: 'Gestão e Administração',
  title: 'Cadastros & Administração',
  shortTitle: 'Cadastros & Administração',
  description:
    'Pessoas (pessoa física, pessoa jurídica ou as duas coisas), Locais de eventos, Usuários vinculados a Pessoas com permissões por unidade, Perfis e permissões, Configurações do sistema (Geral, Pessoas, Usuários, Locais, Unidades, Matriz e Filiais, CRM / Kanban, Logística e Import/Export) e Auditoria com a Verificação de saúde.',
  icon: 'settings',
  accent: 'zinc',
  estimatedMinutes: 24,
  lastUpdated: '2027-01-01',
  whereToFind: [
    'Menu lateral → Administração → Pessoas',
    'Menu lateral → Administração → Locais',
    'Menu lateral → Administração → Usuários',
    'Menu lateral → Administração → Usuários → aba Perfis e permissões',
    'Menu lateral → Administração → Configurações → aba Unidades, Matriz e Filiais',
    'Menu lateral → Administração → Configurações',
    'Menu lateral → Administração → Auditoria',
  ],
  whoCanAccess: [
    'Administradores, gestores, operações e Adm/Financeiro com acesso aos cadastros conforme o seu perfil',
    'Cada tela e cada aba aparece conforme as permissões do seu perfil: Pessoas, Locais, Usuários, Perfis e permissões, Configurações e Auditoria',
    'As permissões por unidade (acessar ou gerenciar o Armazém) podem ser ajustadas em Configurações → Unidades, Matriz e Filiais → Usuários e permissões ou no formulário de cada usuário',
    'A exclusão permanente de pessoas, locais, usuários, perfis, itens de configuração e registros só aparece para quem recebeu essa permissão do administrador',
  ],
  audiences: ['Administradores', 'Gestores', 'Operações', 'Adm/Financeiro'],
  overviewKeywords: [
    'pessoas',
    'pf',
    'pj',
    'cpf',
    'cnpj',
    'representante legal',
    'locais',
    'usuários',
    'perfis',
    'permissões',
    'configurações',
    'classificações',
    'cargos',
    'funções',
    'unidades',
    'matriz',
    'filiais',
    'unidade ativa',
    'opera como armazém',
    'central de custos',
    'crm kanban',
    'equipe sugerida',
    'import export',
    'auditoria',
    'exclusão permanente',
  ],
  sections: [
    {
      id: 'pessoas',
      title: 'Pessoas',
      lead:
        'A tela Pessoas tem o aviso de topo DIRETÓRIO DE CADASTROS, o título “Pessoas” e a descrição “Cadastro unificado de clientes, assessorias, fornecedores e MEIs - PF, PJ ou ambos.”. Uma pessoa pode ser Pessoa Física (PF), Pessoa Jurídica (PJ) ou as duas coisas no mesmo registro.',
      paragraphs: [
        'A listagem tem busca por nome, documento ou e-mail, filtros por tipo (Todos, Pessoa física e Pessoa jurídica), classificação e status (Ativos e Inativos), contador de pessoas e paginação de 20 por página. No computador é uma tabela com Pessoa, Perfil, Classificações, Contato, Cidade, Status e Ações; no celular vira cartões.',
        'Cada pessoa mostra etiquetas independentes PF e PJ, o nome de exibição calculado pelo sistema (para PF e PJ juntas, “organização · pessoa”), o documento mascarado, as classificações, o contato, a cidade e o estado e um botão de ligar/desligar o status. O botão WhatsApp abre uma conversa com o primeiro telefone válido.',
        'Toda conta de usuário é vinculada a uma única pessoa. Pessoas que já possuem conta aparecem com a etiqueta “Usuário” e não podem ser excluídas; a exclusão também é bloqueada quando há eventos vinculados. As exclusões exigem a permissão de exclusão permanente e passam por confirmação, com uma cópia do registro excluído na Auditoria.',
      ],
      images: [
        {
          id: 'pessoas-lista',
          file: 'pessoas.png',
          alt: 'Tela Pessoas com filtros, tabela de pessoas, etiquetas PF e PJ e ações.',
          caption:
            'Pessoas: cabeçalho DIRETÓRIO DE CADASTROS com o botão Nova pessoa (para quem pode gerenciar Pessoas), filtros de busca, tipo, classificação e status e tabela com Pessoa, Perfil (PF, PJ e Usuário), Classificações, Contato, Cidade, Status e Ações (WhatsApp, Editar e Excluir).',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Buscar pessoas',
          type: 'Campo de texto (a busca acontece alguns instantes depois que você para de digitar)',
          required: 'Não',
          rules: 'O texto de exemplo é “Buscar por nome, documento, e-mail...”.',
        },
        {
          name: 'Filtrar por tipo',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções Todos os tipos, Pessoa física e Pessoa jurídica.',
        },
        {
          name: 'Filtrar por classificação',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções Todas as classificações e as classificações ativas de Configurações → Pessoas → Classificações.',
        },
        {
          name: 'Filtrar por status',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções Todos os status, Ativos e Inativos.',
        },
      ],
      actions: [
        {
          label: 'Nova pessoa',
          location: 'Cabeçalho da página (para quem pode gerenciar Pessoas)',
          behavior: 'Abre o formulário para criar uma pessoa.',
          conditions: 'Exige permissão de gerenciamento de Pessoas.',
        },
        {
          label: 'Editar pessoa',
          location: 'Coluna Ações ou cartão no celular',
          behavior: 'Carrega o cadastro completo e abre o formulário em modo de edição.',
          conditions: 'Exige permissão de gerenciamento de Pessoas.',
        },
        {
          label: 'Excluir pessoa',
          location: 'Coluna Ações (ícone de lixeira)',
          behavior:
            'Abre a confirmação “Excluir pessoa” com nome e documento. A exclusão guarda uma cópia do registro na Auditoria. É bloqueada se houver usuário vinculado ou eventos.',
          conditions: 'Exige permissão de exclusão permanente.',
        },
        {
          label: 'Abrir WhatsApp',
          location: 'Ícone de mensagem na linha ou cartão (quando há telefone)',
          behavior: 'Abre uma nova aba do WhatsApp com o número da pessoa.',
        },
        {
          label: 'Alternar status da pessoa',
          location: 'Botão de ligar/desligar na coluna Status',
          behavior:
            'Ativa ou desativa a pessoa. Mostra avisos de pessoa ativada ou desativada. Fica desabilitado sem permissão de gerenciamento de Pessoas.',
        },
      ],
      statuses: [
        {
          label: 'PF / PJ',
          kind: 'Perfil da pessoa',
          meaning:
            'Etiquetas independentes. PF exige Nome completo; PJ exige Nome fantasia ou Razão social. Uma pessoa pode ter as duas ativas.',
          tone: 'sky',
        },
        {
          label: 'Usuário',
          kind: 'Vínculo com conta',
          meaning:
            'A pessoa já possui um usuário vinculado. No seletor de usuários, use o filtro de pessoas sem conta para ver apenas pessoas sem usuário.',
          tone: 'violet',
        },
        {
          label: 'Ativo / Inativo',
          kind: 'Status do cadastro',
          meaning:
            'Os inativos permanecem visíveis, mas não entram em novos fluxos. O status é alterado pelo botão de ligar/desligar da lista ou pelo formulário.',
          tone: 'emerald',
        },
      ],
    },
    {
      id: 'pessoa-form',
      title: 'Formulário de Pessoa (PF, PJ e ambas)',
      lead:
        'O formulário de pessoa é usado em Pessoas, Usuários, CRM, Locais e Agenda. Ele abre com o título “Nova pessoa” ou “Editar pessoa” e a descrição “Cadastro unificado de pessoa física e/ou jurídica.”.',
      paragraphs: [
        'O perfil do cadastro permite combinar PF e PJ: os dois cartões funcionam como botões de seleção e não é possível desmarcar o último (aviso “Mantenha pelo menos Pessoa Física ou Pessoa Jurídica selecionada.”). Ao ativar PJ, a seção Dados de Pessoa Jurídica aparece, e o botão “Usar dados da PF” copia nome, CPF, e-mail e primeiro telefone da PF para o representante legal quando o cadastro é PF e PJ ao mesmo tempo.',
        'CPF e CNPJ são validados pelos dígitos verificadores e mascarados. Ao sair do campo, o sistema consulta se já existe outro cadastro com o mesmo documento e, se encontrar, mostra um aviso âmbar com os dados resumidos do cadastro existente e os botões “Sim, usar este cliente neste lead” (quando o formulário foi aberto pelo CRM), “Abrir cadastro existente” e “Corrigir documento”. O sistema também bloqueia o cadastro duplicado no momento de salvar.',
        'O endereço usa estados e municípios da base oficial brasileira: o CEP pode ser buscado pelo botão Buscar, que preenche estado e cidade da base local; sem CEP, selecione Estado * e Cidade * manualmente. Cidade e estado vêm sempre dos cadastros oficiais, nunca digitados como texto livre.',
      ],
      fields: [
        {
          name: 'Pessoa Física / Pessoa Jurídica',
          type: 'Cartões-botão de seleção',
          required: 'Ao menos um',
          rules:
            'PF exige Nome completo; PJ exige Nome fantasia ou Razão social. Se ambos estiverem ativos, os dois blocos de dados coexistem e a tela mostra as duas etiquetas.',
        },
        {
          name: 'Cadastro ativo',
          type: 'Botão de ligar/desligar',
          required: 'Não (padrão ativo)',
          rules: 'Inativos permanecem visíveis, mas não entram em novos fluxos.',
        },
        {
          name: 'Classificações',
          type: 'Caixas de seleção em etiquetas',
          required: 'Não',
          rules:
            'Lista as classificações ativas (por exemplo, Cliente, Assessoria e Colaborador). Sem cadastros: “Nenhuma classificação cadastrada.”.',
        },
        {
          name: 'Nome completo *',
          type: 'Texto (PF)',
          required: 'Sim quando PF',
          rules: 'Máximo de 200 caracteres. Erro “Informe o nome completo.” quando vazio.',
        },
        {
          name: 'CPF',
          type: 'Texto com máscara 000.000.000-00',
          required: 'Não',
          rules:
            'Validado pelos dígitos verificadores (“CPF inválido. Confira os números digitados.”) e único entre pessoas. Consulta duplicidade ao sair do campo.',
        },
        {
          name: 'Data de nascimento',
          type: 'Calendário de seleção de data',
          required: 'Não',
          rules: 'O texto de exemplo é “Selecione a data”.',
        },
        {
          name: 'Profissão / cargo',
          type: 'Texto (PF)',
          required: 'Não',
          rules: 'Até 120 caracteres.',
        },
        {
          name: 'Nome fantasia',
          type: 'Texto (PJ)',
          required: 'Nome fantasia ou Razão social',
          rules: 'Até 200 caracteres. Usado como organização no nome de exibição quando presente.',
        },
        {
          name: 'Razão social',
          type: 'Texto (PJ)',
          required: 'Nome fantasia ou Razão social',
          rules: 'Até 200 caracteres. Alternativa ao Nome fantasia.',
        },
        {
          name: 'CNPJ',
          type: 'Texto com máscara 00.000.000/0000-00',
          required: 'Não',
          rules:
            'Validado pelos dígitos verificadores (“CNPJ inválido...”) e único entre pessoas. Consulta duplicidade ao sair do campo.',
        },
        {
          name: 'Simples Nacional',
          type: 'Campo de escolha (Não informado, Sim ou Não)',
          required: 'Não',
          rules: 'Pode ficar em branco.',
        },
        {
          name: 'Inscrição estadual / Inscrição municipal / Ramo de atividade',
          type: 'Textos (PJ)',
          required: 'Não',
          rules: 'Inscrições até 60 caracteres; ramo de atividade até 200.',
        },
        {
          name: 'Representante legal da PJ: Nome, CPF, E-mail, Telefone, Vínculo',
          type: 'Campos de texto e máscara no bloco Representante legal da PJ',
          required: 'Não (obrigatório na lista de conferência do contrato PJ)',
          rules:
            'CPF do representante validado; e-mail e telefone validados. O campo Vínculo tem o texto de exemplo “Ex.: Titular / MEI, Sócio, Diretor”. O botão “Usar dados da PF” aparece quando PF e PJ estão ativos juntos.',
        },
        {
          name: 'E-mail',
          type: 'Campo de e-mail',
          required: 'Não',
          rules: 'Validado; até 320 caracteres.',
        },
        {
          name: 'Site / rede social',
          type: 'Texto',
          required: 'Não',
          rules: 'Até quinhentos caracteres.',
        },
        {
          name: 'Telefones',
          type: 'Lista dinâmica (telefone e rótulo)',
          required: 'Não',
          rules:
            'Máximo de 20 telefones. O texto de exemplo é “(00) 00000-0000”. Tem o botão Adicionar telefone e a remoção por linha.',
        },
        {
          name: 'Chaves PIX',
          type: 'Lista dinâmica (Tipo, Chave PIX e Rótulo)',
          required: 'Não',
          rules:
            'Máximo de 20 chaves. Tipos: CPF, CNPJ, E-mail, Telefone e Aleatória. Botão Adicionar PIX. Quando vazio: “Nenhuma chave PIX informada.”.',
        },
        {
          name: 'Endereço da pessoa: CEP, Estado *, Cidade *, Rua *, Número, Bairro *, Complemento',
          type: 'Campos de endereço',
          required: 'Estado, Cidade, Rua e Bairro quando o endereço é preenchido',
          rules:
            'CEP com 8 dígitos (máscara 00000-000) e botão Buscar. Estado e Cidade vêm da base oficial de estados e municípios, e o sistema confere se a cidade pertence ao estado escolhido. Erros: “Selecione o estado do endereço.”, “Selecione a cidade do endereço.” e “Selecione estado e cidade para completar o endereço.”.',
        },
        {
          name: 'Contatos adicionais',
          type: 'Lista de cartões (Nome, Vínculo, E-mail e Telefones)',
          required: 'Não',
          rules: 'Máximo de 50 contatos; cada contato pode ter vários telefones. Botão Adicionar contato.',
        },
        {
          name: 'Observações',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres. O texto de exemplo é “Observações internas...”.',
        },
      ],
      actions: [
        {
          label: 'Cadastrar pessoa / Salvar alterações',
          location: 'Rodapé do formulário',
          behavior:
            'Confere os campos, o CPF ou CNPJ, o endereço e os contatos e grava. Mostra “Salvando...” durante o envio e os avisos “Pessoa cadastrada com sucesso.” ou “Pessoa atualizada com sucesso.”.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé do formulário',
          behavior: 'Fecha a janela sem gravar.',
        },
        {
          label: 'Usar dados da PF',
          location: 'Bloco Representante legal da PJ (quando PF e PJ estão ativas)',
          behavior:
            'Copia nome, CPF, e-mail e primeiro telefone da PF para o representante legal e sugere o vínculo Titular / MEI.',
        },
        {
          label: 'Adicionar telefone / Adicionar PIX / Adicionar contato',
          location: 'Seções de contato do formulário',
          behavior: 'Inclui uma nova linha na lista correspondente.',
        },
        {
          label: 'Buscar (CEP)',
          location: 'Campo CEP',
          behavior:
            'Busca o endereço pelo CEP e preenche rua, bairro, estado e cidade da base oficial. Erros possíveis: “CEP não encontrado.”, “Estado do CEP não encontrado na base local.” e “Não foi possível buscar o CEP. Selecione o endereço manualmente.”.',
        },
        {
          label: 'Sim, usar este cliente neste lead / Abrir cadastro existente / Corrigir documento',
          location: 'Aviso de duplicidade de CPF ou CNPJ',
          behavior:
            'Permite usar o cadastro existente no lead atual, abrir o cadastro existente ou fechar o aviso para corrigir o documento digitado.',
        },
      ],
      statuses: [
        {
          label: 'Já existe um cadastro com este CPF / CNPJ',
          kind: 'Aviso de duplicidade',
          meaning:
            'O documento já pertence a outra pessoa. O aviso mostra o nome de exibição, o documento, o telefone, o e-mail e a cidade e o estado do cadastro encontrado.',
          tone: 'amber',
        },
        {
          label: 'Pessoa física / Pessoa jurídica',
          kind: 'Classificação de perfil',
          meaning:
            'Pessoa Física (PF) e Pessoa Jurídica (PJ) são independentes e podem estar ativas juntas no mesmo registro.',
          tone: 'sky',
        },
      ],
      commonErrors: [
        {
          question: '“Selecione ao menos PF ou PJ.”',
          answer: 'Mantenha pelo menos um dos cartões Pessoa Física ou Pessoa Jurídica ativo.',
        },
        {
          question: '“Informe o nome fantasia ou a razão social.”',
          answer: 'Para PJ é obrigatório preencher Nome fantasia ou Razão social.',
        },
        {
          question: '“CPF inválido. Confira os números digitados.” / “CNPJ inválido...”',
          answer: 'Confira os dígitos e o dígito verificador. O sistema valida CPF e CNPJ pelo cálculo oficial.',
        },
        {
          question: 'O sistema informa que o documento já está cadastrado',
          answer:
            'O cadastro já existe. Use o aviso para abrir o cadastro existente ou reutilizá-lo no lead. O CPF e o CNPJ são guardados apenas com os dígitos e não podem se repetir entre pessoas.',
        },
        {
          question: '“Selecione cidade e estado para completar o endereço.”',
          answer:
            'Ao preencher rua e bairro, escolha Estado e Cidade na base oficial. A cidade precisa pertencer ao estado informado.',
        },
      ],
      tips: [
        {
          title: 'Nome de exibição',
          body:
            'O nome de exibição é calculado pelo sistema e nunca fica gravado: PF mostra o nome; PJ mostra a organização; PF e PJ juntas mostram “organização · pessoa”, usando o nome fantasia antes da razão social.',
        },
      ],
    },
    {
      id: 'locais',
      title: 'Locais de eventos',
      lead:
        'A tela Locais tem o aviso de topo DIRETÓRIO DE ESPAÇOS, o título “Locais de eventos” e a descrição “Hotéis, centros de convenção, buffets e outros espaços usados nos eventos.”. O cadastro usa tipos de local configurados em Configurações → Locais, endereço da base oficial e link opcional do Google Maps.',
      paragraphs: [
        'A lista tem busca por nome ou endereço, filtros por tipo, estado e status, contador e paginação de 20. A tabela no computador e os cartões no celular mostram o nome (com a etiqueta Viagem quando o local é marcado como viagem), o tipo, o endereço, a cidade e o estado, o status e as ações: Google Maps (quando existe um endereço válido), Editar e Excluir (para quem tem permissão de exclusão permanente).',
        'O formulário de local tem Dados do local (nome, tipo, Local ativo e Local de viagem), Endereço obrigatório e link do Google Maps. Um local marcado como Local de viagem faz os eventos criados naquele local já começarem marcados como viagem.',
        'Excluir um local vinculado a eventos é bloqueado. A exclusão permanente exige a permissão de exclusão permanente e guarda uma cópia do registro na Auditoria.',
      ],
      fields: [
        {
          name: 'Nome do local *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Mínimo de 2 e máximo de 200 caracteres. O texto de exemplo é “Hotel Copacabana Palace”.',
        },
        {
          name: 'Tipo *',
          type: 'Campo de escolha',
          required: 'Sim',
          rules:
            'Tipos ativos cadastrados em Configurações → Locais → Tipos de locais. Tipos inativos aparecem com o texto “(inativo)” quando já estão selecionados.',
        },
        {
          name: 'Local ativo',
          type: 'Botão de ligar/desligar',
          required: 'Não (padrão ativo)',
          rules: 'Locais inativos não entram em novos eventos.',
        },
        {
          name: 'Local de viagem',
          type: 'Botão de ligar/desligar',
          required: 'Não',
          rules: 'Quando ligado, os eventos neste local já começam marcados como viagem.',
        },
        {
          name: 'Endereço do local: CEP, Estado *, Cidade *, Rua *, Número, Bairro *, Complemento',
          type: 'Campos de endereço obrigatórios',
          required: 'Estado, Cidade, Rua e Bairro',
          rules:
            'CEP validado com 8 dígitos. Estado e Cidade vêm da base oficial de estados e municípios. A cidade precisa pertencer ao estado escolhido.',
        },
        {
          name: 'Link do Google Maps',
          type: 'Texto (endereço do Google Maps)',
          required: 'Não',
          rules:
            'Deve ser um endereço completo do Google Maps, copiado do navegador. O botão Abrir fica disponível quando o endereço é válido.',
        },
      ],
      actions: [
        {
          label: 'Novo local / Editar local',
          location: 'Cabeçalho e coluna Ações',
          behavior: 'Abre o formulário de local com o título “Novo local” ou “Editar local”.',
          conditions: 'Exige permissão de gerenciamento de Locais.',
        },
        {
          label: 'Abrir no Google Maps',
          location: 'Ações da linha ou cartão',
          behavior: 'Abre o endereço do Google Maps em uma nova aba quando o link é válido.',
        },
        {
          label: 'Excluir local',
          location: 'Ações da linha ou cartão',
          behavior:
            'Abre a confirmação “Excluir local” com a cidade e o estado. É bloqueado se houver eventos vinculados. Exige permissão de exclusão permanente.',
        },
        {
          label: 'Alternar status do local',
          location: 'Botão de ligar/desligar na coluna Status',
          behavior: 'Ativa ou desativa o local com avisos de confirmação.',
        },
        {
          label: 'Cadastrar local / Salvar alterações',
          location: 'Rodapé do formulário de local',
          behavior:
            'Confere os campos e grava o local. Avisos “Local cadastrado com sucesso.” ou “Local atualizado com sucesso.”.',
        },
      ],
      commonErrors: [
        {
          question: '“Selecione o estado do local.” / “Selecione a cidade do local.”',
          answer: 'Escolha Estado e Cidade na base oficial no endereço; a cidade é liberada depois do estado.',
        },
        {
          question: '“Informe um link válido do Google Maps.”',
          answer: 'Cole o endereço completo do Google Maps copiado do navegador.',
        },
        {
          question: 'Não é possível excluir o local',
          answer:
            'O local possui eventos vinculados. Desligue o Locais ativo em vez de excluir, preservando o histórico.',
        },
      ],
    },
    {
      id: 'usuarios',
      title: 'Usuários',
      lead:
        'A tela Usuários fica no menu Administração e tem duas abas conforme a permissão: Usuários e Perfis e permissões. A aba Usuários gerencia quem acessa o Portal ONE, o status da conta, as funções e os perfis atribuídos.',
      paragraphs: [
        'Cada usuário é vinculado a uma única pessoa. Ao criar um usuário, selecione uma pessoa existente que ainda não tenha conta pelo seletor de pessoas ou cadastre uma nova pessoa ali mesmo. O e-mail de acesso pode ser diferente do e-mail de contato da pessoa.',
        'O formulário de usuário não altera nome, documentos ou endereço: esses dados pertencem à pessoa vinculada e podem ser abertos pelo botão Editar dados pessoais, para quem pode gerenciar Pessoas. O sistema impede desativar a própria conta, ficar sem administrador ativo e repetir e-mail de acesso.',
        'O formulário de usuário tem a seção Unidades, Matriz e Filiais (permissões por local). Nela aparecem as unidades cadastradas; para cada unidade que opera como Armazém, marque Acessa o Armazém para liberar a entrada e Gerencia o Armazém para permitir operações de separação, saída, retorno e edição. Unidades sem armazém aparecem apenas informadas. As escolhas são salvas junto com o usuário.',
        'A lista de usuários tem busca por nome ou e-mail, cartões no celular e tabela no computador com Usuário, Perfis, Status, Último acesso e Ações (Editar dados pessoais, Editar usuário e Excluir usuário, este somente para quem tem permissão de exclusão permanente e nunca para a própria conta).',
      ],
      images: [
        {
          id: 'usuarios-lista',
          file: 'usuarios.png',
          alt: 'Tela Usuários com abas Usuários e Perfis e permissões e tabela de usuários.',
          caption:
            'Usuários: abas Usuários e Perfis e permissões, busca por nome ou e-mail, indicador de perfis e funções, botão de ligar/desligar o status (desabilitado para a própria conta) e ações Editar dados pessoais, Editar e Excluir.',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Buscar usuários',
          type: 'Campo de texto (filtro na lista carregada)',
          required: 'Não',
          rules: 'O texto de exemplo é “Buscar por nome ou e-mail...”. Filtra a lista já carregada.',
        },
        {
          name: 'Pessoa vinculada *',
          type: 'Seletor de pessoas (somente na criação)',
          required: 'Sim na criação',
          rules:
            'Busca pessoas sem usuário por nome, CPF, CNPJ ou e-mail. Também é possível cadastrar uma nova pessoa, com a classificação Colaborador sugerida. Na edição, mostra o cartão da pessoa com o botão Editar dados pessoais.',
        },
        {
          name: 'E-mail de acesso',
          type: 'Campo de e-mail',
          required: 'Sim',
          rules:
            'Único entre usuários e precisa ser um e-mail válido. Ajuda: “Pode ser diferente do e-mail de contato da Pessoa.”. Se o e-mail já estiver em uso: “Já existe um usuário com este e-mail.”.',
        },
        {
          name: 'Senha inicial',
          type: 'Campo de senha',
          required: 'Sim na criação',
          rules: 'Mínimo de 8 caracteres (máximo de 200). O texto de exemplo é “Mínimo de 8 caracteres”.',
        },
        {
          name: 'Redefinir senha (opcional)',
          type: 'Campo de senha (edição)',
          required: 'Não',
          rules:
            'Em branco mantém a senha atual. Quando preenchida, precisa ter 8 ou mais caracteres e encerra todas as sessões do usuário.',
        },
        {
          name: 'Usuário ativo',
          type: 'Botão de ligar/desligar',
          required: 'Não (padrão ativo)',
          rules:
            'Usuários inativos não entram no sistema nem mantêm sessões. Fica desabilitado ao editar a própria conta (“Você não pode desativar a própria conta.”).',
        },
        {
          name: 'Funções do usuário',
          type: 'Caixas de seleção agrupadas por cargo',
          required: 'Não',
          rules:
            'No máximo um nível por cargo. Cada opção mostra “Cargo · Nível” e os valores de Cachê fixo e Adicional viagem. Funções ou cargos inativos já vinculados são preservados, mas não podem ser atribuídos a novos usuários.',
        },
        {
          name: 'Perfis de acesso',
          type: 'Caixas de seleção de perfis',
          required: 'Ao menos um quando o usuário pode atribuir perfis e há perfis disponíveis',
          rules:
            'As permissões efetivas são a soma das permissões dos perfis selecionados. Sem permissão para consultar perfis, os perfis atuais são preservados e um aviso é exibido.',
        },
        {
          name: 'Unidades, Matriz e Filiais (permissões por local)',
          type: 'Caixas de seleção por unidade',
          required: 'Não (sem unidade liberada o usuário não abre o Armazém)',
          rules:
            'Cada unidade que opera como Armazém mostra as opções Acessa o Armazém e Gerencia o Armazém. Marcar Gerencia o Armazém também marca Acessa o Armazém. Unidades sem armazém informam que não operam como armazém. As escolhas são gravadas em cada unidade e atualizam as telas abertas sem recarregar a página.',
        },
      ],
      actions: [
        {
          label: 'Novo usuário',
          location: 'Cabeçalho da aba Usuários',
          behavior: 'Abre o formulário de usuário em modo de criação.',
          conditions: 'Exige permissão de criação de usuários.',
        },
        {
          label: 'Editar usuário',
          location: 'Coluna Ações',
          behavior: 'Abre o formulário de usuário em modo de edição (e-mail, senha, status, funções e perfis).',
          conditions: 'Exige permissão de edição de usuários.',
        },
        {
          label: 'Editar dados pessoais',
          location: 'Coluna Ações',
          behavior:
            'Abre o formulário da pessoa vinculada e atualiza os dados exibidos ao salvar.',
          conditions: 'Exige permissão de gerenciamento de Pessoas.',
        },
        {
          label: 'Excluir usuário',
          location: 'Coluna Ações (ícone de lixeira)',
          behavior:
            'Exclusão permanente com confirmação. É bloqueada para a própria conta, para o último administrador e para usuários responsáveis por leads ou eventos. Exige permissão de exclusão permanente.',
        },
        {
          label: 'Alternar status do usuário',
          location: 'Botão de ligar/desligar na coluna Status',
          behavior:
            'Ativa ou desativa a conta na hora. O usuário desativado perde o acesso imediatamente, mesmo que ainda esteja conectado. Fica desabilitado para a própria conta.',
        },
        {
          label: 'Criar usuário / Salvar alterações',
          location: 'Rodapé do formulário de usuário',
          behavior: 'Confere os campos e grava o usuário com avisos de sucesso.',
        },
        {
          label: 'Cadastrar nova pessoa',
          location: 'Seletor de pessoas',
          behavior:
            'Abre o formulário de pessoa com a classificação Colaborador sugerida e seleciona a pessoa criada.',
        },
      ],
      commonErrors: [
        {
          question: '“Já existe um usuário com este e-mail.”',
          answer:
            'Use outro e-mail de acesso. O e-mail de entrada é único, mesmo que a pessoa tenha outro e-mail de contato.',
        },
        {
          question: '“O sistema precisa de pelo menos um administrador ativo.”',
          answer:
            'Não é possível desativar ou excluir o último administrador ativo. Ative ou atribua outro administrador antes.',
        },
        {
          question: '“Um usuário não pode possuir dois níveis do mesmo cargo simultaneamente.”',
          answer:
            'Ao marcar um nível de um cargo, os outros níveis do mesmo cargo são desmarcados automaticamente. Se o aviso continuar, revise as funções marcadas.',
        },
        {
          question: '“Você não pode desativar a própria conta.”',
          answer:
            'O botão de status fica bloqueado para o próprio usuário. Peça a outro administrador para alterar.',
        },
        {
          question: 'Pessoa não aparece no seletor de novo usuário',
          answer:
            'O seletor lista apenas pessoas sem usuário vinculado. Se a pessoa já tem conta, edite o usuário existente.',
        },
      ],
      tips: [
        {
          title: 'Bloqueio imediato',
          body:
            'As permissões efetivas e o status do usuário são conferidos pelo sistema a cada acesso. Desativar um usuário ou alterar o perfil vale na hora, sem esperar a sessão expirar.',
        },
      ],
    },
    {
      id: 'perfis-permissoes',
      title: 'Perfis e permissões',
      lead:
        'A aba Perfis e permissões combina permissões detalhadas em perfis. As alterações valem imediatamente para todas as pessoas vinculadas. Abaixo da lista fica a Matriz de permissões com o catálogo agrupado por módulo.',
      paragraphs: [
        'Os perfis padrão do sistema (Administrador, Operações, Adm/Financeiro, Comercial e Técnico) são protegidos e não podem ser excluídos. O perfil Administrador deve manter todas as permissões do catálogo, com exceção da permissão de exclusão permanente, que é opcional e editável inclusive no Administrador pelo botão próprio.',
        'Cada cartão ou linha exibe nome, identificador, descrição, etiqueta Padrão ou Customizado, estado de exclusão (“Exclusão ativa” em vermelho quando possui a permissão de exclusão permanente ou “Exclusão bloqueada” em cinza), as primeiras permissões e as ações Editar e Excluir (excluir somente para perfis customizados e para quem tem permissão de exclusão permanente).',
        'A permissão de exclusão permanente (“Excluir registros do sistema”) controla os botões de exclusão e as ações de apagar em todos os módulos, sem liberação automática para o Administrador. No formulário de perfil ela tem um bloco destacado com o botão Ativo ou Bloqueado. No perfil Administrador, as demais permissões ficam protegidas e somente esse botão é editável.',
      ],
      fields: [
        {
          name: 'Nome do perfil',
          type: 'Texto',
          required: 'Sim',
          rules:
            'Mínimo de 2 e máximo de 120 caracteres. Ao digitar na criação, o identificador é gerado automaticamente até ser editado manualmente.',
        },
        {
          name: 'Identificador',
          type: 'Texto (somente na criação)',
          required: 'Sim',
          rules:
            'Minúsculas, números e hífens (2 a 60 caracteres). Não pode ser alterado depois de criado. Exemplo: financeiro.',
        },
        {
          name: 'Descrição',
          type: 'Texto',
          required: 'Não',
          rules: 'Até quinhentos caracteres. O texto de exemplo é “Objetivo deste perfil (opcional)”.',
        },
        {
          name: 'Ativo / Bloqueado (Excluir registros do sistema)',
          type: 'Botão de ligar/desligar dedicado à exclusão permanente',
          required: 'Não',
          rules:
            'Liga ou desliga a permissão de exclusão permanente no perfil, inclusive no Administrador, valendo imediatamente. Quando habilitado, o perfil exibe a etiqueta “Exclusão ativa”.',
        },
        {
          name: 'Permissões por módulo',
          type: 'Caixas de seleção com Marcar e Desmarcar módulo',
          required: 'Não',
          rules:
            'Cada módulo agrupa suas permissões e mostra “X de Y selecionadas”. No perfil Administrador as caixas ficam desabilitadas com a etiqueta Protegido. A exclusão permanente não aparece na lista comum, apenas no bloco dedicado.',
        },
      ],
      actions: [
        {
          label: 'Novo perfil',
          location: 'Cabeçalho da aba Perfis e permissões (para quem pode gerenciar perfis)',
          behavior: 'Abre o formulário de perfil em modo de criação.',
        },
        {
          label: 'Editar perfil',
          location: 'Coluna Ações ou cartão do perfil',
          behavior: 'Abre o formulário de perfil em modo de edição.',
        },
        {
          label: 'Excluir perfil',
          location: 'Coluna Ações (somente perfil customizado e com permissão de exclusão permanente)',
          behavior:
            'Exclui o perfil depois da confirmação, com cópia do registro na Auditoria. Perfis padrão são protegidos e perfis com usuários vinculados não podem ser excluídos.',
        },
        {
          label: 'Marcar módulo / Desmarcar módulo',
          location: 'Grupo de permissões do módulo no formulário',
          behavior: 'Marca ou desmarca todas as permissões daquele módulo de uma vez.',
        },
        {
          label: 'Criar perfil / Salvar alterações',
          location: 'Rodapé do formulário de perfil',
          behavior: 'Grava o perfil. As alterações valem imediatamente para todas as sessões vinculadas.',
        },
      ],
      statuses: [
        {
          label: 'Padrão',
          kind: 'Tipo de perfil',
          meaning:
            'Perfil do sistema. Não pode ser excluído; permissões padrão podem receber novas permissões em atualizações sem sobrescrever dados.',
          tone: 'zinc',
        },
        {
          label: 'Customizado',
          kind: 'Tipo de perfil',
          meaning:
            'Perfil criado pelo administrador. Pode ser editado e, com a permissão de exclusão permanente, excluído se não houver usuários vinculados.',
          tone: 'sky',
        },
        {
          label: 'Exclusão ativa / Exclusão bloqueada',
          kind: 'Estado da exclusão permanente',
          meaning: 'Indica se o perfil concede a permissão de exclusão permanente de registros.',
          tone: 'rose',
        },
        {
          label: 'Protegido',
          kind: 'Etiqueta no perfil Administrador',
          meaning:
            'As permissões obrigatórias do Administrador estão protegidas; apenas o botão de exclusão permanente pode ser alterado.',
          tone: 'amber',
        },
      ],
      commonErrors: [
        {
          question: '“Perfis padrão do sistema não podem ser excluídos.”',
          answer:
            'Perfis padrão são protegidos. Crie um perfil customizado ou ajuste as permissões do perfil padrão.',
        },
        {
          question: '“Já existe um perfil com este identificador.”',
          answer: 'O identificador é único. Escolha outro com minúsculas, números e hífens.',
        },
        {
          question: 'O perfil não pode ser excluído por estar em uso',
          answer: 'Existem usuários vinculados ao perfil. Remova o perfil desses usuários antes de excluir.',
        },
        {
          question: 'Por que o Administrador não consegue excluir registros?',
          answer:
            'A permissão de exclusão permanente precisa estar ligada no perfil, inclusive no Administrador. Ela não é herdada automaticamente; use o botão Excluir registros do sistema.',
        },
      ],
      tips: [
        {
          title: 'Menor privilégio',
          body:
            'Crie perfis por função (por exemplo, Logística e Coordenação) e conceda apenas as permissões necessárias. O menu lateral, os botões e as telas respeitam as mesmas permissões efetivas conferidas pelo sistema.',
        },
      ],
    },
    {
      id: 'configuracoes',
      title: 'Configurações do sistema',
      lead:
        'A tela Configurações tem o aviso de topo PARÂMETROS DO SISTEMA, o título “Configurações de cadastros” e a descrição “Gerencie parâmetros gerais, pessoas, usuários, locais, armazém, opções do CRM e import/export.”. As abas são: Geral, Pessoas, Usuários, Locais, Unidades, Matriz e Filiais, CRM / Kanban, Logística e Import/Export.',
      paragraphs: [
        'A tela exige permissão de leitura para consultar e de gerenciamento para alterar. Sem permissão de gerenciamento, os campos e botões de ligar/desligar ficam desabilitados e os botões de salvar ou criar ficam ocultos. As abas e subabas guardam a última escolha no endereço da página, e as atualizações chegam sozinhas.',
        'Configurações → Geral concentra o botão de data e hora manual do coordenador e os dados da empresa usados na conferência automática de NF-e (CNPJ do Tomador e Razão social). Esses dados são gravados com registro na Auditoria.',
      ],
      images: [
        {
          id: 'configuracoes-geral',
          file: 'configuracoes.png',
          alt: 'Tela Configurações com abas e painel Geral destacando CNPJ da empresa e opção do coordenador.',
          caption:
            'Configurações: abas Geral, Pessoas, Usuários, Locais, Unidades, Matriz e Filiais, CRM / Kanban, Logística e Import/Export. Em Geral ficam o botão de ligar/desligar de data e hora personalizada do coordenador e o cartão Dados da empresa (NF-e) com CNPJ da empresa (Tomador NF-e) e Razão social.',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Permitir que o coordenador selecione outra data e hora ao atualizar status do evento',
          type: 'Botão de ligar/desligar (Configurações → Geral → Operação)',
          required: 'Não',
          rules:
            'Quando desligado, as mudanças de status do coordenador são registradas sempre no horário atual. Salva imediatamente ao alternar.',
        },
        {
          name: 'CNPJ da empresa (Tomador NF-e)',
          type: 'Texto com máscara de CNPJ',
          required: 'Não (recomendado para NF-e)',
          rules:
            'Máscara 00.000.000/0000-00, validado pelos dígitos verificadores (vazio permitido). Ajuda: “Obrigatório para que a conferência do Tomador seja aprovada.”. Usado na verificação automática das NF-es.',
        },
        {
          name: 'Razão social da empresa',
          type: 'Texto',
          required: 'Não',
          rules: 'Até 200 caracteres. O texto de exemplo é “Razão social (opcional)”.',
        },
        {
          name: 'Classificações de pessoas / Tipos de locais / Cargos / Funções e níveis / Etapas do CRM / Equipe sugerida',
          type: 'Catálogos das respectivas abas',
          required: 'Conforme o cadastro',
          rules:
            'Cada catálogo tem nome próprio, status, edição na própria linha, criação e exclusão com regras específicas. Itens padrão do sistema não podem ser excluídos.',
        },
        {
          name: 'Nome * (classificação, tipo de local, cargo, função, etapa, origem etc.)',
          type: 'Texto',
          required: 'Sim',
          rules:
            'Geralmente mínimo de 2 e máximo de 120 caracteres. Nomes duplicados e itens padrão seguem regras próprias de cada catálogo.',
        },
      ],
      actions: [
        {
          label: 'Salvar dados da empresa',
          location: 'Configurações → Geral → Dados da empresa (NF-e)',
          behavior:
            'Confere o CNPJ, se preenchido, e salva o CNPJ e a Razão social. Avisos “Dados da empresa atualizados” ou erro “Não foi possível salvar os dados da empresa”.',
          conditions: 'Aparece apenas para quem pode gerenciar Configurações.',
        },
        {
          label: 'Nova classificação / Novo tipo / Novo cargo / Nova função / Nova etapa / Novo motivo',
          location: 'Cabeçalho de cada catálogo',
          behavior: 'Abre a janela de criação do catálogo correspondente.',
          conditions: 'Exige permissão de gerenciamento de Configurações.',
        },
        {
          label: 'Salvar novo nome / Cancelar edição',
          location: 'Edição na própria linha dos catálogos',
          behavior:
            'Salva ao pressionar Enter ou clicar, ou cancela ao pressionar Escape, a edição do nome ou de opções como Técnico de execução.',
        },
        {
          label: 'Alternar status do item',
          location: 'Botão de ligar/desligar de cada catálogo',
          behavior:
            'Ativa ou inativa o item. Itens padrão do sistema ficam bloqueados com uma dica explicativa ao passar o mouse.',
        },
        {
          label: 'Excluir item',
          location: 'Ação de lixeira dos catálogos',
          behavior:
            'Pede confirmação e guarda uma cópia do registro na Auditoria. Exige permissão de exclusão permanente. Itens do sistema são bloqueados e itens vinculados não podem ser excluídos.',
        },
        {
          label: 'Nova unidade / Editar / Inativar / Ativar / Excluir unidade',
          location: 'Configurações → Unidades, Matriz e Filiais',
          behavior:
            'Abre o formulário de unidade com nome, tipo (Matriz, Filial ou Unidade), CNPJ opcional, situação (Ativo ou Inativo), Opera como Armazém, Central de Custos com código, endereço da base oficial, contatos (usuários ativos) e observações. A exclusão exige permissão de exclusão permanente.',
        },
        {
          label: 'Usuários e permissões',
          location: 'Configurações → Unidades, Matriz e Filiais (em cada unidade)',
          behavior:
            'Abre a janela Usuários e permissões da unidade, com a lista de usuários e as opções Acessa o Armazém e Gerencia o Armazém. As alterações valem na hora e atualizam as telas abertas do Armazém sem recarregar a página.',
        },
        {
          label: 'Salvar configuração (Equipe sugerida) / Descartar alterações',
          location: 'Configurações → Logística → Equipe sugerida',
          behavior:
            'Monta a equipe sugerida por Tipo de evento e Complexidade, com cargos técnicos (Equipe de execução), funções regulares (Definir equipe), níveis e quantidades. Salvar cria ou atualiza a combinação.',
        },
        {
          label: 'Definir próxima, Baixar modelo (.xlsx ou .csv), Analisar arquivo, Confirmar importação',
          location: 'Configurações → Import/Export',
          behavior:
            'Fluxo em duas etapas (arquivo, prévia com validação e confirmação) para importar e exportar Equipamentos, Cases e Kits de equipamentos. Veja a seção própria abaixo.',
        },
      ],
      commonErrors: [
        {
          question: '“CNPJ inválido” / “Informe um CNPJ válido com 14 dígitos ou deixe o campo vazio.”',
          answer:
            'Digite um CNPJ válido ou deixe em branco. O CNPJ do Tomador é obrigatório para que a conferência automática de NF-e aprove essa verificação.',
        },
        {
          question: '“O nome da classificação deve ter pelo menos 2 caracteres.”',
          answer:
            'Informe um nome com 2 ou mais caracteres na edição da linha ou na janela de criação.',
        },
        {
          question: 'Não consigo desativar ou excluir um item padrão',
          answer: 'Itens padrão do sistema são protegidos e não podem ser desativados nem excluídos.',
        },
        {
          question: 'Campos de Configurações estão desabilitados',
          answer:
            'O seu perfil tem apenas permissão de leitura nas Configurações. Peça ao administrador a permissão de gerenciamento.',
        },
      ],
      tips: [
        {
          title: 'Guia rápido das abas',
          body:
            'Geral: parâmetros de operação e dados da empresa para NF-e; Pessoas: classificações; Usuários: cargos, funções, níveis e valores; Locais: tipos de locais; Unidades, Matriz e Filiais: matriz, filiais e unidades, com tipo, CNPJ, central de custos, armazém e usuários por local; CRM / Kanban: etapas e catálogos do funil; Logística: equipe sugerida; Import/Export: carga em lote do catálogo do Armazém.',
        },
      ],
    },
    {
      id: 'unidades',
      title: 'Unidades, Matriz e Filiais',
      lead:
        'A aba Unidades, Matriz e Filiais fica em Configurações e reúne a matriz, as filiais e as unidades da empresa em um único cadastro. Cada unidade informa se opera como Armazém, se é Central de Custos e quais usuários podem acessá-la.',
      paragraphs: [
        'A tela tem o título “Unidades, Matriz e Filiais”, busca por nome, CNPJ, cidade, bairro ou contato, filtro de status (Todos os status, Ativas e Inativas) e o botão “Nova unidade” para quem pode gerenciar Configurações. No computador a lista é uma tabela; no celular vira cartões.',
        'Cada unidade mostra etiquetas de tipo (Matriz, Filial ou Unidade), “Opera como Armazém” ou “Sem armazém”, “Central de Custos” com o código quando marcada, CNPJ quando informado e o status Ativo ou Inativo. Também mostra a quantidade de equipamentos, de Cases e de usuários vinculados, além dos contatos responsáveis.',
        'Toda unidade tem o botão “Usuários e permissões”, que abre a janela de mesmo nome. Nela, cada usuário aparece com as opções “Acessa o Armazém” e “Gerencia o Armazém”. Para quem só consulta, marque apenas Acessa o Armazém; para quem inicia separação, registra saída ou retorno e edita o catálogo, marque também Gerencia o Armazém.',
        'As mudanças de unidade e de vínculo de usuários são registradas na Auditoria e aparecem sozinhas nas telas abertas do Armazém, sem precisar recarregar a página. Se uma unidade for inativada ou deixar de operar como Armazém, ela deixa de aparecer na escolha de unidade do Armazém.',
        'Modelos de Equipamento, modelos de Case, Equipamentos, Cases e Kits de equipamentos ficam vinculados a uma unidade. Por isso, uma unidade que já possui esses registros não pode ser excluída permanentemente; para retirá-la da operação, inative a unidade ou desmarque “Opera como Armazém”. Os contadores de Equipamentos e Cases mostrados na unidade consideram apenas os registros vinculados a ela.',
        'As unidades ativas marcadas como Central de Custos aparecem como opção de Central de custos nas ordens de serviço do módulo Manutenção e nos lançamentos de custo. Pessoas PF e PJ cadastradas em Pessoas podem ser escolhidas como assistência externa ou fornecedor/prestador nas ordens de serviço.',
      ],
      images: [
        {
          id: 'configuracoes-unidades',
          file: 'configuracoes-unidades.png',
          alt: 'Aba Unidades, Matriz e Filiais com matriz e filial, etiquetas de tipo, armazém, central de custos, contagens e botão Usuários e permissões.',
          caption:
            'Configurações → Unidades, Matriz e Filiais: busca, filtro de status, botão Nova unidade, etiquetas de tipo, armazém e central de custos, contagens de equipamentos, Cases e usuários e o botão Usuários e permissões.',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Nome da unidade *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Mínimo de 2 e máximo de 160 caracteres. Exemplo: “Galpão Central”.',
        },
        {
          name: 'Tipo',
          type: 'Lista de escolha',
          required: 'Sim (padrão Filial)',
          rules: 'Opções Matriz, Filial e Unidade. A Matriz aparece primeiro na lista e na escolha do Armazém.',
        },
        {
          name: 'CNPJ (opcional)',
          type: 'Texto numérico',
          required: 'Não',
          rules: 'Quando informado, precisa ter 14 dígitos e dígitos verificadores válidos. Não pode repetir o CNPJ de outra unidade.',
        },
        {
          name: 'Situação',
          type: 'Lista de escolha',
          required: 'Sim (padrão Ativo)',
          rules: 'Ativo ou Inativo. Unidades inativas não aparecem na escolha do Armazém.',
        },
        {
          name: 'Opera como Armazém',
          type: 'Caixa de marcação',
          required: 'Não (padrão marcado)',
          rules: 'Quando marcado, a unidade pode ser escolhida no módulo Armazém e recebe modelos de Equipamento, modelos de Case, Equipamentos, Cases, Kits de equipamentos e vínculos de usuários.',
        },
        {
          name: 'Central de Custos',
          type: 'Caixa de marcação',
          required: 'Não (padrão desmarcado)',
          rules: 'Ao marcar, aparece o campo Código da central de custos, obrigatório com até 40 caracteres. Exemplo: “CC-001”.',
        },
        {
          name: 'Endereço da unidade',
          type: 'Campos de endereço da base oficial',
          required: 'Estado, cidade, rua e bairro obrigatórios',
          rules: 'CEP opcional com 8 dígitos; número e complemento opcionais. Estado e cidade são escolhidos nas listas oficiais e a cidade precisa pertencer ao estado.',
        },
        {
          name: 'Contatos da unidade',
          type: 'Seletor de usuários ativos',
          required: 'Não',
          rules: 'Busca usuários ativos por nome ou e-mail e mostra os contatos em etiquetas removíveis. Exibidos como responsáveis pela unidade.',
        },
        {
          name: 'Observações',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5.000 caracteres. Exemplo: horários de carga e descarga e instruções de acesso.',
        },
      ],
      actions: [
        {
          label: 'Nova unidade',
          location: 'Cabeçalho da aba Unidades, Matriz e Filiais',
          behavior: 'Abre a janela Nova unidade com os campos do cadastro.',
          conditions: 'Exige permissão de gerenciamento de Configurações.',
        },
        {
          label: 'Editar',
          location: 'Cartão ou linha da unidade',
          behavior: 'Abre a janela Editar unidade com os dados atuais preenchidos.',
          conditions: 'Exige permissão de gerenciamento de Configurações.',
        },
        {
          label: 'Inativar / Ativar',
          location: 'Cartão ou linha da unidade',
          behavior: 'Muda a situação da unidade entre Ativo e Inativo. A tela do Armazém é atualizada sem recarregar a página.',
          conditions: 'Exige permissão de gerenciamento de Configurações.',
        },
        {
          label: 'Usuários e permissões',
          location: 'Cartão ou linha da unidade',
          behavior: 'Abre a janela Usuários e permissões da unidade com caixas Acessa o Armazém e Gerencia o Armazém para cada usuário e o botão Salvar permissões.',
          conditions: 'Disponível para consulta; salvar exige permissão de gerenciamento de Configurações ou de edição de Usuários.',
        },
        {
          label: 'Salvar unidade / Cancelar',
          location: 'Rodapé da janela de unidade',
          behavior: 'Confere os campos e grava a unidade com aviso de sucesso; Cancelar fecha sem gravar.',
        },
        {
          label: 'Excluir unidade',
          location: 'Ação de lixeira no cartão ou na linha da unidade',
          behavior: 'Pede confirmação, guarda uma cópia na Auditoria e remove a unidade. Unidades com vínculos de usuários, modelos de Equipamento, modelos de Case, Equipamentos, Cases ou Kits de equipamentos vinculados são protegidas e não podem ser excluídas.',
          conditions: 'Exige permissão de exclusão permanente.',
        },
      ],
      statuses: [
        {
          label: 'Ativo',
          kind: 'Situação da unidade',
          meaning: 'A unidade está disponível para vínculos e, quando Opera como Armazém, aparece na escolha do Armazém.',
          tone: 'emerald',
        },
        {
          label: 'Inativo',
          kind: 'Situação da unidade',
          meaning: 'A unidade fica fora da escolha do Armazém e não recebe novos vínculos operacionais, mas os modelos, Equipamentos, Cases e Kits já vinculados continuam preservados.',
          tone: 'zinc',
        },
        {
          label: 'Opera como Armazém',
          kind: 'Etiqueta de configuração',
          meaning: 'Indica que a unidade tem armazém físico e pode ser liberada para usuários no módulo Armazém.',
          tone: 'amber',
        },
        {
          label: 'Sem armazém',
          kind: 'Etiqueta de configuração',
          meaning: 'Indica que a unidade não opera como Armazém; ela aparece no cadastro e nos vínculos, mas não na escolha do Armazém.',
          tone: 'zinc',
        },
      ],
      commonErrors: [
        {
          question: '“Seu usuário não está vinculado a nenhuma unidade de armazém.”',
          answer:
            'O usuário não tem nenhuma unidade ativa com Opera como Armazém marcada e Acessa o Armazém ligado. Abra Usuários e permissões na unidade desejada ou o formulário do usuário e marque Acessa o Armazém.',
        },
        {
          question: '“Informe um CNPJ válido com 14 dígitos ou deixe o campo vazio.”',
          answer: 'Digite um CNPJ com dígitos verificadores corretos ou deixe o campo CNPJ em branco.',
        },
        {
          question: 'A unidade não aparece na tela Selecione o Armazém',
          answer:
            'Confira se a unidade está Ativa, se Opera como Armazém está marcado e se o usuário tem Acessa o Armazém marcado nessa unidade.',
        },
        {
          question: 'Não consigo excluir uma unidade',
          answer:
            'A unidade possui vínculos ou registros que impedem a exclusão, como usuários vinculados, modelos de Equipamento, modelos de Case, Equipamentos, Cases ou Kits de equipamentos. Inative a unidade ou desmarque “Opera como Armazém” em vez de excluir.',
        },
        {
          question: 'Uma unidade inativada continua guardando modelos, Equipamentos, Cases e Kits?',
          answer:
            'Sim. Inativar ou desmarcar “Opera como Armazém” tira a unidade da escolha do Armazém e dos novos cadastros, mas preserva todos os registros já vinculados a ela.',
        },
      ],
      tips: [
        {
          title: 'Matriz e filiais no lugar certo',
          body:
            'Use o Tipo para diferenciar Matriz, Filial e Unidade. A Matriz aparece primeiro na lista e nos cartões de escolha do Armazém; as demais aparecem em ordem alfabética.',
        },
      ],
    },
    {
      id: 'config-import-export',
      title: 'Configurações → Import/Export (Equipamentos, Cases e Kits)',
      lead:
        'A aba Import/Export é a Central de Import/Export: importa cadastros em lote com pré-validação completa ou exporta toda a base de Equipamentos, Cases e Kits de equipamentos em planilha (.xlsx) ou arquivo .csv.',
      paragraphs: [
        'O módulo “Equipamentos, Cases e Kits de equipamentos” oferece o modelo oficial para baixar (.xlsx ou .csv) com as colunas Tipo, Código, Unidade, Nome, Categoria, Marca, Código do Modelo, Quantidade, Quantidade em Estoque, Controle por Código Individual, Número de Série, Código do Case, Status, Medidas, Peso, Observações, Item do Kit e Tipo do Item, além dos botões Exportar banco (.xlsx ou .csv) com a contagem atual de Cases, Modelos (unidades) e Kits. Na coluna Unidade, informe o nome da unidade de armazém quando o cadastro pertencer a uma unidade específica. Em Controle por Código Individual, use SIM para equipamentos com código por unidade ou NÃO para modelos controlados por quantidade, preenchendo Quantidade em Estoque nesse caso; equipamentos individuais podem ser vinculados a um Case existente pela coluna Código do Case. Colunas legadas não reconhecidas são aceitas e ignoradas, e a exportação também inclui os modelos controlados por quantidade.',
        'A importação acontece em duas etapas. ETAPA 1 · ARQUIVO: selecionar o arquivo .xlsx ou .csv, escolher o que fazer com registros existentes (Ignorar existentes ou Atualizar dados existentes) e clicar em Analisar arquivo. ETAPA 2 · PRÉVIA E VALIDAÇÃO: resumo, tabela de linhas com etiquetas Criar, Atualizar, Ignorar ou Erro, filtros de linhas, opção de baixar um .csv com os erros e caixa de seleção “Ignorar linhas com erro e importar somente as válidas”. O botão Confirmar importação conclui e mostra um resumo.',
        'A Zona de perigo só aparece para quem tem permissão de exclusão permanente e executa a limpeza total do banco de Equipamentos, Cases e Kits mediante a digitação exata de “APAGAR TUDO”. A ação preserva Leads, Eventos, Pessoas, Locais, Usuários e Configurações, mas remove o catálogo do Armazém.',
      ],
      fields: [
        {
          name: 'Quando encontrar registro já existente',
          type: 'Campo de escolha',
          required: 'Sim',
          rules: '“Ignorar existentes (somente novos)” ou “Atualizar dados existentes”.',
        },
        {
          name: 'Ignorar linhas com erro e importar somente as válidas',
          type: 'Caixa de seleção',
          required: 'Não',
          rules:
            'Permite confirmar a importação mesmo com linhas inválidas, desde que existam linhas que possam ser importadas ou atualizadas.',
        },
        {
          name: 'Filtrar linhas da prévia',
          type: 'Botões de filtro (Todas, Prontas, Ignoradas e Com erro)',
          required: 'Não',
          rules: 'Filtra a tabela de prévia pelas ações Criar ou Atualizar (Prontas), Ignorar e Erro.',
        },
        {
          name: 'Digite APAGAR TUDO para liberar a exclusão',
          type: 'Campo de confirmação',
          required: 'Sim na limpeza total',
          rules: 'O botão Confirmar exclusão total só fica disponível com o texto exato APAGAR TUDO, sem espaços extras nas pontas.',
        },
      ],
      actions: [
        {
          label: 'Baixar modelo (.xlsx) / Baixar modelo (.csv)',
          location: 'Cartão MODELO OFICIAL',
          behavior: 'Baixa o arquivo modelo com as colunas e regras de preenchimento.',
        },
        {
          label: 'Exportar banco (.xlsx) / Exportar banco (.csv)',
          location: 'Cartão EXPORTAÇÃO DO BANCO DE DADOS',
          behavior: 'Exporta a base atual do catálogo do Armazém. Fica desabilitado quando não há dados.',
        },
        {
          label: 'Selecionar arquivo do computador / Trocar arquivo',
          location: 'ETAPA 1 · ARQUIVO',
          behavior:
            'Seleciona o arquivo .xlsx ou .csv. Também aceita arrastar e soltar. Recusa extensões não suportadas e arquivos acima do limite.',
        },
        {
          label: 'Analisar arquivo',
          location: 'ETAPA 1 · ARQUIVO',
          behavior:
            'Confere o arquivo e monta a prévia (ETAPA 2) com contagens e erros. O botão muda para “Analisando arquivo...”.',
        },
        {
          label: 'Baixar CSV com erros',
          location: 'ETAPA 2 · PRÉVIA E VALIDAÇÃO',
          behavior: 'Baixa um arquivo .csv com as linhas que possuem erro de validação.',
        },
        {
          label: 'Confirmar importação',
          location: 'Rodapé da ETAPA 2',
          behavior:
            'Executa a importação. Fica desabilitado sem arquivo ou sem prévia, com erros sem a opção de ignorar, ou sem linhas que possam ser importadas ou atualizadas. Ao concluir, mostra IMPORTAÇÃO CONCLUÍDA com os botões Abrir Armazém e Nova importação.',
        },
        {
          label: 'Apagar banco de equipamentos, cases e kits',
          location: 'ZONA DE PERIGO (para quem tem permissão de exclusão permanente)',
          behavior:
            'Abre a janela de limpeza total com contagens e o campo de confirmação APAGAR TUDO. Depois de executar, mostra LIMPEZA CONCLUÍDA.',
        },
      ],
      statuses: [
        {
          label: 'Criar / Atualizar / Ignorar / Erro',
          kind: 'Status da linha na prévia',
          meaning:
            'Indica o que acontecerá com cada linha: criação, atualização, linha ignorada pela estratégia escolhida ou erro de validação.',
          tone: 'sky',
        },
        {
          label: 'Case / Equipamento / Kit de equipamentos / Inválido',
          kind: 'Tipo da linha',
          meaning:
            'Tipo identificado na planilha. Kit de equipamentos recebe etiqueta âmbar; Inválido indica um tipo não reconhecido.',
          tone: 'amber',
        },
        {
          label: 'IMPORTAÇÃO CONCLUÍDA / LIMPEZA CONCLUÍDA',
          kind: 'Resultado',
          meaning:
            'Resumo final com contagens criadas, atualizadas e ignoradas. No caso da limpeza, informa que os demais cadastros foram preservados.',
          tone: 'emerald',
        },
      ],
      commonErrors: [
        {
          question: '“Extensão não suportada. Envie um arquivo .xlsx ou .csv.”',
          answer: 'Use o modelo oficial em .xlsx ou .csv. Outros formatos não são aceitos.',
        },
        {
          question: 'Botão Confirmar importação desabilitado',
          answer:
            'Verifique se a prévia tem linhas que possam ser importadas e se as linhas com erro foram liberadas com a opção “Ignorar linhas com erro e importar somente as válidas”.',
        },
        {
          question: 'Não vejo a Zona de perigo',
          answer:
            'A limpeza total só aparece para perfis com a permissão de exclusão permanente e de gerenciamento das Configurações.',
        },
        {
          question: 'A importação não alterou registros existentes',
          answer:
            'A estratégia escolhida foi “Ignorar existentes (somente novos)”. Use “Atualizar dados existentes” para atualizar registros já cadastrados.',
        },
      ],
    },
    {
      id: 'auditoria',
      title: 'Auditoria',
      lead:
        'A tela Auditoria tem o aviso de topo RASTREABILIDADE & SEGURANÇA, o título “Auditoria” e a descrição “Registro das ações relevantes de autenticação e administração do sistema.”. Ela exige permissão de leitura da Auditoria e exibe registros paginados de 25 em 25 com a Verificação de saúde no topo.',
      paragraphs: [
        'O bloco “Verificação de saúde” mostra o estado do sistema e do banco de dados, com o botão Verificar novamente, o tempo de resposta e a última verificação. Os estados possíveis são Infraestrutura operacional, Banco indisponível, Sistema indisponível, Configuração pendente e Verificando serviços.',
        'A lista de auditoria mostra data e hora, ator (nome e e-mail, ou “Sistema”), ação (etiqueta colorida: entrada no sistema em verde; falha de entrada e exclusões em vermelho; alterações de perfis e usuários em âmbar; demais ações em cinza), recurso (nome amigável do módulo e código do registro) e endereço de rede. No celular vira cartões. A paginação usa Anterior, Página X de Y e Próxima.',
        'As ações de criação, edição, alteração de status e revisão gravam um registro (por exemplo, criar ou editar pessoa, local, perfil, usuário, configurações gerais, revisão de NF-e, lead do CRM e evento da Agenda). As exclusões permanentes guardam uma cópia do registro excluído, exibida na confirmação de exclusão como garantia de rastreabilidade.',
      ],
      images: [
        {
          id: 'auditoria-lista',
          file: 'auditoria.png',
          alt: 'Tela Auditoria com a Verificação de saúde e tabela de registros de auditoria.',
          caption:
            'Auditoria: Verificação de saúde com o estado do sistema e do banco de dados, cabeçalho RASTREABILIDADE & SEGURANÇA com o botão Atualizar, tabela com Data e hora, Ator, Ação, Recurso (módulo e código do registro) e endereço de rede, e paginação Anterior e Próxima.',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Buscar?',
          type: '—',
          required: '—',
          rules:
            'A tela de Auditoria não possui campo de busca ou filtro por texto: a consulta é paginada de 25 em 25 em ordem decrescente de data e hora.',
        },
      ],
      actions: [
        {
          label: 'Atualizar',
          location: 'Cabeçalho da página',
          behavior: 'Busca novamente os registros de auditoria.',
        },
        {
          label: 'Verificar novamente',
          location: 'Verificação de saúde',
          behavior:
            'Repete a verificação do sistema e do banco de dados. Mostra “Verificando...” enquanto executa.',
        },
        {
          label: 'Anterior / Próxima',
          location: 'Rodapé e paginação',
          behavior: 'Navega entre páginas de 25 registros. Ficam desabilitados nos limites.',
        },
      ],
      statuses: [
        {
          label: 'Entrada no sistema',
          kind: 'Ação de auditoria',
          meaning: 'Entrada bem-sucedida (etiqueta verde).',
          tone: 'emerald',
        },
        {
          label: 'Falha de entrada / Exclusão de registro',
          kind: 'Ação de auditoria',
          meaning:
            'Falha de entrada e exclusões (etiqueta vermelha). As exclusões incluem uma cópia do registro excluído.',
          tone: 'rose',
        },
        {
          label: 'Alteração de perfil / Alteração de usuário',
          kind: 'Ação de auditoria',
          meaning: 'Mudanças em perfis e usuários (etiqueta âmbar).',
          tone: 'amber',
        },
        {
          label: 'Infraestrutura operacional',
          kind: 'Verificação de saúde',
          meaning: 'Sistema disponível e banco de dados respondendo normalmente.',
          tone: 'emerald',
        },
        {
          label: 'Banco indisponível / Sistema indisponível / Configuração pendente',
          kind: 'Verificação de saúde',
          meaning:
            'Sistema disponível sem banco de dados, sistema fora do tempo de resposta ou endereço de conexão ausente ou inválido.',
          tone: 'rose',
        },
      ],
      commonErrors: [
        {
          question: '“Nenhum registro encontrado”',
          answer:
            'As ações de entrada e administração aparecem conforme são realizadas. Entre no sistema ou faça uma alteração e clique em Atualizar.',
        },
        {
          question: '“Não foi possível conectar ao sistema. Verifique se o serviço está em execução e se o endereço do Portal ONE está liberado.”',
          answer:
            'Verifique se o serviço está no ar e se o endereço do Portal ONE está corretamente configurado. Na Verificação de saúde você pode clicar em Verificar novamente.',
        },
        {
          question: 'Registro de exclusão sem detalhes do item',
          answer:
            'A cópia completa do registro excluído fica nos detalhes do registro de auditoria. A lista mostra os campos principais; abra o registro ou peça o relatório para consultar a cópia completa.',
        },
      ],
      tips: [
        {
          title: 'Módulos traduzidos',
          body:
            'A coluna Recurso mostra o nome amigável do módulo (por exemplo, Pessoas, Logística e Segurança e exclusão) e o código do registro em destaque, com uma dica ao passar o mouse.',
        },
      ],
    },
  ],
};
