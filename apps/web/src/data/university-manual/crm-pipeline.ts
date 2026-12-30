import type { ManualModule } from './types';

export const moduleCrmPipeline: ManualModule = {
  slug: 'crm-pipeline',
  order: 5,
  group: 'Comercial e Planejamento',
  title: 'CRM / Pipeline',
  shortTitle: 'CRM / Pipeline',
  description:
    'Quadro comercial do Portal ONE: colunas configuráveis, criação rápida de leads, Raio-X do evento, orçamentos e projetos com versões, tarefas com avanço automático, lista de conferência do contrato, Ganho e Perda isolada.',
  icon: 'kanban',
  accent: 'violet',
  estimatedMinutes: 16,
  lastUpdated: '2026-12-29',
  whereToFind: [
    'Menu lateral → CRM / Pipeline',
    'Menu lateral → CRM / Pipeline → botão Eventos (abre a lista de Eventos)',
    'No lead ganho, botão Ver em Adm/Financeiro (abre o contrato no Adm/Financeiro)',
  ],
  whoCanAccess: [
    'Equipe Comercial, produtores, colaboradores do lead e gestores',
    'Cada pessoa vê os leads conforme o seu perfil: próprios, em colaboração ou todos',
    'A exclusão permanente de leads só aparece para quem recebeu essa permissão do administrador',
  ],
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
    'contrato',
    'tarefa atrasada',
    'clientes',
    'assessoria',
    'acompanhamento',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral do CRM / Pipeline',
      lead:
        'A tela CRM / Pipeline mostra o quadro comercial do Portal ONE com o subtítulo COMERCIAL & FUNIL e a descrição “Kanban comercial com avanço automático, Colab, lista de conferência de fechamento e acompanhamento de contrato.”.',
      paragraphs: [
        'As colunas do quadro são as etapas ativas cadastradas em Configurações → CRM / Kanban, organizadas por ordem e nome. A coluna de leads perdidos só aparece quando você liga o botão Mostrar perdidos. A coluna Ganho só aparece quando você liga o botão Mostrar ganhos.',
        'Você não arrasta os cartões entre colunas. O lead avança automaticamente quando alguém conclui a ação configurada para a etapa, como atribuir um produtor, anexar um orçamento, aprovar um orçamento ou concluir a tarefa da etapa. O quadro é atualizado na hora, sem recarregar a página.',
        'No computador, as colunas ficam lado a lado e têm rolagem horizontal própria (pela barra de rolagem ou arrastando com o mouse). No celular e em tablets, as etapas viram abas em formato de etiquetas e o conteúdo aparece em uma coluna só.',
      ],
      images: [
        {
          id: 'crm-quadro',
          file: 'crm-pipeline.png',
          alt: 'Quadro do CRM com colunas de etapas, cartões de leads e filtros no topo.',
          caption:
            'CRM / Pipeline no computador: colunas coloridas por etapa, com contador e valor total; cartões de lead com código L00001, cliente, andamento, contrato, tarefa e botão Abrir. Acima ficam a busca, a participação, o produtor e os botões de ligar/desligar.',
          viewport: 'computador',
        },
        {
          id: 'crm-lead-detalhe',
          file: 'crm-lead-detail.png',
          alt: 'Janela de detalhe do lead com dados do evento, lista de conferência do contrato, documentos e histórico.',
          caption:
            'Detalhe do lead: na coluna da esquerda ficam os dados do evento, Técnica e Atrações, Comercial e Equipe, cliente, assessoria, local, observações e documentos; na coluna da direita ficam a lista de conferência do contrato e o Histórico e tarefas.',
          viewport: 'janela',
        },
      ],
      callout: {
        title: 'Quem pode editar',
        body:
          'Para editar um lead é preciso ter permissão de gerenciamento do CRM ou ser colaborador daquele lead. Os colaboradores podem editar o lead, as tarefas, os documentos e o contrato vinculado mesmo sem permissão geral de gerenciamento do CRM.',
        tone: 'violet',
      },
    },
    {
      id: 'permissoes',
      title: 'Quem pode ver e fazer no CRM',
      lead:
        'O CRM combina o acesso do seu perfil com o que você pode fazer em cada lead. Cada cartão mostra se você pode editar, abrir o evento vinculado, ver o contrato e outras ações.',
      statuses: [
        {
          label: 'Pode consultar o CRM',
          kind: 'Acesso',
          meaning: 'Permite abrir o CRM e ver os leads conforme o escopo liberado para o seu perfil.',
          tone: 'sky',
        },
        {
          label: 'Pode gerenciar o CRM',
          kind: 'Acesso',
          meaning:
            'Permite criar leads, editar dados, anexar, aprovar e excluir documentos, concluir tarefas, marcar perda e enviar para Ganho quando o lead estiver pronto.',
          tone: 'emerald',
        },
        {
          label: 'Vê todos os leads',
          kind: 'Acesso',
          meaning:
            'Permite ver os leads de todas as pessoas, filtrar por produtor e criar leads para outras pessoas.',
          tone: 'violet',
        },
        {
          label: 'Pode excluir leads',
          kind: 'Acesso especial',
          meaning:
            'Mostra o botão Excluir lead e permite apagar o lead de vez. Sem essa permissão, o botão não aparece e a exclusão não é permitida.',
          tone: 'rose',
        },
      ],
      bullets: [
        'Quem não pode ver todos os leads não vê o filtro de produtor e, ao criar um lead, fica como produtor responsável por ele.',
        'Quem não tem permissão para gerenciar o CRM só edita leads em que foi incluído como colaborador. Os botões Novo Lead e Anexar Orçamento ou Projeto não aparecem para essa pessoa.',
        'Para abrir o evento vinculado no cartão (pelo código do evento), é preciso ter acesso a Eventos.',
        'As ações de contrato dentro da janela do lead dependem do acesso a Contratos.',
      ],
    },
    {
      id: 'quadro-e-filtros',
      title: 'Quadro, filtros e busca',
      lead:
        'Os filtros do topo controlam a busca, a participação, o produtor, os leads perdidos ou ganhos e as tarefas atrasadas. Todos eles são aplicados na hora de montar o quadro.',
      fields: [
        {
          name: 'Busca',
          type: 'Campo de texto',
          required: 'Não',
          rules:
            'O texto de exemplo é “Buscar por código (ex.: L00001 ou 1), evento, cliente ou assessoria...”. Aceita o código completo, apenas o número do lead, o nome do evento, o cliente, a assessoria e outros dados do cartão.',
        },
        {
          name: 'Participação',
          type: 'Botões Todos, Meus Leads e Em colab',
          required: 'Não',
          rules:
            'Define o escopo: Todos (padrão), Meus Leads (somente onde você é produtor) ou Em colab (leads em que você é colaborador).',
        },
        {
          name: 'Produtor',
          type: 'Campo de escolha com busca',
          required: 'Não',
          rules:
            'Aparece apenas para quem pode ver todos os leads. O texto de exemplo é “Todos os produtores” e a busca mostra “Buscar produtor...”.',
        },
        {
          name: 'Mostrar perdidos',
          type: 'Botão de ligar/desligar',
          required: 'Não',
          rules: 'Mostra a coluna Lead Perdido com os leads marcados como perdidos.',
        },
        {
          name: 'Mostrar ganhos',
          type: 'Botão de ligar/desligar',
          required: 'Não',
          rules: 'Mostra a coluna Ganho com os leads que já viraram evento.',
        },
        {
          name: 'Tarefas atrasadas',
          type: 'Botão de ligar/desligar destacado em âmbar',
          required: 'Não',
          rules: 'Mostra somente os leads com tarefa em atraso e destaca o filtro com um ícone de atenção.',
        },
      ],
      actions: [
        {
          label: 'Novo Lead',
          location: 'Cabeçalho da página (para quem pode gerenciar o CRM)',
          behavior: 'Abre a janela de criação rápida de lead.',
          conditions: 'Aparece para quem tem permissão para gerenciar o CRM.',
        },
        {
          label: 'Eventos',
          location: 'Cabeçalho da página (para quem tem acesso a Eventos)',
          behavior: 'Abre a lista de Eventos.',
        },
        {
          label: 'Abrir',
          location: 'Rodapé de cada cartão do quadro',
          behavior: 'Abre o detalhe do lead. Também é possível abrir clicando no cartão.',
        },
        {
          label: 'Atualizar',
          location: 'Aviso de erro ao carregar o quadro',
          behavior: 'Tenta carregar o quadro novamente.',
        },
      ],
      bullets: [
        'Cada coluna mostra o nome da etapa, a quantidade de leads (ou “carregados / total” quando há mais leads para carregar) e o valor total em reais. Quando não há valor, aparece “Sem valor”.',
        'Os leads são carregados em grupos de 10 cartões por etapa. Ao rolar até o fim da coluna, os próximos cartões aparecem automaticamente.',
        'Colunas sem leads mostram “Nenhum lead nesta etapa.”.',
        'No computador, arraste o quadro para os lados ou use a barra de rolagem de cima. No celular, troque de etapa pelas abas coloridas.',
      ],
    },
    {
      id: 'cartoes-e-etiquetas',
      title: 'Cartões do Kanban e etiquetas',
      lead: 'Cada cartão resume o lead para você entender rápido quem é o cliente, em que ponto o evento está, como está o contrato e qual é a próxima tarefa.',
      bullets: [
        'Cabeçalho: etiqueta com o código do lead (ex.: L00001) e nome do evento. No canto superior direito aparece a etiqueta Perdido ou de contrato.',
        'Cliente: nome do cadastro vinculado. Se for cliente temporário, mostra o nome e “(cadastro pendente)” em âmbar. Se o lead veio por assessoria sem cliente, mostra “Via Assessoria — Cliente pendente”. Sem cliente, mostra “Cliente não vinculado”.',
        'Quando existe uma assessoria vinculada, o nome dela aparece em uma linha própria.',
        'Andamento e avisos: cartões de Lead ainda não convertido mostram apenas “Lead evoluindo”, sem avisos paralelos. Depois que o Lead vira Evento, o cartão passa a mostrar o andamento do evento vinculado e os avisos paralelos aplicáveis (Contrato pendente, Equipe pendente e Revisão de eqp.). Esses avisos não aparecem em cartões de leads perdidos.',
        'Outras etiquetas: Data prevista ou “Data não definida”, valor do último orçamento, “1 pendência” ou “Contrato pronto”, contrato ativo com número e status, e o código do evento vinculado (abre o evento para quem tem acesso a Eventos).',
        'Sem produtor: aparece a etiqueta “Sem produtor”. Os colaboradores aparecem com as iniciais e o nome.',
        'Rodapé: nome do produtor, botão Excluir lead (ícone de lixeira, apenas para quem tem permissão de exclusão permanente) e botão Abrir.',
      ],
      statuses: [
        {
          label: 'Lead perdido',
          kind: 'Etiqueta do cartão',
          meaning: 'O lead foi marcado como perdido e fica separado na coluna de Perdas.',
          tone: 'rose',
        },
        {
          label: 'Tarefa atrasada',
          kind: 'Etiqueta de tarefa',
          meaning: 'A tarefa da etapa atual está com o prazo vencido e ainda não foi concluída.',
          tone: 'rose',
        },
        {
          label: 'Prazo até 25/12/2026',
          kind: 'Etiqueta de tarefa',
          meaning: 'Tarefa pendente com prazo no futuro, mostrada em âmbar.',
          tone: 'amber',
        },
        {
          label: 'Etapa concluída — pronto para avançar',
          kind: 'Etiqueta de tarefa',
          meaning: 'A tarefa da etapa foi concluída ou o lead está pronto para avançar sozinho ou manualmente.',
          tone: 'emerald',
        },
        {
          label: 'Pronto para avançar',
          kind: 'Etiqueta de tarefa',
          meaning: 'A etapa não tem tarefa pendente ou a lista de conferência está completa.',
          tone: 'emerald',
        },
        {
          label: 'Aguardando contrato',
          kind: 'Etiqueta de contrato',
          meaning: 'O lead foi ganho, mas ainda não tem contrato criado no Adm/Financeiro.',
          tone: 'amber',
        },
        {
          label: 'Contrato em elaboração',
          kind: 'Etiqueta de contrato',
          meaning: 'O contrato está em rascunho, aguardando aprovação ou cancelado.',
          tone: 'zinc',
        },
        {
          label: 'Contrato pronto',
          kind: 'Etiqueta de contrato',
          meaning: 'O contrato está aguardando aprovação ou já foi aprovado e aguarda assinatura.',
          tone: 'emerald',
        },
        {
          label: 'Contrato assinado',
          kind: 'Etiqueta de contrato',
          meaning: 'O contrato já tem o PDF assinado registrado.',
          tone: 'emerald',
        },
      ],
    },
    {
      id: 'novo-lead',
      title: 'Novo Lead',
      lead:
        'A janela Novo Lead, aberta pelo botão + no cabeçalho, faz uma criação rápida. O Raio-X completo do evento será feito nas etapas seguintes. Se você não escolher um produtor, o lead entra em Triagem e só recebe tarefa depois que um produtor for atribuído.',
      steps: [
        {
          title: 'Clique em Novo Lead',
          description:
            'Aparece para quem pode gerenciar o CRM. A janela abre com o foco em Nome do evento e o texto “Criação enxuta: o Raio-X completo será feito na próxima etapa. Sem produtor, o lead entra na Triagem.”.',
        },
        {
          title: 'Preencha os dados do evento',
          description:
            'Informe Nome do evento e Tipo do evento (obrigatórios). Se quiser, escolha Complexidade, Data e hora prevista, Linha do evento, Produtor responsável, Colaboradores (Colab) e Origem do lead.',
        },
        {
          title: 'Defina o cliente',
          description:
            'Escolha uma das opções: Via assessoria sem cliente, Selecionar cliente cadastrado, Dados básicos temporários (nome e telefone ou e-mail) ou Cadastrar cliente completo (abre o cadastro de pessoa física ou jurídica com validação de CPF e CNPJ).',
        },
        {
          title: 'Crie o lead',
          description:
            'Clique em Criar Lead. O lead aberto aparece no detalhe e o quadro é atualizado com a mensagem “Lead criado com sucesso.”.',
        },
      ],
      fields: [
        {
          name: 'Nome do evento *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Mínimo de 2 e máximo de 200 caracteres. O texto de exemplo é “Ex.: Convenção anual da empresa”.',
        },
        {
          name: 'Tipo do evento *',
          type: 'Campo de escolha',
          required: 'Sim',
          rules: 'Lista os tipos de evento ativos. Se ficar vazio, aparece “Informe o tipo do evento.”.',
        },
        {
          name: 'Complexidade do evento',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Começa como “Não informada” e mostra as complexidades ativas.',
        },
        {
          name: 'Data e hora prevista',
          type: 'Calendário de data e hora',
          required: 'Não',
          rules: 'O texto de exemplo é “Selecione data e hora”. Guarda a data prevista para o evento.',
        },
        {
          name: 'Linha do evento',
          type: 'Campo de escolha de uma opção',
          required: 'Não',
          rules:
            'Um lead pode ter no máximo uma linha do evento. Clicar de novo na opção marcada desmarca. As opções vêm das linhas ativas.',
        },
        {
          name: 'Produtor responsável',
          type: 'Campo de escolha com busca',
          required: 'Não',
          rules:
            'Começa como “Sem produtor (enviar para Triagem / Etapa 0)”. Quem não pode ver todos os leads fica travado no próprio nome. Quando há produtor, o lead avança sozinho da Triagem para a próxima etapa.',
        },
        {
          name: 'Colaboradores (Colab)',
          type: 'Campo de escolha de várias pessoas',
          required: 'Não',
          rules:
            'Inclui pessoas que podem editar o lead, as tarefas, os documentos e os contratos. Cada pessoa escolhida aparece como uma etiqueta que pode ser removida.',
        },
        {
          name: 'Origem do lead',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Começa como “Não informada” e mostra as origens ativas.',
        },
        {
          name: 'Via assessoria sem cliente',
          type: 'Botão de ligar/desligar',
          required: 'Não',
          rules:
            'Quando ligado, pede o campo Assessoria no lugar dos dados do cliente. Sem assessoria, aparece “Selecione a assessoria quando o lead não possuir dados do cliente.”.',
        },
        {
          name: 'Assessoria *',
          type: 'Campo de escolha de pessoa com busca',
          required: 'Sim quando Via assessoria está ligado',
          rules: 'Busca pessoas cadastradas como assessoria por nome, CNPJ ou e-mail. Também permite cadastrar uma nova assessoria.',
        },
        {
          name: 'Cliente cadastrado',
          type: 'Campo de escolha de pessoa com busca',
          required: 'Sim no modo Selecionar cliente cadastrado',
          rules:
            'Busca por nome, CPF, CNPJ ou e-mail entre os clientes cadastrados. O botão “Cadastrar novo cliente” muda para o cadastro completo.',
        },
        {
          name: 'Nome do cliente *',
          type: 'Texto (modo temporário)',
          required: 'Sim no modo Dados básicos temporários',
          rules: 'O texto de exemplo é “Nome ou empresa”. Precisa ser preenchido junto com pelo menos telefone ou e-mail.',
        },
        {
          name: 'Telefone',
          type: 'Campo de telefone (modo temporário)',
          required: 'Telefone ou e-mail',
          rules: 'O texto de exemplo é “(11) 99999-9999”. Quando preenchido, precisa ter DDD e 10 ou 11 números.',
        },
        {
          name: 'E-mail',
          type: 'Campo de e-mail (modo temporário)',
          required: 'Telefone ou e-mail',
          rules: 'O texto de exemplo é “cliente@empresa.com”. Quando preenchido, precisa ser um e-mail válido.',
        },
      ],
      actions: [
        {
          label: 'Criar Lead',
          location: 'Rodapé da janela Novo Lead',
          behavior: 'Confere os campos, cria o lead e abre o detalhe. Durante o envio, o botão mostra “Criando...”.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé da janela',
          behavior: 'Fecha a janela sem criar o lead.',
        },
        {
          label: 'Abrir cadastro completo / Editar cadastro criado',
          location: 'Cartão do modo Cadastrar cliente completo',
          behavior: 'Abre o cadastro de pessoa física ou jurídica e devolve a pessoa escolhida para o lead.',
        },
      ],
      commonErrors: [
        {
          question: '“Vincule um cliente cadastrado ou informe nome temporário e telefone/e-mail do cliente.”',
          answer: 'No modo temporário, preencha o Nome e pelo menos Telefone ou E-mail. Ou escolha um cliente já cadastrado.',
        },
        {
          question: '“Selecione a assessoria quando o lead não possuir dados do cliente.”',
          answer: 'Com o botão Via assessoria ligado, escolha uma assessoria cadastrada.',
        },
        {
          question: '“Selecione no máximo uma linha do evento.”',
          answer: 'A Linha do evento aceita apenas uma opção. Desmarque a atual antes de escolher outra.',
        },
      ],
    },
    {
      id: 'detalhe-lead',
      title: 'Detalhe do lead (janela)',
      lead:
        'O detalhe do lead abre quando você clica no cartão ou no botão Abrir. É uma janela grande com atalhos para as seções Evento, Comercial, Cliente, Assessoria e Local, Observações e Documentos, além do Histórico e tarefas.',
      paragraphs: [
        'No celular, a janela alterna entre as abas Dados e Histórico / Tarefas. No computador, o formulário fica na coluna da esquerda e a lista de conferência do contrato, os botões de atividade e o histórico ficam na direita. As mudanças são salvas pelo botão Salvar dados do lead e podem avançar a etapa sozinhas.',
        'Um lead em Triagem sem produtor mostra o aviso “Lead em Triagem sem produtor”, orientando você a escolher um produtor responsável para avançar para a etapa Raio-X do Evento.',
        'Um lead já enviado para Ganho fica fechado para edição. O aviso “Lead fechado para edição” explica que as mudanças futuras devem ser feitas no evento criado e mostra o botão Abrir evento criado. Um lead perdido mostra o cartão “Lead marcado como perdido” com motivo, data, observação e o botão Reabrir lead.',
      ],
      fields: [
        {
          name: 'Nome do evento *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Obrigatório para salvar o lead.',
        },
        {
          name: 'Tipo do evento',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções “Não informado” e os tipos ativos.',
        },
        {
          name: 'Complexidade do evento',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções “Não informada” e as complexidades ativas, inclusive a atual se estiver inativa.',
        },
        {
          name: 'Data e hora prevista',
          type: 'Calendário de data e hora',
          required: 'Não',
          rules: 'O texto de exemplo é “Selecione data e hora”.',
        },
        {
          name: 'Duração do evento',
          type: 'Dois campos numéricos (Horas e Minutos)',
          required: 'Não',
          rules: 'Os campos “Horas” (até 3 números, com a letra h) e “Minutos” (até 2 números, com min) formam a duração total do evento.',
        },
        {
          name: 'Linha do evento',
          type: 'Campo de escolha de uma opção',
          required: 'Não',
          rules: 'Aceita no máximo uma linha do evento.',
        },
        {
          name: 'Vídeo',
          type: 'Área de texto em Técnica e Atrações',
          required: 'Não',
          rules: 'Até 5000 caracteres. O texto de exemplo é “Ex.: Painel de LED, projeção, telão...”.',
        },
        {
          name: 'PISO LIGHT WAY',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres. O texto de exemplo é “Ex.: Metragem, formato, observação...”.',
        },
        {
          name: 'PIXEL LINE',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres. O texto de exemplo é “Ex.: Quantidade, posicionamento...”.',
        },
        {
          name: 'DJ / VJ / Banda',
          type: 'Campo de escolha de pessoa física ou jurídica, ou texto livre',
          required: 'Não',
          rules:
            'Cada campo abre uma busca de cadastros de pessoa física ou jurídica e também aceita o texto digitado sem vínculo. Mostra as etiquetas PF, PJ, Vinculado ou Texto livre, com botão para limpar.',
        },
        {
          name: 'Origem do lead',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções “Não informada” e as origens ativas.',
        },
        {
          name: 'Valor previsto pelo cliente',
          type: 'Campo de dinheiro (R$)',
          required: 'Não',
          rules:
            'Aceita centavos e mostra o valor no formato brasileiro. O texto de ajuda é “Percepção de valor informada pelo cliente. Não substitui o orçamento oficial aprovado.”.',
        },
        {
          name: 'Produtor responsável',
          type: 'Campo de escolha com busca',
          required: 'Não',
          rules: 'O texto de exemplo é “Sem produtor (Triagem)” e a busca mostra “Buscar produtor...”. Mudar o produtor pode avançar a etapa automaticamente.',
        },
        {
          name: 'Colaboradores (Colab)',
          type: 'Campo de escolha de várias pessoas',
          required: 'Não',
          rules: 'O texto de ajuda é “Colaboradores podem editar este lead, tarefas, documentos e contratos.”.',
        },
        {
          name: 'Cliente pendente via assessoria',
          type: 'Botão de ligar/desligar',
          required: 'Não',
          rules: 'Marca que a assessoria ainda não enviou os dados do cliente e mostra o campo de assessoria.',
        },
        {
          name: 'Contrato como *',
          type: 'Botões PF e PJ',
          required: 'Sim quando o cliente é pessoa física e jurídica ao mesmo tempo',
          rules:
            'Escolha se o contrato será feito como Pessoa Física ou Pessoa Jurídica. A lista de conferência do contrato considera essa escolha.',
        },
        {
          name: 'Observações importantes',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres. O texto de exemplo é “Observações sobre o lead...”.',
        },
      ],
      actions: [
        {
          label: 'Salvar dados do lead',
          location: 'Rodapé da janela de detalhe',
          behavior:
            'Confere e salva todos os campos do formulário. Se a ação feita for a condição de avanço da etapa, o lead avança automaticamente e o aviso mostra a nova etapa. Durante o envio, o botão mostra “Salvando...”.',
        },
        {
          label: 'Fechar',
          location: 'Rodapé da janela',
          behavior: 'Fecha o detalhe do lead.',
        },
        {
          label: 'Lead Perdido',
          location: 'Cabeçalho da janela (quando o lead não está perdido e você pode editar)',
          behavior: 'Abre a janela Marcar Lead como Perdido.',
        },
        {
          label: 'Excluir lead',
          location: 'Cabeçalho da janela (para quem tem permissão de exclusão permanente)',
          behavior:
            'Abre a confirmação de exclusão permanente com código, nome e cliente. A exclusão fica registrada na Auditoria.',
        },
        {
          label: 'Reabrir lead',
          location: 'Cartão Lead marcado como perdido',
          behavior: 'Reabre o lead para a etapa anterior ou para a primeira etapa ativa. Ele pode avançar automaticamente conforme a regra da etapa.',
        },
        {
          label: 'Abrir evento criado',
          location: 'Aviso Lead fechado para edição',
          behavior: 'Abre o evento que foi criado quando o lead foi enviado para Ganho.',
        },
        {
          label: 'Ver em Adm/Financeiro',
          location: 'Cartão Lead Ganho',
          behavior: 'Abre o Adm/Financeiro na aba Contratos para acompanhar o contrato.',
        },
        {
          label: 'Baixar PDF Assinado',
          location: 'Cartão Lead Ganho',
          behavior: 'Baixa o PDF assinado do contrato quando ele existe e você tem acesso ao contrato.',
        },
        {
          label: 'Ir para Adm/Financeiro',
          location: 'Cartão Lead Ganho sem contrato',
          behavior: 'Abre o Adm/Financeiro para criar o contrato do lead.',
        },
        {
          label: 'Completar e criar cadastro do cliente',
          location: 'Caixa Cliente com cadastro temporário',
          behavior: 'Abre o cadastro completo de pessoa já preenchido com os dados temporários.',
        },
        {
          label: 'Vincular cliente já cadastrado',
          location: 'Caixa Cliente com cadastro temporário',
          behavior: 'Abre uma janela para buscar e substituir o cliente temporário por um cliente já cadastrado.',
        },
        {
          label: 'Editar cadastro do cliente',
          location: 'Seção Cliente',
          behavior: 'Abre o cadastro do cliente vinculado para edição.',
        },
        {
          label: 'Novo Cliente / Nova Assessoria',
          location: 'Seções Cliente e Assessoria',
          behavior: 'Abre o cadastro de pessoa com a classificação sugerida e vincula ao lead ao salvar.',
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
            'O lead está fechado para edição porque foi enviado para Ganho, ou o seu perfil não tem permissão para gerenciar o CRM e você não é colaborador deste lead. Confira o aviso de bloqueio e o cadeado nos campos.',
        },
        {
          question: '“Lista de conferência pendente para enviar ao Ganho”',
          answer:
            'O botão Enviar para ganho só libera quando todos os itens da lista de conferência do contrato estão cumpridos. A mensagem mostra o que ainda falta.',
        },
        {
          question: '“Escreva uma observação ou retorno antes de concluir esta tarefa.”',
          answer: 'Algumas etapas pedem uma observação antes de concluir a tarefa. Preencha o campo de retorno antes de clicar em Concluir tarefa.',
        },
      ],
    },
    {
      id: 'lista-conferencia-documentos',
      title: 'Lista de conferência do contrato, Orçamentos e Projetos',
      lead:
        'Na coluna da direita do detalhe aparecem a lista de conferência do contrato, calculada pelo sistema, e dois gerenciadores de documentos com versões: Orçamentos e Projetos.',
      paragraphs: [
        'A lista de conferência considera os dados de pessoa física ou jurídica, a escolha do tipo de contrato, os dados do evento, o orçamento aprovado e o projeto anexado. Para pessoa jurídica, também exige o Nome completo e o CPF do Representante Legal. O botão Enviar para ganho só aparece quando o lead está na etapa de fechamento e pode ser marcado como ganho.',
        'Cada envio de documento cria uma nova versão (Versão 01, 02...). O valor do orçamento é obrigatório no envio do Orçamento. Ao aprovar o orçamento vigente, o valor estimado do lead é atualizado. Só pode existir um documento aprovado por tipo em cada lead.',
        'O PDF só pode ser aberto por quem tem acesso ao lead. O arquivo fica guardado em local privado e nunca é exposto como endereço público.',
      ],
      fields: [
        {
          name: 'Arquivo PDF *',
          type: 'Campo de arquivo (somente .pdf)',
          required: 'Sim',
          rules: 'Somente PDF de até 20 MB, conferido pelo conteúdo do arquivo. Os PDFs de orçamento e projeto ficam guardados em local privado do lead.',
        },
        {
          name: 'Valor do contrato (R$) *',
          type: 'Campo de dinheiro (R$)',
          required: 'Sim para Orçamento',
          rules: 'Obrigatório apenas no envio de Orçamento. Precisa ser maior que zero. O texto de exemplo é “0,00”.',
        },
        {
          name: 'Observação',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres. O texto de exemplo é “Escopo, condições, contrapropostas...”.',
        },
        {
          name: 'Observação / retorno (tarefa)',
          type: 'Área de texto',
          required: 'Depende da etapa',
          rules:
            'Até 10000 caracteres. Obrigatória quando a tarefa pede observação. O texto de exemplo é “Registre o retorno do cliente, objeções, alinhamentos...”.',
        },
        {
          name: 'Título * (atividade)',
          type: 'Texto',
          required: 'Sim',
          rules: 'Mínimo de 2 caracteres. Usado em Nova anotação e Novo acompanhamento.',
        },
        {
          name: 'Prazo * (acompanhamento)',
          type: 'Calendário de data e hora',
          required: 'Sim para acompanhamento',
          rules: 'Obrigatório em um acompanhamento (tarefa com prazo). Anotações não têm prazo.',
        },
      ],
      actions: [
        {
          label: 'Anexar Orçamento / Anexar Projeto',
          location: 'Cabeçalho dos blocos Orçamentos e Projetos',
          behavior:
            'Abre a janela para enviar uma nova versão em PDF. Cada envio cria uma nova versão e pode avançar a etapa automaticamente (por exemplo, ao anexar o primeiro orçamento ou ao aprovar um orçamento).',
          conditions: 'Precisa de permissão para editar o lead (permissão de CRM ou ser colaborador do lead).',
        },
        {
          label: 'Aprovar',
          location: 'Item de uma versão ainda não aprovada',
          behavior:
            'Marca a versão como aprovada, atualiza o valor estimado do lead quando é um orçamento e pode avançar a etapa automaticamente.',
          conditions: 'Precisa de permissão para editar o lead e de uma versão ainda não aprovada.',
        },
        {
          label: 'Visualizar versão 02 (exemplo)',
          location: 'Ícone de olho no item do documento',
          behavior: 'Abre o PDF em uma nova aba, somente para quem tem acesso ao lead.',
        },
        {
          label: 'Excluir versão 02 (exemplo)',
          location: 'Ícone de lixeira no item do documento',
          behavior: 'Abre a confirmação “Excluir documento” e remove o arquivo do sistema.',
        },
        {
          label: 'Criar Registro',
          location: 'Coluna da direita do detalhe',
          behavior: 'Abre o formulário de Nova anotação, sem prazo.',
        },
        {
          label: 'Criar Acompanhamento',
          location: 'Coluna da direita do detalhe',
          behavior: 'Abre o formulário de Novo acompanhamento (tarefa com prazo), com Prazo obrigatório.',
        },
        {
          label: 'Concluir tarefa',
          location: 'Cartão de tarefa aberta no Histórico e tarefas',
          behavior:
            'Conclui a atividade (pedindo observação quando a etapa exige) e pode avançar a etapa automaticamente. O cartão concluído mostra data, autor e observação.',
        },
        {
          label: 'Salvar',
          location: 'Formulário de anotação ou acompanhamento',
          behavior: 'Salva a atividade e atualiza o histórico com a mensagem “Anotação registrada.” ou “Acompanhamento criado.”.',
        },
      ],
      steps: [
        {
          title: 'Anexe o orçamento',
          description:
            'Em Orçamentos, clique em Anexar Orçamento, escolha o PDF, informe o Valor do contrato (R$) e uma observação se quiser, e clique em Enviar versão.',
        },
        {
          title: 'Aprove o orçamento',
          description:
            'Clique em Aprovar na versão desejada. O orçamento aprovado atualiza o valor estimado do lead e libera a trava de orçamento aprovado da etapa.',
        },
        {
          title: 'Conclua a tarefa da etapa',
          description:
            'No cartão de tarefa, escreva a observação quando for pedida e clique em Concluir tarefa. O sistema pode avançar a etapa automaticamente.',
        },
        {
          title: 'Anexe o projeto de venda',
          description: 'Em Projetos, envie o PDF do projeto de venda. A lista de conferência do contrato considera o projeto anexado.',
        },
        {
          title: 'Crie acompanhamentos e anotações',
          description:
            'Use Criar Acompanhamento para tarefas com prazo e Criar Registro para anotações sem prazo. Os dois aparecem em Histórico e tarefas.',
        },
      ],
      commonErrors: [
        {
          question: '“Selecione um arquivo PDF válido.”',
          answer: 'O arquivo precisa ter extensão .pdf e ser um PDF de verdade. Gere o documento novamente e tente outra vez.',
        },
        {
          question: '“Informe o valor do contrato.”',
          answer: 'No envio de Orçamento, o valor é obrigatório e precisa ser maior que zero.',
        },
        {
          question: 'A etapa não avançou depois do envio',
          answer:
            'Confira em Configurações → CRM / Kanban qual é a regra de avanço da etapa. Por exemplo, algumas etapas pedem o orçamento aprovado e outras pedem apenas a tarefa concluída.',
        },
      ],
    },
    {
      id: 'ganho-perda',
      title: 'Ganho, Perda e Reabertura',
      lead:
        'Ganho e Perda são movimentos protegidos pelo sistema. O Ganho fecha o lead e cria o evento; a Perda coloca o lead na coluna de Perdas e pode ser desfeita com Reabrir lead.',
      steps: [
        {
          title: 'Conclua a lista de conferência do contrato',
          description:
            'O cartão Lista de conferência do contrato concluído mostra a etiqueta Pronto para Ganho e o botão Enviar para ganho quando o lead está na etapa de fechamento e todos os itens estão cumpridos.',
        },
        {
          title: 'Confirme o Ganho',
          description:
            'Clique em Enviar para ganho. A janela “Enviar lead para Ganho?” avisa que o lead ficará fechado para edição e um novo Evento será criado automaticamente. Clique em Confirmar e enviar para Ganho.',
        },
        {
          title: 'Acompanhe o evento criado',
          description:
            'O sistema mostra “Lead enviado para Ganho e fechado para edição. Evento criado com sucesso.”. O aviso Lead fechado para edição mostra o código do evento e o botão Abrir evento criado, e o cartão passa a mostrar a etiqueta de contrato. Na Agenda de Eventos, a linha é atualizada sozinha, sem recarregar a página, e passa a mostrar o status do Evento e os avisos paralelos aplicáveis, como Contrato pendente e Equipe pendente.',
        },
        {
          title: 'Marque um lead como Perdido',
          description:
            'No detalhe, clique em Lead Perdido, escolha o Motivo da perda (obrigatório), preencha a Observação se quiser e clique em Marcar como Perdido. O lead vai para a coluna de Perdas, que aparece com Mostrar perdidos.',
        },
        {
          title: 'Reabra um lead perdido',
          description:
            'No detalhe do lead perdido, clique em Reabrir lead. O lead volta para a etapa anterior ou para a primeira etapa ativa e pode avançar automaticamente conforme a regra da etapa.',
        },
      ],
      statuses: [
        {
          label: 'Pronto para Ganho',
          kind: 'Lista de conferência do contrato',
          meaning: 'Todos os itens obrigatórios estão cumpridos e o lead pode ser enviado para Ganho.',
          tone: 'emerald',
        },
        {
          label: 'Pendente',
          kind: 'Lista de conferência do contrato',
          meaning: 'Ainda faltam itens obrigatórios. A lista mostra cada item com um visto verde ou um X vermelho.',
          tone: 'amber',
        },
        {
          label: 'Perdido',
          kind: 'Status do lead',
          meaning: 'Lead marcado como perdido. Fica separado na coluna de Perdas e não mostra andamento ativo.',
          tone: 'rose',
        },
        {
          label: 'Ganho',
          kind: 'Status do lead',
          meaning: 'Lead concluído com sucesso. O evento é criado automaticamente e o lead fica fechado para edição.',
          tone: 'emerald',
        },
      ],
      commonErrors: [
        {
          question: '“Informe o motivo da perda” / “Selecione o motivo da perda.”',
          answer: 'Escolha um Motivo da perda na lista antes de confirmar.',
        },
        {
          question: 'O botão Enviar para ganho não aparece',
          answer:
            'Ele só aparece em um lead editável que esteja na etapa de fechamento, que possa ser marcado como ganho e com a lista de conferência completa. Confira a etapa atual e as pendências da lista.',
        },
        {
          question: '“Você não possui acesso ao contrato deste lead.”',
          answer: 'O seu perfil não tem acesso aos contratos ou a ver os contratos de outras pessoas. Peça acesso ao administrador.',
        },
      ],
    },
  ],
};
