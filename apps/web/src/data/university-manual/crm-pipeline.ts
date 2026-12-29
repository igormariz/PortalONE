import type { ManualModule } from './types';

export const moduleCrmPipeline: ManualModule = {
  slug: 'crm-pipeline',
  order: 5,
  group: 'Comercial e Planejamento',
  title: 'CRM / Pipeline',
  shortTitle: 'CRM / Pipeline',
  description:
    'Kanban comercial do Portal ONE: colunas configuráveis, criação enxuta de leads, Raio-X do evento, orçamentos e projetos versionados, tarefas com avanço automático, checklist de contrato, Ganho e Perda isolada.',
  icon: 'kanban',
  accent: 'violet',
  estimatedMinutes: 16,
  lastUpdated: '2026-12-29',
  routes: ['/crm'],
  permissions: ['crm:read', 'crm:manage', 'crm:view_all', 'records:delete (excluir lead)'],
  audiences: ['Comercial', 'Produtores', 'Colaboradores do lead', 'Gestores'],
  overviewKeywords: [
    'crm',
    'pipeline',
    'kanban',
    'leads',
    'novo lead',
    'raio-x',
    'orçamento',
    'projeto',
    'versão',
    'aprovar orçamento',
    'ganho',
    'perda',
    'reabrir lead',
    'colaborador',
    'colab',
    'checklist contrato',
    'tarefa atrasada',
    'clientes',
    'assessoria',
    'follow-up',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral do CRM / Pipeline',
      lead:
        'A rota /crm abre o Kanban comercial do Portal ONE, com o eyebrow COMERCIAL & FUNIL e a descrição “Kanban comercial com avanço automático, Colab, checklist de fechamento e acompanhamento de contrato.”.',
      paragraphs: [
        'O funil é formado pelas etapas ativas cadastradas em Configurações → CRM / Kanban, ordenadas por ordem e nome. A coluna Perdido (etapa LOST) só aparece com o toggle Mostrar perdidos; a coluna Ganho (etapa WON) só aparece com Mostrar ganhos.',
        'Não existe arrastar-e-soltar de colunas. O lead avança automaticamente pelo motor de avanço ao concluir a ação configurada na etapa (atribuir produtor, anexar orçamento, aprovar orçamento, concluir tarefa com observação etc.) e o Kanban é atualizado em tempo real via SSE.',
        'No desktop as colunas ficam lado a lado com rolagem horizontal própria (barra superior e arraste com o mouse); no celular/tablet (abaixo de lg) as etapas viram abas em pills e o conteúdo é uma coluna única.',
      ],
      images: [
        {
          id: 'crm-kanban',
          file: 'crm-pipeline.png',
          alt: 'Kanban do CRM com colunas de etapas, cards de leads e filtros no topo.',
          caption:
            'CRM / Pipeline em desktop: colunas coloridas por etapa com contador e valor total, cards de lead com código L00001, cliente, badges de ciclo de vida, contrato, tarefa e botão Abrir. Acima ficam busca, participação, produtor e toggles.',
          viewport: 'desktop',
        },
        {
          id: 'crm-lead-detalhe',
          file: 'crm-lead-detail.png',
          alt: 'Modal de detalhe do lead com dados do evento, checklist de contrato, documentos e histórico.',
          caption:
            'Detalhe do lead: formulário de dados do evento, técnica & atrações, comercial & equipe, cliente, assessoria, local, observações e documentos na coluna esquerda; checklist do contrato e Histórico e tarefas na coluna direita.',
          viewport: 'modal',
        },
      ],
      callout: {
        title: 'Quem pode editar',
        body:
          'A edição exige crm:manage ou vínculo como colaborador do lead (Colab). Colaboradores podem editar o lead, as tarefas, os documentos e o contrato vinculado mesmo sem crm:manage.',
        tone: 'violet',
      },
    },
    {
      id: 'permissoes',
      title: 'Permissões e escopos de visão',
      lead:
        'O CRM combina permissões de módulo com escopos calculados no servidor. Cada card devolve se o usuário pode editar (canEdit), abrir o evento (events:read/events:manage), ver contratos etc.',
      statuses: [
        {
          label: 'crm:read',
          kind: 'Permissão',
          meaning: 'Acessa o CRM e vê os leads conforme o escopo (próprios, colaborações ou todos com crm:view_all).',
          tone: 'sky',
        },
        {
          label: 'crm:manage',
          kind: 'Permissão',
          meaning: 'Cria leads, edita dados, anexa/aprova/exclui documentos, conclui tarefas, marca perda e envia para Ganho quando permitido.',
          tone: 'emerald',
        },
        {
          label: 'crm:view_all',
          kind: 'Permissão',
          meaning: 'Vê todos os leads e produtores, permitindo filtrar por produtor e criar leads para outras pessoas.',
          tone: 'violet',
        },
        {
          label: 'records:delete',
          kind: 'Permissão de exclusão',
          meaning:
            'Exibe e libera a exclusão permanente de leads. Sem ela o botão Excluir lead não aparece e a rota DELETE retorna 403.',
          tone: 'rose',
        },
      ],
      bullets: [
        'Sem crm:view_all, o filtro de produtor não aparece e o diálogo Novo Lead trava o Produtor responsável no próprio usuário.',
        'Sem crm:manage, o usuário só edita leads em que foi incluído como colaborador (a resposta traz canEdit = true) e não vê os botões Novo Lead, Anexar Orçamento/Projeto, etc.',
        'A permissão de abrir o card vinculado ao evento (pill do código do evento) exige events:read ou events:manage.',
        'As ações de contrato no modal respeitam contracts:read, contracts:manage e contracts:view_all.',
      ],
    },
    {
      id: 'quadro-e-filtros',
      title: 'Kanban, filtros e busca',
      lead:
        'Os filtros do topo controlam busca, participação, produtor e visibilidade de perdidos/ganhos e tarefas atrasadas. Todos alimentam a consulta ao servidor.',
      fields: [
        {
          name: 'Busca',
          type: 'Campo de texto',
          required: 'Não',
          rules:
            'Placeholder “Buscar por código (ex.: L00001 ou 1), evento, cliente ou assessoria...”. Aceita código seco do lead (1 → L00001), nome do evento, cliente, assessoria, etc.',
        },
        {
          name: 'Participação',
          type: 'Grupo de botões (Todos / Meus Leads / Em colab)',
          required: 'Não',
          rules:
            'Define o escopo: Todos (padrão), Meus Leads (somente leads onde você é produtor) ou Em colab (leads em que você é colaborador).',
        },
        {
          name: 'Produtor',
          type: 'Seletor com busca',
          required: 'Não',
          rules:
            'Visível apenas para quem possui crm:view_all. Placeholder “Todos os produtores”, busca “Buscar produtor...”.',
        },
        {
          name: 'Mostrar perdidos',
          type: 'Interruptor (toggle)',
          required: 'Não',
          rules: 'Exibe a coluna Lead Perdido (etapa LOST) com os leads marcados como perdidos.',
        },
        {
          name: 'Mostrar ganhos',
          type: 'Interruptor (toggle)',
          required: 'Não',
          rules: 'Exibe a coluna Ganho (etapa WON) com os leads que viraram evento.',
        },
        {
          name: 'Tarefas atrasadas',
          type: 'Interruptor (toggle destacado em âmbar)',
          required: 'Não',
          rules: 'Filtra somente leads com tarefa em atraso (overdueTasksOnly), destacando o alerta com ícone de atenção.',
        },
      ],
      actions: [
        {
          label: 'Novo Lead',
          location: 'Cabeçalho da página (visível com crm:manage)',
          behavior: 'Abre o diálogo de criação enxuta de lead.',
          conditions: 'Exige crm:manage.',
        },
        {
          label: 'Eventos',
          location: 'Cabeçalho da página (visível com events:read ou events:manage)',
          behavior: 'Navega para /eventos.',
        },
        {
          label: 'Abrir',
          location: 'Rodapé de cada card do Kanban',
          behavior: 'Abre o detalhe do lead (também acessível clicando no card ou via URL ?leadId=).',
        },
        {
          label: 'Atualizar',
          location: 'Banner de erro do carregamento do quadro',
          behavior: 'Tenta carregar o quadro novamente.',
        },
      ],
      bullets: [
        'Cada coluna exibe nome da etapa, quantidade de leads (ou “carregados / total” quando há paginação) e valor total dos leads em moeda; quando não há valor, mostra “Sem valor”.',
        'O carregamento é paginado em blocos de 10 cards por etapa; ao rolar até o fim da coluna, os próximos leads são carregados automaticamente.',
        'Colunas vazias mostram “Nenhum lead nesta etapa.”.',
        'No desktop, arraste o quadro horizontalmente ou use a barra de rolagem superior; no mobile, alterne a etapa pelas pills coloridas.',
      ],
    },
    {
      id: 'cards-e-badges',
      title: 'Cards do Kanban e badges',
      lead:
        'Cada card resume o lead em uma leitura rápida: identificação, cliente, vida útil do evento, contrato, tarefa e produtor.',
      bullets: [
        'Cabeçalho: pill com o código do lead (ex.: L00001) e nome do evento; badge Perdido ou de contrato no canto superior direito.',
        'Cliente: nome do cadastro vinculado; se houver cliente temporário, mostra o nome + “(cadastro pendente)” em âmbar; se o lead veio por assessoria sem cliente, badge “Via Assessoria — Cliente pendente”; senão “Cliente não vinculado”.',
        'Linha da assessoria quando vinculada.',
        'Ciclo de vida: badge de status oficial (ex.: Lead evoluindo) + tags paralelas (Contrato pendente, Equipe pendente, Revisão de eqp.) — não aparecem em cards perdidos.',
        'Badges informativas: Data prevista ou “Data não definida”, valor do último orçamento, “{n} pendência(s)” ou “Contrato pronto”, contrato ativo com número e status, pill do evento vinculado (abre /eventos/:id se houver permissão de eventos).',
        'Sem produtor: badge “Sem produtor”; colaboradores aparecem como badges com iniciais e nome.',
        'Rodapé: nome do produtor, botão Excluir lead (ícone lixeira, somente com records:delete) e botão Abrir.',
      ],
      statuses: [
        {
          label: 'Lead perdido',
          kind: 'Badge de tarefa/card',
          meaning: 'O lead foi marcado como perdido e está isolado na coluna de Perdas.',
          tone: 'rose',
        },
        {
          label: 'Tarefa atrasada',
          kind: 'Badge de tarefa',
          meaning: 'A tarefa da etapa atual está com prazo vencido e pendente.',
          tone: 'rose',
        },
        {
          label: 'Prazo até {data}',
          kind: 'Badge de tarefa',
          meaning: 'Tarefa pendente com prazo futuro exibida em âmbar.',
          tone: 'amber',
        },
        {
          label: 'Etapa concluída — pronto para avançar',
          kind: 'Badge de tarefa',
          meaning: 'A tarefa da etapa foi concluída ou está pronta para avanço automático/manual.',
          tone: 'emerald',
        },
        {
          label: 'Pronto para avançar',
          kind: 'Badge de tarefa',
          meaning: 'A etapa não exige tarefa pendente ou o checklist está satisfeito.',
          tone: 'emerald',
        },
        {
          label: 'Aguardando contrato',
          kind: 'Badge de contrato',
          meaning: 'Lead ganho ainda sem contrato criado no Adm/Financeiro.',
          tone: 'amber',
        },
        {
          label: 'Contrato em elaboração',
          kind: 'Badge de contrato',
          meaning: 'Contrato em rascunho, aguardando aprovação ou cancelado.',
          tone: 'zinc',
        },
        {
          label: 'Contrato pronto',
          kind: 'Badge de contrato',
          meaning: 'Contrato aguardando aprovação ou aprovado aguardando assinatura.',
          tone: 'emerald',
        },
        {
          label: 'Contrato assinado',
          kind: 'Badge de contrato',
          meaning: 'Contrato com PDF assinado registrado (status ASSINADO).',
          tone: 'emerald',
        },
      ],
    },
    {
      id: 'novo-lead',
      title: 'Novo Lead',
      lead:
        'O diálogo Novo Lead (ícone + no cabeçalho) faz uma criação enxuta: o Raio-X completo será feito nas etapas seguintes. Sem produtor, o lead entra em Triagem e só recebe tarefa após atribuição.',
      steps: [
        {
          title: 'Clique em Novo Lead',
          description:
            'Disponível apenas para crm:manage. O diálogo abre com o foco em Nome do evento e o texto “Criação enxuta: o Raio-X completo será feito na próxima etapa. Sem produtor, o lead entra na Triagem.”.',
        },
        {
          title: 'Preencha os dados do evento',
          description:
            'Informe Nome do evento e Tipo do evento (obrigatórios). Opcionalmente escolha Complexidade, Data e hora prevista, Linha do evento, Produtor responsável, Colaboradores (Colab) e Origem do lead.',
        },
        {
          title: 'Defina o cliente',
          description:
            'Escolha uma das formas: Via assessoria sem cliente, Selecionar cliente cadastrado, Dados básicos temporários (nome + telefone/e-mail) ou Cadastrar cliente completo (abre o cadastro PF/PJ com validação de CPF/CNPJ).',
        },
        {
          title: 'Crie o lead',
          description:
            'Clique em Criar Lead. O lead é aberto automaticamente no detalhe e o quadro é atualizado com a mensagem “Lead criado com sucesso.”.',
        },
      ],
      fields: [
        {
          name: 'Nome do evento *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Mínimo de 2 e máximo de 200 caracteres. Placeholder “Ex.: Convenção anual da empresa”.',
        },
        {
          name: 'Tipo do evento *',
          type: 'Seletor',
          required: 'Sim',
          rules: 'Lista os tipos de evento ativos. Erro “Informe o tipo do evento.”.',
        },
        {
          name: 'Complexidade do evento',
          type: 'Seletor',
          required: 'Não',
          rules: 'Padrão “Não informada” + complexidades ativas.',
        },
        {
          name: 'Data e hora prevista',
          type: 'Seletor de data e hora (DateTimePicker)',
          required: 'Não',
          rules: 'Placeholder “Selecione data e hora”. Define expectedEventAt.',
        },
        {
          name: 'Linha do evento',
          type: 'Seletor de opção única (radiogroup)',
          required: 'Não',
          rules:
            'Um lead pode ter no máximo uma linha do evento. Clicar de novo na opção selecionada desmarca. Opções vêm das linhas ativas.',
        },
        {
          name: 'Produtor responsável',
          type: 'Seletor com busca',
          required: 'Não',
          rules:
            'Padrão “Sem produtor (enviar para Triagem / Etapa 0)”. Se o usuário não tem crm:view_all, fica travado no próprio usuário com o aviso correspondente. Com produtor, o lead avança automaticamente da Triagem quando o gatilho da etapa for ON_OWNER_ASSIGNED.',
        },
        {
          name: 'Colaboradores (Colab)',
          type: 'Seletor múltiplo de usuários',
          required: 'Não',
          rules:
            'Adiciona usuários com edição total do lead, tarefas, documentos e contratos. Cada selecionado vira um chip removível.',
        },
        {
          name: 'Origem do lead',
          type: 'Seletor',
          required: 'Não',
          rules: 'Padrão “Não informada” + origens ativas.',
        },
        {
          name: 'Via assessoria sem cliente',
          type: 'Interruptor',
          required: 'Não',
          rules:
            'Quando ligado, exige a Assessoria * no lugar dos dados do cliente. Sem assessoria, erro “Selecione a assessoria quando o lead não possuir dados do cliente.”.',
        },
        {
          name: 'Assessoria *',
          type: 'Seletor de pessoa com busca',
          required: 'Sim quando Via assessoria está ligado',
          rules:
            'Busca pessoas da classificação assessoria por nome, CNPJ ou e-mail. Permite cadastrar nova assessoria (Nova assessoria).',
        },
        {
          name: 'Cliente cadastrado',
          type: 'Seletor de pessoa com busca',
          required: 'Sim no modo Selecionar cliente cadastrado',
          rules:
            'Busca por nome, CPF/CNPJ ou e-mail (classificação cliente). Botão “Cadastrar novo cliente” alterna para o cadastro completo.',
        },
        {
          name: 'Nome do cliente *',
          type: 'Texto (modo temporário)',
          required: 'Sim no modo Dados básicos temporários',
          rules: 'Placeholder “Nome ou empresa”. Obrigatório junto com pelo menos telefone ou e-mail.',
        },
        {
          name: 'Telefone',
          type: 'Texto telefônico (modo temporário)',
          required: 'Telefone ou e-mail',
          rules: 'Placeholder “(11) 99999-9999”. Validado com DDD e 10 ou 11 dígitos quando preenchido.',
        },
        {
          name: 'E-mail',
          type: 'E-mail (modo temporário)',
          required: 'Telefone ou e-mail',
          rules: 'Placeholder “cliente@empresa.com”. Validado quando preenchido.',
        },
      ],
      actions: [
        {
          label: 'Criar Lead',
          location: 'Rodapé do diálogo Novo Lead',
          behavior:
            'Valida os campos, cria o lead e abre o detalhe. Durante o envio o botão mostra “Criando...”.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé do diálogo',
          behavior: 'Fecha o diálogo sem criar o lead.',
        },
        {
          label: 'Abrir cadastro completo / Editar cadastro criado',
          location: 'Cartão de modo Cadastrar cliente completo',
          behavior: 'Abre o formulário de pessoa PF/PJ e retorna a pessoa selecionada ao lead.',
        },
      ],
      commonErrors: [
        {
          question: '“Vincule um cliente cadastrado ou informe nome temporário e telefone/e-mail do cliente.”',
          answer:
            'No modo temporário, preencha o Nome e pelo menos Telefone ou E-mail; ou escolha um cliente já cadastrado.',
        },
        {
          question: '“Selecione a assessoria quando o lead não possuir dados do cliente.”',
          answer: 'Com o interruptor Via assessoria ligado, escolha uma assessoria cadastrada.',
        },
        {
          question: '“Selecione no máximo uma linha do evento.”',
          answer: 'A Linha do evento aceita apenas uma opção; desmarque a atual antes de escolher outra.',
        },
      ],
    },
    {
      id: 'detalhe-lead',
      title: 'Detalhe do lead (modal)',
      lead:
        'O detalhe do lead abre ao clicar no card, no botão Abrir ou por ?leadId=. É um diálogo grande com navegação rápida pelas seções Evento, Comercial, Cliente, Assessoria & Local, Observações e Documentos, além do Histórico e tarefas.',
      paragraphs: [
        'No celular, o modal alterna entre as abas Dados e Histórico / Tarefas. No desktop, o formulário fica na coluna esquerda e o checklist do contrato, botões de atividade e histórico na direita. As alterações são salvas pelo botão Salvar dados do lead e podem disparar avanço automático de etapa.',
        'Lead em Triagem sem produtor mostra o aviso “Lead em Triagem sem produtor” com a orientação de selecionar um produtor responsável para avançar automaticamente para a Etapa 1 (Raio-X do Evento).',
        'Lead já enviado para Ganho fica fechado para edição: o banner “Lead fechado para edição” explica que mudanças futuras devem ser feitas no evento criado, com o botão Abrir evento criado. Lead perdido mostra o cartão “Lead marcado como perdido” com motivo, data, observação e o botão Reabrir lead.',
      ],
      fields: [
        {
          name: 'Nome do evento *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Obrigatório no salvamento do lead. Label “Nome do evento *”.',
        },
        {
          name: 'Tipo do evento',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções “Não informado” + tipos ativos.',
        },
        {
          name: 'Complexidade do evento',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções “Não informada” + complexidades ativas (inclusive a atual se estiver inativa).',
        },
        {
          name: 'Data e hora prevista',
          type: 'Seletor de data e hora',
          required: 'Não',
          rules: 'Placeholder “Selecione data e hora”.',
        },
        {
          name: 'Duração do evento',
          type: 'Dois campos numéricos (Horas e Minutos)',
          required: 'Não',
          rules: 'Campos “Horas” (até 3 dígitos, sufixo h) e “Minutos” (até 2 dígitos, sufixo min), convertidos em eventDurationMinutes.',
        },
        {
          name: 'Linha do evento',
          type: 'Seletor de opção única',
          required: 'Não',
          rules: 'Máximo de uma linha do evento.',
        },
        {
          name: 'Vídeo',
          type: 'Área de texto (Técnica & Atrações)',
          required: 'Não',
          rules: 'Até 5000 caracteres. Placeholder “Ex.: Painel de LED, projeção, telão...”.',
        },
        {
          name: 'PISO LIGHT WAY',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres. Placeholder “Ex.: Metragem, formato, observação...”.',
        },
        {
          name: 'PIXEL LINE',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres. Placeholder “Ex.: Quantidade, posicionamento...”.',
        },
        {
          name: 'DJ / VJ / Banda',
          type: 'Seletor de pessoa PF/PJ ou texto livre',
          required: 'Não',
          rules:
            'Cada campo abre um seletor com busca de cadastros PF/PJ e opção de usar o texto digitado sem vínculo. Exibe badges PF/PJ, Vinculado ou Texto livre, com botão de limpar.',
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
          rules:
            'Máscara de centavos, placeholder “0,00”. Ajuda: “Percepção de valor informada pelo cliente. Não substitui o orçamento oficial aprovado.”.',
        },
        {
          name: 'Produtor responsável',
          type: 'Seletor com busca',
          required: 'Não',
          rules: 'Placeholder “Sem produtor (Triagem)”, busca “Buscar produtor...”. Alterar o produtor pode avançar a etapa automaticamente.',
        },
        {
          name: 'Colaboradores (Colab)',
          type: 'Seletor múltiplo de usuários',
          required: 'Não',
          rules: 'Ajuda: “Colaboradores podem editar este lead, tarefas, documentos e contratos.”.',
        },
        {
          name: 'Cliente pendente via assessoria',
          type: 'Interruptor',
          required: 'Não',
          rules: 'Marca que a assessoria ainda não enviou os dados do cliente; exibe o seletor de assessoria.',
        },
        {
          name: 'Contrato como *',
          type: 'Botões PF / PJ',
          required: 'Sim quando o cliente é PF e PJ ao mesmo tempo',
          rules:
            'Escolha explícita do tipo de contrato (Pessoa Física ou Pessoa Jurídica). O checklist de contrato considera essa escolha.',
        },
        {
          name: 'Observações importantes',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres. Placeholder “Observações sobre o lead...”.',
        },
      ],
      actions: [
        {
          label: 'Salvar dados do lead',
          location: 'Rodapé do modal de detalhe',
          behavior:
            'Valida e salva todos os campos do formulário. Se a ação corresponder ao gatilho da etapa, o lead avança automaticamente e o aviso informa a nova etapa. Botão “Salvando...” durante o envio.',
        },
        {
          label: 'Fechar',
          location: 'Rodapé do modal',
          behavior: 'Fecha o detalhe do lead.',
        },
        {
          label: 'Lead Perdido',
          location: 'Cabeçalho do modal (quando o lead não está perdido e há permissão de edição)',
          behavior: 'Abre o diálogo Marcar Lead como Perdido.',
        },
        {
          label: 'Excluir lead',
          location: 'Cabeçalho do modal (somente com records:delete)',
          behavior:
            'Abre a confirmação de exclusão permanente com código L00001, nome e cliente; grava snapshot na Auditoria.',
        },
        {
          label: 'Reabrir lead',
          location: 'Cartão Lead marcado como perdido',
          behavior: 'Reabre o lead (volta à etapa anterior ou primeira etapa ativa) e pode avançar automaticamente conforme o gatilho.',
        },
        {
          label: 'Abrir evento criado',
          location: 'Banner Lead fechado para edição',
          behavior: 'Navega para o evento gerado em /eventos/:id.',
        },
        {
          label: 'Ver em Adm/Financeiro',
          location: 'Cartão Lead Ganho',
          behavior: 'Abre /adm-financeiro?tab=contratos para acompanhar o contrato.',
        },
        {
          label: 'Baixar PDF Assinado',
          location: 'Cartão Lead Ganho',
          behavior: 'Baixa o PDF assinado do contrato quando disponível e o usuário tem acesso.',
        },
        {
          label: 'Ir para Adm/Financeiro',
          location: 'Cartão Lead Ganho sem contrato',
          behavior: 'Abre o Adm/Financeiro para criar o contrato a partir do lead.',
        },
        {
          label: 'Completar e criar cadastro do cliente',
          location: 'Caixa Cliente com cadastro temporário',
          behavior: 'Abre o cadastro completo de pessoa pré-preenchido com os dados temporários.',
        },
        {
          label: 'Vincular cliente já cadastrado',
          location: 'Caixa Cliente com cadastro temporário',
          behavior: 'Abre o diálogo para buscar e substituir o cliente temporário por um cadastro existente.',
        },
        {
          label: 'Editar cadastro do cliente',
          location: 'Seção Cliente',
          behavior: 'Abre o cadastro do cliente vinculado para edição.',
        },
        {
          label: 'Novo Cliente / Nova Assessoria',
          location: 'Seções Cliente e Assessoria',
          behavior: 'Abre o formulário de pessoa com a classificação sugerida e vincula ao lead ao salvar.',
        },
        {
          label: 'Novo Local',
          location: 'Seção Local do evento',
          behavior: 'Abre o cadastro de local e vincula ao lead ao salvar.',
        },
      ],
      commonErrors: [
        {
          question: 'O formulário está desabilitado',
          answer:
            'O lead está fechado para edição (Ganho) ou o seu perfil não tem crm:manage e não é colaborador do lead. Verifique o banner de bloqueio e o cadeado nos campos.',
        },
        {
          question: '“Checklist pendente para enviar ao Ganho”',
          answer:
            'O botão Enviar para ganho só libera quando todos os itens do checklist de contrato estiverem satisfeitos. A mensagem lista os itens faltantes.',
        },
        {
          question: '“Escreva uma observação/feedback antes de concluir esta tarefa.”',
          answer: 'Algumas etapas exigem observação na tarefa (requireObservation). Preencha o campo de retorno antes de clicar em Concluir tarefa.',
        },
      ],
    },
    {
      id: 'checklist-documentos',
      title: 'Checklist do contrato, Orçamentos e Projetos',
      lead:
        'A coluna direita do detalhe mostra o checklist de contrato calculado no backend (contractReadiness) e dois gerenciadores de documentos versionados: Orçamentos (BUDGET) e Projetos (PROJECT).',
      paragraphs: [
        'O checklist considera dados PF/PJ, escolha explícita de tipo de contrato, dados do evento, orçamento aprovado e projeto anexado. Para PJ são exigidos Nome completo e CPF do Representante Legal. O botão Enviar para ganho só é exibido quando o lead está em etapa de fechamento e pode ser marcado como ganho.',
        'Cada envio de documento cria uma nova versão (Version 01, 02...). O valor do orçamento é obrigatório no upload de BUDGET e, ao aprovar o orçamento vigente, o valor estimado do lead (estimatedValueCents) é atualizado. Só pode existir um documento aprovado por tipo/lead.',
        'O acesso ao PDF é autenticado por blob (rota privada com verificação de permissão no lead); o arquivo fica no servidor em pasta privada e nunca é exposto como link público.',
      ],
      fields: [
        {
          name: 'Arquivo PDF *',
          type: 'Campo de arquivo (accept .pdf)',
          required: 'Sim',
          rules: 'Somente PDF até 20 MB, validado por MIME e assinatura %PDF-. PDFs de orçamento/projeto ficam em pasta privada do lead.',
        },
        {
          name: 'Valor do contrato (R$) *',
          type: 'Campo monetário (R$)',
          required: 'Sim para Orçamento',
          rules: 'Obrigatório apenas no upload de Orçamento (BUDGET). Deve ser maior que zero. Placeholder “0,00”.',
        },
        {
          name: 'Observação',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres. Placeholder “Escopo, condições, contrapropostas...”.',
        },
        {
          name: 'Observação / feedback (tarefa)',
          type: 'Área de texto',
          required: 'Conforme etapa',
          rules:
            'Até 10000 caracteres. Obrigatória quando a tarefa exige observação; placeholder “Registre o retorno do cliente, objeções, alinhamentos...”.',
        },
        {
          name: 'Título * (atividade)',
          type: 'Texto',
          required: 'Sim',
          rules: 'Mínimo de 2 caracteres. Usado em Nova anotação e Novo follow-up.',
        },
        {
          name: 'Prazo * (follow-up)',
          type: 'Seletor de data e hora',
          required: 'Sim para follow-up',
          rules: 'Obrigatório em USER_TASK. Anotações (NOTE) não possuem prazo.',
        },
      ],
      actions: [
        {
          label: 'Anexar Orçamento / Anexar Projeto',
          location: 'Cabeçalho dos cartões Orçamentos e Projetos',
          behavior:
            'Abre o diálogo de upload de nova versão em PDF. Cada envio gera nova versão e pode disparar avanço automático (ON_BUDGET_UPLOAD / ON_BUDGET_APPROVED).',
          conditions: 'Exige permissão de edição no lead (crm:manage ou colaborador).',
        },
        {
          label: 'Aprovar',
          location: 'Item da versão ainda não aprovada',
          behavior:
            'Marca a versão como aprovada, atualiza o valor estimado do lead (para orçamento) e pode avançar automaticamente a etapa.',
          conditions: 'Exige permissão de edição no lead e versão ainda não aprovada.',
        },
        {
          label: 'Visualizar versão {n}',
          location: 'Ícone de olho no item do documento',
          behavior: 'Abre o PDF em nova aba via blob autenticado.',
        },
        {
          label: 'Excluir versão {n}',
          location: 'Ícone de lixeira no item do documento',
          behavior: 'Abre a confirmação “Excluir documento” e remove o arquivo do servidor.',
        },
        {
          label: 'Criar Registro',
          location: 'Coluna direita do detalhe',
          behavior: 'Abre o formulário de Nova anotação (NOTE), sem prazo.',
        },
        {
          label: 'Criar Follow-up',
          location: 'Coluna direita do detalhe',
          behavior: 'Abre o formulário de Novo follow-up (USER_TASK), com Prazo obrigatório.',
        },
        {
          label: 'Concluir tarefa',
          location: 'Cartão de tarefa aberta no Histórico e tarefas',
          behavior:
            'Conclui a atividade (exige observação quando configurado) e pode avançar automaticamente a etapa; o cartão concluído mostra data, autor e observação.',
        },
        {
          label: 'Salvar',
          location: 'Formulário de anotação/follow-up',
          behavior: 'Salva a atividade e atualiza o histórico com a mensagem “Anotação registrada.” ou “Follow-up criado.”.',
        },
      ],
      steps: [
        {
          title: 'Anexe o orçamento',
          description:
            'Em Orçamentos, clique em Anexar Orçamento, escolha o PDF, informe o Valor do contrato (R$) e observação opcional, e clique em Enviar versão.',
        },
        {
          title: 'Aprove o orçamento',
          description:
            'Clique em Aprovar na versão desejada. O orçamento aprovado atualiza o valor estimado do lead e libera a trava de orçamento aprovado da etapa.',
        },
        {
          title: 'Conclua a tarefa da etapa',
          description:
            'No cartão de tarefa, registre a observação quando exigida e clique em Concluir tarefa. O sistema pode avançar a etapa automaticamente.',
        },
        {
          title: 'Anexe o projeto de venda',
          description:
            'Em Projetos, anexe o PDF de projeto de venda. O checklist do contrato considera o projeto anexado.',
        },
        {
          title: 'Crie follow-ups e anotações',
          description:
            'Use Criar Follow-up para tarefas com prazo e Criar Registro para anotações sem prazo. Ambos aparecem no Histórico e tarefas.',
        },
      ],
      commonErrors: [
        {
          question: '“Selecione um arquivo PDF válido.”',
          answer: 'O arquivo precisa ter extensão .pdf e assinatura de PDF. Reexporte o documento e tente novamente.',
        },
        {
          question: '“Informe o valor do contrato.”',
          answer: 'No upload de Orçamento o valor é obrigatório e deve ser maior que zero.',
        },
        {
          question: 'A etapa não avançou depois do upload',
          answer:
            'Confira em Configurações → CRM / Kanban qual é o gatilho de avanço da etapa (por exemplo, ON_BUDGET_APPROVED exige aprovar o orçamento; MANUAL_COMPLETE exige concluir a tarefa).',
        },
      ],
    },
    {
      id: 'ganho-perda',
      title: 'Ganho, Perda e Reabertura',
      lead:
        'Ganho e Perda são movimentos protegidos no backend. O Ganho fecha o lead e cria o evento; a Perda isola o lead na coluna de Perdas e pode ser desfeita com Reabrir lead.',
      steps: [
        {
          title: 'Conclua o checklist do contrato',
          description:
            'O cartão Checklist do contrato concluído exibe a badge Pronto para Ganho e o botão Enviar para ganho quando o lead está em CLOSING e todos os itens estão satisfeitos.',
        },
        {
          title: 'Confirme o Ganho',
          description:
            'Clique em Enviar para ganho. O diálogo “Enviar lead para Ganho?” avisa que o lead ficará fechado para edição e um novo Evento será criado automaticamente. Clique em Confirmar e enviar para Ganho.',
        },
        {
          title: 'Acompanhe o evento criado',
          description:
            'O sistema exibe “Lead enviado para Ganho e fechado para edição. Evento criado com sucesso.”, o banner Lead fechado para edição mostra o código do evento e o botão Abrir evento criado, e o card passa a exibir a badge de contrato.',
        },
        {
          title: 'Marque um lead como Perdido',
          description:
            'No detalhe, clique em Lead Perdido, escolha o Motivo da perda (obrigatório na interface), preencha a Observação opcional e clique em Marcar como Perdido. O lead vai para a coluna de Perdas (visível com Mostrar perdidos).',
        },
        {
          title: 'Reabra um lead perdido',
          description:
            'No detalhe do lead perdido, clique em Reabrir lead. O lead retorna à etapa anterior (ou primeira etapa ativa) e pode avançar automaticamente conforme o gatilho.',
        },
      ],
      statuses: [
        {
          label: 'Pronto para Ganho',
          kind: 'Checklist do contrato',
          meaning: 'Todos os itens obrigatórios do checklist estão satisfeitos e o lead pode ser enviado para Ganho.',
          tone: 'emerald',
        },
        {
          label: 'Pendente',
          kind: 'Checklist do contrato',
          meaning: 'Há itens obrigatórios em aberto; a lista mostra cada item com check verde ou X vermelho.',
          tone: 'amber',
        },
        {
          label: 'Perdido',
          kind: 'Status do lead',
          meaning: 'Lead marcado como perdido; fica isolado na coluna de Perdas e não exibe ciclo de vida ativo.',
          tone: 'rose',
        },
        {
          label: 'Ganho',
          kind: 'Status do lead',
          meaning: 'Lead concluído com sucesso; evento criado automaticamente e lead fechado para edição.',
          tone: 'emerald',
        },
      ],
      commonErrors: [
        {
          question: '“Informe o motivo da perda” / “Selecione o motivo da perda.”',
          answer: 'Escolha um Motivo da perda na lista antes de confirmar. A API também valida os motivos cadastrados.',
        },
        {
          question: 'O botão Enviar para ganho não aparece',
          answer:
            'Ele só aparece em lead editável na etapa de fechamento (stageKind CLOSING) com canMarkAsWon e checklist completo. Verifique a etapa atual e as pendências do checklist.',
        },
        {
          question: '“Você não possui acesso ao contrato deste lead.”',
          answer: 'O seu perfil não tem permissão de contratos ou de ver todos os contratos. Solicite acesso ao administrador.',
        },
      ],
    },
  ],
};
