import type { ManualModule } from './types';

export const moduleCadastrosAdministracao: ManualModule = {
  slug: 'cadastros-administracao',
  order: 12,
  group: 'Gestão e Administração',
  title: 'Cadastros & Administração',
  shortTitle: 'Cadastros & Administração',
  description:
    'Pessoas (PF, PJ ou ambos), Locais de eventos, Usuários vinculados 1:1 a Pessoas, Perfis e permissões RBAC, Configurações do sistema (Geral, Pessoas, Usuários, Locais, Armazém, CRM/Kanban, Logística e Import/Export) e Auditoria com Health Card.',
  icon: 'settings',
  accent: 'zinc',
  estimatedMinutes: 24,
  lastUpdated: '2026-12-29',
  routes: [
    '/pessoas',
    '/locais',
    '/usuarios',
    '/usuarios?tab=perfis',
    '/configuracoes',
    '/auditoria',
  ],
  permissions: [
    'people:read / people:manage',
    'venues:read / venues:manage',
    'users:read / users:create / users:update',
    'roles:read / roles:manage',
    'settings:read / settings:manage',
    'audit:read',
    'records:delete (exclusões permanentes)',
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
    'rbac',
    'configurações',
    'classificações',
    'cargos',
    'funções',
    'armazéns',
    'crm kanban',
    'equipe sugerida',
    'import export',
    'auditoria',
    'records:delete',
  ],
  sections: [
    {
      id: 'pessoas',
      title: 'Pessoas',
      lead:
        'A rota /pessoas tem o eyebrow DIRETÓRIO DE CADASTROS, o título “Pessoas” e a descrição “Cadastro unificado de clientes, assessorias, fornecedores e MEIs - PF, PJ ou ambos.”. Uma pessoa pode ser Pessoa Física (PF), Pessoa Jurídica (PJ) ou as duas coisas no mesmo registro.',
      paragraphs: [
        'A listagem tem busca por nome/documento/e-mail, filtros por tipo (Todos, Pessoa física, Pessoa jurídica), classificação e status (Ativos/Inativos), contador de pessoas e paginação de 20 por página. No desktop é uma tabela com Pessoa, Perfil, Classificações, Contato, Cidade, Status e Ações; no celular vira cartões.',
        'Cada pessoa mostra badges independentes PF e PJ, o nome de exibição calculado pela API (para PF+PJ, “organização · pessoa”), documento mascarado, classificações, contato, cidade/UF e um interruptor de status. O botão WhatsApp abre o wa.me com o primeiro telefone válido.',
        'Toda conta de usuário é vinculada 1:1 a uma pessoa. Pessoas já vinculadas a usuário aparecem com a badge “Usuário” e não podem ser excluídas; a exclusão também é bloqueada quando há eventos vinculados. Exclusões exigem records:delete e passam por confirmação com snapshot na Auditoria.',
      ],
      images: [
        {
          id: 'pessoas-lista',
          file: 'pessoas.png',
          alt: 'Tela Pessoas com filtros, tabela de pessoas, badges PF/PJ e ações.',
          caption:
            'Pessoas: cabeçalho DIRETÓRIO DE CADASTROS com botão Nova pessoa (people:manage), filtros de busca/tipo/classificação/status e tabela com Pessoa, Perfil (PF/PJ e Usuário), Classificações, Contato, Cidade, Status e Ações (WhatsApp, Editar, Excluir).',
          viewport: 'desktop',
        },
      ],
      fields: [
        {
          name: 'Buscar pessoas',
          type: 'Campo de texto com debounce',
          required: 'Não',
          rules: 'Placeholder “Buscar por nome, documento, e-mail...”.',
        },
        {
          name: 'Filtrar por tipo',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções Todos os tipos, Pessoa física e Pessoa jurídica.',
        },
        {
          name: 'Filtrar por classificação',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções Todas as classificações + classificações ativas de Configurações → Pessoas → Classificações.',
        },
        {
          name: 'Filtrar por status',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções Todos os status, Ativos e Inativos.',
        },
      ],
      actions: [
        {
          label: 'Nova pessoa',
          location: 'Cabeçalho da página (people:manage)',
          behavior: 'Abre o PersonFormModal para criar uma pessoa.',
          conditions: 'Exige people:manage.',
        },
        {
          label: 'Editar {nome}',
          location: 'Coluna Ações / cartão mobile',
          behavior: 'Carrega o cadastro completo e abre o PersonFormModal em modo edição.',
          conditions: 'Exige people:manage.',
        },
        {
          label: 'Excluir {nome}',
          location: 'Coluna Ações (ícone lixeira)',
          behavior:
            'Abre o ConfirmDeleteDialog “Excluir pessoa” com nome e documento; a exclusão grava snapshot na Auditoria. Bloqueada (409) se houver usuário vinculado ou eventos.',
          conditions: 'Exige records:delete.',
        },
        {
          label: 'Abrir WhatsApp',
          location: 'Ícone de mensagem na linha/cartão (quando há telefone)',
          behavior: 'Abre https://wa.me/55{digits} em nova aba.',
        },
        {
          label: 'Alternar status de {nome}',
          location: 'Interruptor na coluna Status',
          behavior: 'Ativa ou desativa a pessoa; avisos “{nome} foi desativado/reativado.”. Desabilitado sem people:manage.',
        },
      ],
      statuses: [
        {
          label: 'PF / PJ',
          kind: 'Perfil da pessoa',
          meaning: 'Badges independentes. PF exige Nome completo; PJ exige Nome fantasia ou Razão social. Uma pessoa pode ter as duas ativas.',
          tone: 'sky',
        },
        {
          label: 'Usuário',
          kind: 'Vínculo com conta',
          meaning: 'A pessoa já possui um usuário vinculado (1:1). Use o filtro withoutUser=true no seletor de usuários para ver apenas pessoas sem conta.',
          tone: 'violet',
        },
        {
          label: 'Ativo / Inativo',
          kind: 'Status do cadastro',
          meaning: 'Inativos permanecem visíveis, mas não entram em novos fluxos. O status é alterado pelo interruptor da lista ou pelo formulário.',
          tone: 'emerald',
        },
      ],
    },
    {
      id: 'pessoa-form',
      title: 'Formulário de Pessoa (PF, PJ e ambas)',
      lead:
        'O PersonFormModal é reutilizado em Pessoas, Usuários, CRM, Locais e Agenda. Ele abre com o título “Nova pessoa”/“Editar pessoa” e a descrição “Cadastro unificado de pessoa física e/ou jurídica.”.',
      paragraphs: [
        'O perfil do cadastro permite combinar PF e PJ: os dois cartões funcionam como botões (aria-pressed) e não é possível desmarcar o último (aviso “Mantenha pelo menos Pessoa Física ou Pessoa Jurídica selecionada.”). Ao ativar PJ, a seção Dados de Pessoa Jurídica aparece e o botão “Usar dados da PF” copia nome, CPF, e-mail e primeiro telefone da PF para o representante legal quando o cadastro é PF+PJ.',
        'CPF e CNPJ são validados por dígitos verificadores e mascarados; ao sair do campo, o sistema consulta duplicidade e, se encontrar outro cadastro, mostra um alerta âmbar com os dados resumidos do cadastro existente e os botões “Sim, usar este cliente neste lead” (quando o formulário foi aberto pelo CRM), “Abrir cadastro existente” e “Corrigir documento”. A API também retorna 409 PERSON_DOCUMENT_DUPLICATE com field e existingPerson.',
        'O endereço usa estados e municípios oficiais do IBGE: o CEP pode ser buscado no ViaCEP (botão Buscar) e preenche o estado/cidade da base local; sem CEP, selecione Estado * e Cidade * manualmente. Cidade e estado são FKs, nunca texto livre.',
      ],
      fields: [
        {
          name: 'Pessoa Física / Pessoa Jurídica',
          type: 'Cartões-botão (aria-pressed)',
          required: 'Ao menos um',
          rules:
            'PF exige Nome completo; PJ exige Nome fantasia ou Razão social. Se ambos ativos, os dois blocos de dados coexistem e a UI mostra as duas badges.',
        },
        {
          name: 'Cadastro ativo',
          type: 'Interruptor',
          required: 'Não (padrão ativo)',
          rules: 'Inativos permanecem visíveis, mas não entram em novos fluxos.',
        },
        {
          name: 'Classificações',
          type: 'Caixas de seleção em pills',
          required: 'Não',
          rules: 'Lista as classificações ativas (ex.: Cliente, Assessoria, Colaborador). Sem cadastros: “Nenhuma classificação cadastrada.”.',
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
          rules: 'Validado por dígitos verificadores ("CPF inválido. Confira os números digitados."), único entre pessoas. Consulta duplicidade ao sair do campo.',
        },
        {
          name: 'Data de nascimento',
          type: 'Seletor de data (DatePicker)',
          required: 'Não',
          rules: 'Placeholder “Selecione a data”.',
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
          rules: 'Até 200 caracteres. Usado como organização no displayName quando presente.',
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
          rules: 'Validado por dígitos verificadores ("CNPJ inválido..."), único entre pessoas. Consulta duplicidade ao sair do campo.',
        },
        {
          name: 'Simples Nacional',
          type: 'Seletor (Não informado / Sim / Não)',
          required: 'Não',
          rules: 'Salvo como booleano anulável.',
        },
        {
          name: 'Inscrição estadual / Inscrição municipal / Ramo de atividade',
          type: 'Textos (PJ)',
          required: 'Não',
          rules: 'Inscrições até 60 caracteres; ramo de atividade até 200.',
        },
        {
          name: 'Representante legal da PJ: Nome, CPF, E-mail, Telefone, Vínculo',
          type: 'Campos de texto/máscara no bloco Representante legal da PJ',
          required: 'Não (obrigatório no checklist de contrato PJ)',
          rules:
            'CPF do representante validado; e-mail e telefone validados. Vínculo com placeholder “Ex.: Titular / MEI, Sócio, Diretor”. O botão “Usar dados da PF” aparece quando PF+PJ.',
        },
        {
          name: 'E-mail',
          type: 'E-mail',
          required: 'Não',
          rules: 'Validado; até 320 caracteres.',
        },
        {
          name: 'Site / rede social',
          type: 'Texto',
          required: 'Não',
          rules: 'Até 500 caracteres.',
        },
        {
          name: 'Telefones',
          type: 'Lista dinâmica (telefone + rótulo)',
          required: 'Não',
          rules: 'Máximo de 20 telefones. Placeholder “(00) 00000-0000”; botão Adicionar telefone; remover por linha.',
        },
        {
          name: 'Chaves PIX',
          type: 'Lista dinâmica (Tipo, Chave PIX, Rótulo)',
          required: 'Não',
          rules:
            'Máximo de 20 chaves. Tipos: CPF, CNPJ, E-mail, Telefone, Aleatória. Botão Adicionar PIX; vazio “Nenhuma chave PIX informada.”.',
        },
        {
          name: 'Endereço da pessoa: CEP, Estado *, Cidade *, Rua *, Número, Bairro *, Complemento',
          type: 'Campos de endereço (AddressFields)',
          required: 'Estado, Cidade, Rua e Bairro quando o endereço é preenchido',
          rules:
            'CEP com 8 dígitos (máscara 00000-000) e botão Buscar (ViaCEP). Estado/Cidade são FKs do IBGE; a API valida que address_city_id pertence a address_state_id. Erros: “Selecione o estado do endereço.”, “Selecione a cidade do endereço.”, “Selecione estado e cidade para completar o endereço.”.',
        },
        {
          name: 'Contatos adicionais',
          type: 'Lista de cartões (Nome, Vínculo, E-mail, Telefones)',
          required: 'Não',
          rules: 'Máximo de 50 contatos; cada contato pode ter vários telefones. Botão Adicionar contato.',
        },
        {
          name: 'Observações',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres. Placeholder “Observações internas...”.',
        },
      ],
      actions: [
        {
          label: 'Cadastrar pessoa / Salvar alterações',
          location: 'Rodapé do formulário',
          behavior:
            'Valida campos, CPF/CNPJ, endereço e contatos e grava. Mostra “Salvando...” durante o envio. Avisos “Pessoa cadastrada com sucesso.” / “Pessoa atualizada com sucesso.”.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé do formulário',
          behavior: 'Fecha o modal sem gravar.',
        },
        {
          label: 'Usar dados da PF',
          location: 'Bloco Representante legal da PJ (quando PF+PJ)',
          behavior: 'Copia nome, CPF, e-mail e primeiro telefone da PF para o representante legal e sugere o vínculo Titular / MEI.',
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
            'Consulta o ViaCEP e preenche rua/bairro/estado/cidade da base local. Erros possíveis: “CEP não encontrado.”, “Estado do CEP não encontrado na base local.”, “Não foi possível buscar o CEP. Selecione o endereço manualmente.”.',
        },
        {
          label: 'Sim, usar este cliente neste lead / Abrir cadastro existente / Corrigir documento',
          location: 'Alerta de duplicidade de CPF/CNPJ',
          behavior:
            'Permite reutilizar o cadastro existente no lead atual, abrir o cadastro existente ou fechar o alerta para corrigir o documento digitado.',
        },
      ],
      statuses: [
        {
          label: 'Já existe um cadastro com este CPF / CNPJ',
          kind: 'Alerta de duplicidade',
          meaning:
            'Documento já pertence a outra pessoa. Exibe displayName, documento, telefone, e-mail e cidade/UF do cadastro encontrado, conforme o contrato PERSON_DOCUMENT_DUPLICATE.',
          tone: 'amber',
        },
        {
          label: 'Pessoa física / Pessoa jurídica',
          kind: 'Classificação de perfil',
          meaning: 'Pessoa Física (PF) e Pessoa Jurídica (PJ) são independentes e podem estar ativas juntas no mesmo registro.',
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
          answer: 'Confira os dígitos e o dígito verificador; o sistema valida CPF/CNPJ por cálculo oficial.',
        },
        {
          question: 'Documento duplicado retorna 409 PERSON_DOCUMENT_DUPLICATE',
          answer:
            'O cadastro já existe. Use o alerta para abrir o cadastro existente ou reutilizá-lo no lead. O CPF/CNPJ é armazenado apenas com dígitos e protegido por índice único parcial.',
        },
        {
          question: '“Selecione cidade e estado para completar o endereço.”',
          answer: 'Ao preencher rua/bairro, escolha Estado e Cidade do IBGE. A cidade precisa pertencer ao estado informado.',
        },
      ],
      tips: [
        {
          title: 'Nome de exibição',
          body:
            'O campo displayName é calculado na API e nunca persistido: PF mostra o nome; PJ mostra organização; PF+PJ mostra “organização · pessoa” (nome fantasia antes de razão social).',
        },
      ],
    },
    {
      id: 'locais',
      title: 'Locais de eventos',
      lead:
        'A rota /locais tem o eyebrow DIRETÓRIO DE ESPAÇOS, título “Locais de eventos” e a descrição “Hotéis, centros de convenção, buffets e outros espaços usados nos eventos.”. O cadastro usa tipos de local configurados em Configurações → Locais, endereço IBGE e link opcional do Google Maps.',
      paragraphs: [
        'A lista tem busca por nome/endereço, filtros por tipo, estado e status, contador e paginação de 20. A tabela/cartões mostram nome (com badge Viagem quando isTravel), tipo, endereço, cidade/UF, status e ações: Google Maps (quando a URL começa com http/https), Editar, Excluir (records:delete).',
        'O formulário (VenueFormModal) tem Dados do local (nome, tipo, Local ativo, Local de viagem), Endereço obrigatório (AddressFields) e link do Google Maps. Local de viagem faz os eventos criados naquele local já iniciarem marcados como viagem no evento.',
        'Excluir um local vinculado a eventos é bloqueado com 409; a exclusão permanente exige records:delete e gera snapshot na Auditoria.',
      ],
      fields: [
        {
          name: 'Nome do local *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Mínimo de 2 e máximo de 200 caracteres. Placeholder de exemplo: “Hotel Copacabana Palace”.',
        },
        {
          name: 'Tipo *',
          type: 'Seletor',
          required: 'Sim',
          rules: 'Tipos ativos cadastrados em Configurações → Locais → Tipos de locais. Tipos inativos aparecem com sufixo “(inativo)” quando já selecionados.',
        },
        {
          name: 'Local ativo',
          type: 'Interruptor',
          required: 'Não (padrão ativo)',
          rules: 'Locais inativos não entram em novos eventos.',
        },
        {
          name: 'Local de viagem',
          type: 'Interruptor',
          required: 'Não',
          rules: 'Quando marcado, eventos neste local já iniciam marcados como viagem.',
        },
        {
          name: 'Endereço do local: CEP, Estado *, Cidade *, Rua *, Número, Bairro *, Complemento',
          type: 'Campos de endereço (AddressFields obrigatório)',
          required: 'Estado, Cidade, Rua e Bairro',
          rules: 'CEP validado com 8 dígitos; Estado/Cidade do IBGE; Cidade precisa pertencer ao Estado (validado no backend).',
        },
        {
          name: 'Link do Google Maps',
          type: 'Texto (URL)',
          required: 'Não',
          rules: 'Deve começar com http:// ou https://. Placeholder “https://maps.google.com/...”. Botão Abrir habilita quando a URL é válida.',
        },
      ],
      actions: [
        {
          label: 'Novo local / Editar {nome}',
          location: 'Cabeçalho e Ações',
          behavior: 'Abre o VenueFormModal com o título “Novo local” ou “Editar local”.',
          conditions: 'Novo local exige venues:manage; Editar exige venues:manage.',
        },
        {
          label: 'Abrir no Google Maps',
          location: 'Ações da linha/cartão',
          behavior: 'Abre o link do Google Maps em nova aba quando http(s).',
        },
        {
          label: 'Excluir {nome}',
          location: 'Ações da linha/cartão',
          behavior: 'Confirmação “Excluir local” com cidade/UF; bloqueado se houver eventos vinculados. Exige records:delete.',
        },
        {
          label: 'Alternar status de {nome}',
          location: 'Interruptor na coluna Status',
          behavior: 'Ativa/desativa o local com avisos de confirmação.',
        },
        {
          label: 'Cadastrar local / Salvar alterações',
          location: 'Rodapé do VenueFormModal',
          behavior: 'Valida e grava o local. Avisos “Local cadastrado com sucesso.” / “Local atualizado com sucesso.”.',
        },
      ],
      commonErrors: [
        {
          question: '“Selecione o estado do local.” / “Selecione a cidade do local.”',
          answer: 'Escolha Estado e Cidade do IBGE no endereço; a cidade é habilitada depois do estado.',
        },
        {
          question: '“Informe um link válido começando com http:// ou https://.”',
          answer: 'Cole a URL completa do Google Maps incluindo o protocolo https://.',
        },
        {
          question: 'Não é possível excluir o local',
          answer: 'O local possui eventos vinculados. Desative-o (Local ativo = desligado) em vez de excluir, preservando o histórico.',
        },
      ],
    },
    {
      id: 'usuarios',
      title: 'Usuários',
      lead:
        'A rota /usuarios (menu Administração) tem duas abas conforme a permissão: Usuários (users:read) e Perfis e permissões (roles:read). Usuários gerencia quem acessa o PortalONE, o status da conta, as funções e os perfis atribuídos.',
      paragraphs: [
        'Cada usuário é vinculado 1:1 a uma pessoa (person_id único, ON DELETE RESTRICT). Ao criar um usuário, selecione uma pessoa existente ainda sem conta pelo PersonPicker (filtro withoutUser=true) ou cadastre uma nova pessoa ali mesmo; o e-mail de login pode ser diferente do e-mail de contato da pessoa.',
        'O formulário de usuário não edita nome, documentos ou endereço: esses dados pertencem à pessoa vinculada e podem ser abertos pelo botão Editar dados pessoais (people:manage). A API protege regras como não desativar a própria conta, manter ao menos um administrador ativo e e-mail único.',
        'A lista de usuários tem busca local por nome/e-mail, cards no mobile e tabela no desktop com Usuário, Perfis, Status, Último login e Ações (Editar dados pessoais, Editar usuário, Excluir usuário com records:delete e sem poder excluir a si mesmo).',
      ],
      images: [
        {
          id: 'usuarios-lista',
          file: 'usuarios.png',
          alt: 'Tela Usuários com abas Usuários e Perfis e permissões e tabela de usuários.',
          caption:
            'Usuários: abas Usuários e Perfis e permissões, busca por nome/e-mail, indicador de perfis e funções, interruptor de status (desabilitado para a própria conta) e ações Editar dados pessoais, Editar e Excluir.',
          viewport: 'desktop',
        },
      ],
      fields: [
        {
          name: 'Buscar usuários',
          type: 'Campo de texto (filtro local)',
          required: 'Não',
          rules: 'Placeholder “Buscar por nome ou e-mail...”. Filtra a lista já carregada.',
        },
        {
          name: 'Pessoa vinculada *',
          type: 'PersonPicker (somente criação)',
          required: 'Sim na criação',
          rules:
            'Busca pessoas sem usuário por nome, CPF/CNPJ ou e-mail. É possível cadastrar nova pessoa (classificação sugerida colaborador). Na edição, mostra o cartão da pessoa com Editar dados pessoais.',
        },
        {
          name: 'E-mail de acesso (login)',
          type: 'E-mail',
          required: 'Sim',
          rules:
            'Único entre usuários; deve ser um e-mail válido. Ajuda: “Pode ser diferente do e-mail de contato da Pessoa.”. Erro 409 EMAIL_IN_USE: “Já existe um usuário com este e-mail.”.',
        },
        {
          name: 'Senha inicial',
          type: 'Senha',
          required: 'Sim na criação',
          rules: 'Mínimo de 8 caracteres (máx. 200). Placeholder “Mínimo de 8 caracteres”.',
        },
        {
          name: 'Redefinir senha (opcional)',
          type: 'Senha (edição)',
          required: 'Não',
          rules:
            'Em branco mantém a senha atual. Preenchida, deve ter 8+ caracteres e encerra todas as sessões do usuário.',
        },
        {
          name: 'Usuário ativo',
          type: 'Interruptor',
          required: 'Não (padrão ativo)',
          rules: 'Usuários inativos não autenticam nem mantêm sessões. Desabilitado ao editar a própria conta (“Você não pode desativar a própria conta.”).',
        },
        {
          name: 'Funções do usuário',
          type: 'Caixas de seleção agrupadas por cargo',
          required: 'Não',
          rules:
            'No máximo um nível por cargo. Cada opção mostra “Cargo · Nível N” e os valores de Cachê fixo e Adicional viagem. Funções ou cargos inativos já vinculados são preservados, mas não podem ser atribuídos a novos usuários.',
        },
        {
          name: 'Perfis de acesso',
          type: 'Caixas de seleção de perfis',
          required: 'Ao menos um quando o usuário pode atribuir perfis e há perfis disponíveis',
          rules:
            'As permissões efetivas são a união dos perfis selecionados. Sem roles:read, os perfis atuais são preservados e um aviso é exibido.',
        },
      ],
      actions: [
        {
          label: 'Novo usuário',
          location: 'Cabeçalho da aba Usuários',
          behavior: 'Abre o UserFormDialog no modo criação.',
          conditions: 'Exige users:create.',
        },
        {
          label: 'Editar {nome} / Editar usuário',
          location: 'Coluna Ações',
          behavior: 'Abre o UserFormDialog em modo edição (e-mail, senha, status, funções e perfis).',
          conditions: 'Exige users:update.',
        },
        {
          label: 'Editar dados pessoais',
          location: 'Coluna Ações',
          behavior: 'Abre o PersonFormModal da pessoa vinculada e atualiza o contexto de perfil ao salvar.',
          conditions: 'Exige people:manage.',
        },
        {
          label: 'Excluir {nome}',
          location: 'Coluna Ações (ícone lixeira)',
          behavior: 'Exclusão permanente com confirmação. Bloqueada para a própria conta, último administrador e usuários com leads/eventos como responsável. Exige records:delete.',
        },
        {
          label: 'Alternar status de {nome}',
          location: 'Interruptor na coluna Status',
          behavior:
            'Ativa/desativa a conta imediatamente (o usuário perde acesso mesmo com JWT válido). Desabilitado para a própria conta.',
        },
        {
          label: 'Criar usuário / Salvar alterações',
          location: 'Rodapé do UserFormDialog',
          behavior: 'Valida e grava o usuário com avisos de sucesso.',
        },
        {
          label: 'Cadastrar nova pessoa',
          location: 'PersonPicker',
          behavior: 'Abre o PersonFormModal com classificação sugerida colaborador e seleciona a pessoa criada.',
        },
      ],
      commonErrors: [
        {
          question: '“Já existe um usuário com este e-mail.”',
          answer: 'Use outro e-mail de acesso. O e-mail de login é único, mesmo que a pessoa tenha outro e-mail de contato.',
        },
        {
          question: '“O sistema precisa de pelo menos um administrador ativo.”',
          answer: 'Não é possível desativar ou excluir o último administrador ativo. Ative/atribua outro administrador antes.',
        },
        {
          question: '“Um usuário não pode possuir dois níveis do mesmo cargo simultaneamente.”',
          answer: 'Ao marcar um nível de um cargo, os outros níveis do mesmo cargo são desmarcados automaticamente. Se persistir, revise as funções marcadas.',
        },
        {
          question: '“Você não pode desativar a própria conta.”',
          answer: 'O interruptor de status fica bloqueado para o próprio usuário; peça a outro administrador para alterar.',
        },
        {
          question: 'Pessoa não aparece no seletor de novo usuário',
          answer: 'O seletor lista apenas pessoas sem usuário vinculado (withoutUser=true). Se a pessoa já tem conta, edite o usuário existente.',
        },
      ],
      tips: [
        {
          title: 'Revogação imediata',
          body:
            'As permissões efetivas e o status do usuário são consultados no banco em toda requisição privada. Desativar um usuário ou alterar seu perfil vale na hora, sem esperar o token expirar.',
        },
      ],
    },
    {
      id: 'perfis-permissoes',
      title: 'Perfis e permissões (RBAC)',
      lead:
        'A aba Perfis e permissões (ou /usuarios?tab=perfis) combina permissões granulares em perfis. Alterações valem imediatamente para todas as sessões vinculadas. Abaixo da lista fica a Matriz RBAC com o catálogo de permissões agrupado por módulo.',
      paragraphs: [
        'Os perfis padrão do sistema (Administrador, Operações, Adm/Financeiro, Comercial, Técnico) têm isSystem=true e não podem ser excluídos. O perfil admin deve manter todas as permissões do catálogo, com exceção de records:delete, que é opcional e editável inclusive no admin pelo interruptor próprio.',
        'Cada card/linha exibe nome, slug, descrição, badge Padrão ou Customizado, estado de exclusão (“Exclusão ativa” em vermelho quando possui records:delete ou “Exclusão bloqueada” em cinza), as primeiras permissões e as ações Editar e Excluir (excluir somente para perfis customizados com records:delete).',
        'A permissão records:delete (“Excluir registros do sistema”) controla os botões de exclusão e as rotas DELETE de todos os módulos, sem bypass automático para admin; no formulário de perfil ela tem um bloco destacado com interruptor Ativo/Bloqueado. No admin, as demais permissões ficam protegidas e somente esse interruptor é editável.',
      ],
      fields: [
        {
          name: 'Nome do perfil',
          type: 'Texto',
          required: 'Sim',
          rules: 'Mínimo de 2 e máximo de 120 caracteres. Ao digitar na criação, o slug é gerado automaticamente até ser editado manualmente.',
        },
        {
          name: 'Identificador (slug)',
          type: 'Texto (somente criação)',
          required: 'Sim',
          rules: 'Minúsculas, números e hífens (2–60 caracteres). Não pode ser alterado depois de criado. Ex.: financeiro.',
        },
        {
          name: 'Descrição',
          type: 'Texto',
          required: 'Não',
          rules: 'Até 500 caracteres. Placeholder “Objetivo deste perfil (opcional)”.',
        },
        {
          name: 'Ativo / Bloqueado (Excluir registros do sistema)',
          type: 'Interruptor dedicado a records:delete',
          required: 'Não',
          rules:
            'Liga ou desliga records:delete no perfil, inclusive no Administrador, valendo imediatamente. Quando habilitado, o perfil exibe a badge “Exclusão ativa”.',
        },
        {
          name: 'Permissões por módulo',
          type: 'Caixas de seleção com Marcar/Desmarcar módulo',
          required: 'Não',
          rules:
            'Cada módulo agrupa suas permissões. Mostra “{efetivas} de {total} selecionadas”. No perfil admin as caixas ficam desabilitadas com a badge Protegido. records:delete não aparece na lista comum, apenas no bloco dedicado.',
        },
      ],
      actions: [
        {
          label: 'Novo perfil',
          location: 'Cabeçalho da aba Perfis e permissões (roles:manage)',
          behavior: 'Abre o RoleFormDialog em modo criação.',
        },
        {
          label: 'Editar {nome}',
          location: 'Coluna Ações / card do perfil',
          behavior: 'Abre o RoleFormDialog em modo edição.',
        },
        {
          label: 'Excluir {nome}',
          location: 'Coluna Ações (somente perfil customizado + records:delete)',
          behavior:
            'Exclui o perfil após confirmação com snapshot na Auditoria. Perfis padrão retornam 409 SYSTEM_ROLE; perfis com usuários vinculados retornam 409 DELETE_CONFLICT.',
        },
        {
          label: 'Marcar módulo / Desmarcar módulo',
          location: 'Grupo de permissões do módulo no diálogo',
          behavior: 'Marca ou desmarca todas as permissões daquele módulo de uma vez.',
        },
        {
          label: 'Criar perfil / Salvar alterações',
          location: 'Rodapé do RoleFormDialog',
          behavior: 'Grava o perfil; alterações valem imediatamente para as sessões vinculadas.',
        },
      ],
      statuses: [
        {
          label: 'Padrão',
          kind: 'Tipo de perfil',
          meaning: 'Perfil do sistema (isSystem). Não pode ser excluído; permissões padrão podem receber novas permissões em atualizações sem sobrescrever dados.',
          tone: 'zinc',
        },
        {
          label: 'Customizado',
          kind: 'Tipo de perfil',
          meaning: 'Perfil criado pelo administrador. Pode ser editado e, com records:delete, excluído se não houver usuários vinculados.',
          tone: 'sky',
        },
        {
          label: 'Exclusão ativa / Exclusão bloqueada',
          kind: 'Estado de records:delete',
          meaning: 'Indica se o perfil concede a permissão de exclusão permanente de registros.',
          tone: 'rose',
        },
        {
          label: 'Protegido',
          kind: 'Badge no perfil Administrador',
          meaning: 'As permissões obrigatórias do admin estão protegidas; apenas o interruptor de records:delete pode ser alterado.',
          tone: 'amber',
        },
      ],
      commonErrors: [
        {
          question: '“Perfis padrão do sistema não podem ser excluídos.”',
          answer: 'Perfis padrão (isSystem) são protegidos. Crie um perfil customizado ou ajuste as permissões do perfil padrão.',
        },
        {
          question: '“Já existe um perfil com este identificador.”',
          answer: 'O slug é único. Escolha outro identificador com minúsculas, números e hífens.',
        },
        {
          question: 'O perfil não pode ser excluído por estar em uso',
          answer: 'Existem usuários vinculados ao perfil. Remova o perfil desses usuários antes de excluir.',
        },
        {
          question: 'Por que o admin não consegue excluir registros?',
          answer: 'A permissão records:delete precisa estar ligada no perfil (inclusive no admin). Ela não é herdada automaticamente; use o interruptor Excluir registros do sistema.',
        },
      ],
      tips: [
        {
          title: 'Menor privilégio',
          body:
            'Crie perfis por função (ex.: Logística, Coordenação) e conceda apenas as permissões necessárias. O menu lateral, os botões e as rotas privadas respeitam as mesmas permissões efetivas consultadas no servidor.',
        },
      ],
    },
    {
      id: 'configuracoes',
      title: 'Configurações do sistema',
      lead:
        'A rota /configuracoes tem o eyebrow PARÂMETROS DO SISTEMA, o título “Configurações de cadastros” e a descrição “Gerencie parâmetros gerais, pessoas, usuários, locais, armazém, opções do CRM e import/export.”. As abas são: Geral, Pessoas, Usuários, Locais, Armazém, CRM / Kanban, Logística e Import/Export.',
      paragraphs: [
        'A tela exige settings:read para consultar e settings:manage para alterar. Sem settings:manage, os campos e interruptores ficam desabilitados e os botões de salvar/criar são ocultos. Abas e subabas são controladas por parâmetros de URL (com aliases legados) e o realtime atualiza catálogos.',
        'Configurações → Geral concentra o interruptor de data/hora manual do coordenador e os dados da empresa usados na conferência automática de NF-e (CNPJ do Tomador e Razão social). Esses dados são gravados com auditoria settings.general.update.',
      ],
      images: [
        {
          id: 'configuracoes-geral',
          file: 'configuracoes.png',
          alt: 'Tela Configurações com abas e painel Geral destacando CNPJ da empresa e opção do coordenador.',
          caption:
            'Configurações: abas Geral, Pessoas, Usuários, Locais, Armazém, CRM / Kanban, Logística e Import/Export. Em Geral ficam o switch de data/hora personalizada do coordenador e o cartão Dados da empresa (NF-e) com CNPJ da empresa (Tomador NF-e) e Razão social.',
          viewport: 'desktop',
        },
      ],
      fields: [
        {
          name: 'Permitir que o coordenador selecione outra data e hora ao atualizar status do evento',
          type: 'Interruptor (Configurações → Geral → Operação)',
          required: 'Não',
          rules:
            'Quando desativado, as mudanças de status do coordenador são registradas sempre no horário atual. Salva imediatamente ao alternar.',
        },
        {
          name: 'CNPJ da empresa (Tomador NF-e)',
          type: 'Texto com máscara de CNPJ',
          required: 'Não (recomendado para NF-e)',
          rules:
            'Máscara 00.000.000/0000-00, validado por dígitos verificadores (vazio permitido). Ajuda: “Obrigatório para que a conferência do Tomador seja aprovada.”. Usado na checagem automática das NF-es.',
        },
        {
          name: 'Razão social da empresa',
          type: 'Texto',
          required: 'Não',
          rules: 'Até 200 caracteres. Placeholder “Razão social (opcional)”.',
        },
        {
          name: 'Classificações de pessoas / Tipos de locais / Cargos / Funções e níveis / Armazéns / Etapas do CRM / Equipe sugerida',
          type: 'Catálogos das respectivas abas',
          required: 'Conforme o cadastro',
          rules:
            'Cada catálogo tem nome próprio, status, edição inline, criação e exclusão com regras específicas; itens padrão do sistema não podem ser excluídos.',
        },
        {
          name: 'Nome * (classificação/tipo de local/cargo/função/etapa/origem etc.)',
          type: 'Texto',
          required: 'Sim',
          rules: 'Geralmente mínimo de 2 e máximo de 120 caracteres; nomes duplicados e itens padrão seguem regras próprias de cada catálogo.',
        },
      ],
      actions: [
        {
          label: 'Salvar dados da empresa',
          location: 'Configurações → Geral → Dados da empresa (NF-e)',
          behavior:
            'Valida o CNPJ (se preenchido) e salva CNPJ + Razão social. Avisos “Dados da empresa atualizados” / erro “Não foi possível salvar os dados da empresa”.',
          conditions: 'Visível apenas com settings:manage.',
        },
        {
          label: 'Nova classificação / Novo tipo / Novo cargo / Nova função / Novo Armazém / Nova etapa / Novo motivo etc.',
          location: 'Cabeçalho de cada catálogo',
          behavior: 'Abre o diálogo de criação do catálogo correspondente.',
          conditions: 'Exige settings:manage.',
        },
        {
          label: 'Salvar novo nome / Cancelar edição',
          location: 'Edição inline dos catálogos',
          behavior: 'Salva (Enter/clique) ou cancela (Escape) a edição inline do nome ou de flags como Técnico de execução.',
        },
        {
          label: 'Alternar status de {item}',
          location: 'Interruptor de cada catálogo',
          behavior: 'Ativa/inativa o item; itens padrão do sistema ficam bloqueados com tooltip explicativo.',
        },
        {
          label: 'Excluir {item}',
          location: 'Ação de lixeira dos catálogos',
          behavior:
            'Confirmação com snapshot na Auditoria. Exige records:delete. Itens do sistema são bloqueados; vínculos geram 409.',
        },
        {
          label: 'Arquivar / Reativar / Excluir armazém',
          location: 'Configurações → Armazém → Armazéns (Locais)',
          behavior:
            'Arquiva ou reativa o armazém físico (PATCH archive) e permite excluir com records:delete. O formulário cadastra nome, endereço IBGE, contatos (usuários ativos), observações.',
        },
        {
          label: 'Salvar configuração (Equipe sugerida) / Descartar alterações',
          location: 'Configurações → Logística → Equipe sugerida',
          behavior:
            'Monta a equipe sugerida por Tipo de evento × Complexidade com cargos técnicos (Equipe de execução) e funções regulares (Definir equipe), níveis e quantidades; salvar cria/atualiza a combinação.',
        },
        {
          label: 'Definir próxima, Baixar modelo (.xlsx/.csv), Analisar arquivo, Confirmar importação',
          location: 'Configurações → Import/Export',
          behavior:
            'Fluxo em duas etapas (arquivo → prévia/validação → confirmação) para importar/exportar Equipamentos, Cases e Kits de equipamentos. Ver seção própria abaixo.',
        },
      ],
      commonErrors: [
        {
          question: '“CNPJ inválido” / “Informe um CNPJ válido com 14 dígitos ou deixe o campo vazio.”',
          answer: 'Digite um CNPJ válido ou deixe em branco. O CNPJ do Tomador é obrigatório para que a conferência automática de NF-e aprove essa checagem.',
        },
        {
          question: '“O nome da classificação deve ter pelo menos 2 caracteres.”',
          answer: 'Informe um nome com 2 ou mais caracteres na edição inline ou no diálogo de criação.',
        },
        {
          question: 'Não consigo desativar/excluir um item padrão',
          answer: 'Itens padrão do sistema (isSystem) são protegidos e não podem ser desativados nem excluídos.',
        },
        {
          question: 'Campos de Configurações estão desabilitados',
          answer: 'O seu perfil possui settings:read sem settings:manage. Solicite a permissão de gestão ao administrador.',
        },
      ],
      tips: [
        {
          title: 'Guia rápido das abas',
          body:
            'Geral = parâmetros de operação + dados da empresa NF-e; Pessoas = classificações; Usuários = cargos, funções, níveis e valores; Locais = tipos de locais; Armazém = armazéns físicos; CRM / Kanban = etapas e catálogos do funil; Logística = equipe sugerida; Import/Export = carga em lote do catálogo do Armazém.',
        },
      ],
    },
    {
      id: 'config-import-export',
      title: 'Configurações → Import/Export (Equipamentos, Cases e Kits)',
      lead:
        'A aba Import/Export é a Central de Import/Export: importa cadastros em lote com pré-validação completa ou exporta toda a base de Equipamentos, Cases e Kits de equipamentos em Excel (.xlsx) ou CSV.',
      paragraphs: [
        'O módulo “Equipamentos, Cases e Kits de equipamentos” oferece download do modelo oficial (.xlsx ou .csv) com as colunas Tipo, Código, Nome, Categoria, Marca, Quantidade, Número de Série, Código do Case, Status, Medidas, Peso, Observações, Item do Kit e Tipo do Item, além dos botões Exportar banco (.xlsx/.csv) com a contagem atual de Cases, Modelos (unidades) e Kits.',
        'A importação ocorre em duas etapas: ETAPA 1 · ARQUIVO (selecionar .xlsx/.csv, escolher a estratégia para registros existentes — Ignorar existentes ou Atualizar dados existentes — e Analisar arquivo) e ETAPA 2 · PRÉVIA E VALIDAÇÃO (resumo, tabela de linhas com badges Criar/Atualizar/Ignorar/Erro, filtros de linhas, opção de baixar CSV com erros e marcar “Ignorar linhas com erro e importar somente as válidas”). O botão Confirmar importação conclui e mostra um resumo.',
        'A Zona de perigo só aparece com records:delete e executa a limpeza total do banco de equipamentos, cases e kits mediante digitação exata de “APAGAR TUDO”. A ação preserva Leads, Eventos, Pessoas, Locais, Usuários e Configurações, mas remove o catálogo do Armazém.',
      ],
      fields: [
        {
          name: 'Quando encontrar registro já existente',
          type: 'Seletor',
          required: 'Sim',
          rules: '“Ignorar existentes (somente novos)” (SKIP) ou “Atualizar dados existentes” (UPDATE).',
        },
        {
          name: 'Ignorar linhas com erro e importar somente as válidas',
          type: 'Caixa de seleção',
          required: 'Não',
          rules: 'Permite confirmar a importação mesmo com linhas inválidas, desde que existam linhas acionáveis.',
        },
        {
          name: 'Filtrar linhas da prévia',
          type: 'Pills (Todas / Prontas / Ignoradas / Com erro)',
          required: 'Não',
          rules: 'Filtra a tabela de prévia pelas ações Criar/Atualizar (Prontas), Ignorar, Erro.',
        },
        {
          name: 'Digite APAGAR TUDO para liberar a exclusão',
          type: 'Campo de confirmação',
          required: 'Sim na limpeza total',
          rules: 'O botão Confirmar exclusão total só habilita com o texto exato APAGAR TUDO (trim).',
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
          behavior: 'Exporta a base atual do catálogo do Armazém; desabilitado quando não há dados.',
        },
        {
          label: 'Selecionar arquivo do computador / Trocar arquivo',
          location: 'ETAPA 1 · ARQUIVO',
          behavior: 'Seleciona o .xlsx/.csv (também aceita arrastar e soltar). Rejeita extensões não suportadas e arquivos acima do limite.',
        },
        {
          label: 'Analisar arquivo',
          location: 'ETAPA 1 · ARQUIVO',
          behavior: 'Valida o arquivo e monta a prévia (ETAPA 2) com contagens e erros. Botão muda para “Analisando arquivo...”.',
        },
        {
          label: 'Baixar CSV com erros',
          location: 'ETAPA 2 · PRÉVIA E VALIDAÇÃO',
          behavior: 'Baixa um CSV com as linhas que possuem erro de validação.',
        },
        {
          label: 'Confirmar importação',
          location: 'Rodapé da ETAPA 2',
          behavior:
            'Executa a importação. Desabilitado sem arquivo/prévia, com erros sem a opção de ignorar, ou sem linhas acionáveis. Ao concluir mostra IMPORTAÇÃO CONCLUÍDA com os botões Abrir Armazém e Nova importação.',
        },
        {
          label: 'Apagar banco de equipamentos, cases e kits',
          location: 'ZONA DE PERIGO (records:delete)',
          behavior: 'Abre o diálogo de limpeza total com contagens e campo de confirmação APAGAR TUDO; após executar mostra LIMPEZA CONCLUÍDA.',
        },
      ],
      statuses: [
        {
          label: 'Criar / Atualizar / Ignorar / Erro',
          kind: 'Status da linha na prévia',
          meaning: 'Indica o que acontecerá com cada linha: criação, atualização, ignoradas pela estratégia ou erro de validação.',
          tone: 'sky',
        },
        {
          label: 'Case / Equipamento / Kit de equipamentos / Inválido',
          kind: 'Tipo da linha',
          meaning: 'Tipo identificado na planilha; Kit de equipamentos recebe badge âmbar; Inválido indica tipo não reconhecido.',
          tone: 'amber',
        },
        {
          label: 'IMPORTAÇÃO CONCLUÍDA / LIMPEZA CONCLUÍDA',
          kind: 'Resultado',
          meaning: 'Resumo final com contagens criadas/atualizadas/ignoradas e, no caso de limpeza, ciência de que os demais cadastros foram preservados.',
          tone: 'emerald',
        },
      ],
      commonErrors: [
        {
          question: '“Extensão não suportada. Envie um arquivo .xlsx ou .csv.”',
          answer: 'Use o modelo oficial em .xlsx ou .csv; outros formatos não são aceitos.',
        },
        {
          question: 'Botão Confirmar importação desabilitado',
          answer: 'Verifique se a prévia tem linhas acionáveis e se as linhas com erro foram ignoradas com a opção “Ignorar linhas com erro e importar somente as válidas”.',
        },
        {
          question: 'Não vejo a Zona de perigo',
          answer: 'A limpeza total só é exibida para perfis com records:delete e settings:manage.',
        },
        {
          question: 'A importação não alterou registros existentes',
          answer: 'A estratégia escolhida foi “Ignorar existentes (somente novos)”. Use “Atualizar dados existentes” para atualizar registros já cadastrados.',
        },
      ],
    },
    {
      id: 'auditoria',
      title: 'Auditoria',
      lead:
        'A rota /auditoria tem o eyebrow RASTREABILIDADE & SEGURANÇA, o título “Auditoria” e a descrição “Registro das ações relevantes de autenticação e administração do sistema.”. Ela exige audit:read e exibe logs paginados de 25 em 25 com o Health Card no topo.',
      paragraphs: [
        'O Health Card (“Verificação de saúde”) mostra o estado da API (Fastify + Zod) e do Banco de dados (PostgreSQL 18 via Drizzle ORM · SELECT 1), com botão Verificar novamente, latência e última verificação. Os estados possíveis são Infraestrutura operacional, Banco indisponível, API indisponível, Configuração pendente e Verificando serviços.',
        'A lista de auditoria mostra data/hora, ator (nome e e-mail, ou “Sistema”), ação (badge colorida: auth.login em verde; auth.login_failed, DELETE e *.delete em vermelho; role.* e user.* em âmbar; demais em cinza), recurso (nome amigável do módulo + resourceId) e IP. No celular vira cartões. A paginação usa Anterior / Página X de Y / Próxima.',
        'As ações de criação, edição, alteração de status e revisão gravam trilha (ex.: person.create/update, venue.create/update, role.create/update, user.create/update, settings.general.update, finance.event_invoice.review, crm_lead.*, agenda.event.update). As exclusões permanentes gravam um snapshot do registro excluído via recordDeleteAuditTx, exibido no ConfirmDeleteDialog como garantia de rastreabilidade.',
      ],
      images: [
        {
          id: 'auditoria-lista',
          file: 'auditoria.png',
          alt: 'Tela Auditoria com Health Card e tabela de registros de auditoria.',
          caption:
            'Auditoria: Health Card com API e PostgreSQL 18, cabeçalho RASTREABILIDADE & SEGURANÇA com botão Atualizar, tabela com Data / hora, Ator, Ação, Recurso (módulo + resourceId) e IP e paginação Anterior / Próxima.',
          viewport: 'desktop',
        },
      ],
      fields: [
        {
          name: 'Buscar?',
          type: '—',
          required: '—',
          rules:
            'A tela de Auditoria não possui campo de busca/filtro por texto: a consulta é paginada de 25 em 25 em ordem decrescente de data (GET /api/private/audit-logs com page/pageSize).',
        },
      ],
      actions: [
        {
          label: 'Atualizar',
          location: 'Cabeçalho da página',
          behavior: 'Recarrega os registros de auditoria.',
        },
        {
          label: 'Verificar novamente',
          location: 'Health Card',
          behavior: 'Reexecuta a verificação de saúde da API e do banco; mostra “Verificando...” enquanto executa.',
        },
        {
          label: 'Anterior / Próxima',
          location: 'Rodapé / paginação',
          behavior: 'Navega entre páginas de 25 registros; desabilitados nos limites.',
        },
      ],
      statuses: [
        {
          label: 'auth.login',
          kind: 'Ação de auditoria',
          meaning: 'Login bem-sucedido (badge verde).',
          tone: 'emerald',
        },
        {
          label: 'auth.login_failed / DELETE / *.delete',
          kind: 'Ação de auditoria',
          meaning: 'Falha de login e exclusões (badge vermelha). Exclusões incluem snapshot do registro.',
          tone: 'rose',
        },
        {
          label: 'role.* / user.*',
          kind: 'Ação de auditoria',
          meaning: 'Alterações de perfis e usuários (badge âmbar).',
          tone: 'amber',
        },
        {
          label: 'Infraestrutura operacional',
          kind: 'Health Card',
          meaning: 'API online e banco respondendo ao SELECT 1 (PostgreSQL 18).',
          tone: 'emerald',
        },
        {
          label: 'Banco indisponível / API indisponível / Configuração pendente',
          kind: 'Health Card',
          meaning:
            'API online sem banco (degraded), API inacessível no tempo limite (offline) ou VITE_API_URL ausente/inválida (unconfigured).',
          tone: 'rose',
        },
      ],
      commonErrors: [
        {
          question: '“Nenhum registro encontrado”',
          answer: 'As ações de login e administração aparecem conforme são realizadas. Faça login ou uma alteração e clique em Atualizar.',
        },
        {
          question: '“Não foi possível conectar à API. Verifique se ela está em execução e se CORS_ORIGIN permite esta origem.”',
          answer: 'Verifique se a API está no ar e se o CORS_ORIGIN inclui a origem do frontend. No Health Card você pode clicar em Verificar novamente.',
        },
        {
          question: 'Registro de exclusão sem detalhes do item',
          answer:
            'O snapshot completo fica em metadata no registro de auditoria (ação com sufixo delete / recurso security); a tela lista os campos principais. Use a API/relatório ou o próprio registro para consultar o snapshot.',
        },
      ],
      tips: [
        {
          title: 'Módulos traduzidos',
          body:
            'A coluna Recurso traduz o nome técnico (ex.: people → Pessoas, logistics → Logística, security → Segurança e exclusão) e mostra o resourceId em fonte mono com tooltip.',
        },
      ],
    },
  ],
};
