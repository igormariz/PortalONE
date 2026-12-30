import type { ManualModule } from './types';

export const moduleAgendaEventos: ManualModule = {
  slug: 'agenda-eventos',
  order: 6,
  group: 'Comercial e Planejamento',
  title: 'Agenda de Eventos',
  shortTitle: 'Agenda de Eventos',
  description:
    'Visão geral de eventos, reservas de leads e bloqueios de agenda: legenda de 8 cores, filtros combinados, tabela de 12 colunas e edição rápida dos dados do evento ou do lead em uma única janela.',
  icon: 'calendar-days',
  accent: 'sky',
  estimatedMinutes: 12,
  lastUpdated: '2026-12-29',
  whereToFind: ['Menu lateral → Agenda de Eventos'],
  whoCanAccess: [
    'Equipe de produção, comercial, logística, coordenadores e gestores com acesso à Agenda de Eventos',
    'A edição de um registro aparece para administradores, para o produtor responsável e para os colaboradores do item',
    'Bloqueios de agenda nunca podem ser editados pela Agenda',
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
    'editar informações do evento',
    'linha do evento',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral da Agenda de Eventos',
      lead:
        'A Agenda de Eventos tem o subtítulo “Eventos, reservas e bloqueios por linha do evento.” e um contador de registros ao lado do título. Nesta tela e na Logística, o menu lateral começa recolhido e se abre ao passar o mouse ou usar o teclado.',
      paragraphs: [
        'Cada linha da Agenda pode mostrar um evento, uma reserva de lead que ainda está no CRM ou um bloqueio de agenda de uma pessoa. Quando um evento ou lead aparece em mais de uma linha do evento, podem existir linhas separadas para cada uma.',
        'A Agenda serve para consultar e editar rapidamente. Para alterar um registro, clique no lápis da coluna AÇÕES. Ele abre a janela “Editar informações do evento” somente quando você tem permissão para editar aquele registro.',
        'A tela se atualiza sozinha quando há mudanças em eventos, CRM / Pipeline, equipe, listas, contratos, Armazém ou Coordenador, sem precisar recarregar a página.',
      ],
      images: [
        {
          id: 'agenda-computador',
          file: 'agenda-eventos.png',
          alt: 'Agenda de Eventos com legenda de cores, filtros e tabela de 12 colunas.',
          caption:
            'Agenda de Eventos no computador: legenda clicável de 8 cores, filtros de busca, mês, ano, linha e complexidade, tabela com 12 colunas (incluindo STATUS / ETAPAS, EQP. CRÍTICOS e ARTISTAS) e a coluna AÇÕES fixa à direita.',
          viewport: 'computador',
        },
      ],
      callout: {
        title: 'Quem pode abrir e quem pode editar',
        body:
          'Qualquer pessoa com acesso à Agenda ou ao CRM pode abrir a tela. Para editar um evento ou lead, é preciso ser administrador, ser o produtor responsável ou ser colaborador do item. Bloqueios de agenda nunca são editáveis pela Agenda.',
        tone: 'sky',
      },
    },
    {
      id: 'legenda',
      title: 'Legenda de cores (8 cores)',
      lead:
        'A legenda fica acima dos filtros. Cada cor funciona como um filtro: clique em uma cor para ver somente as linhas daquele tom. Clique de novo ou use Limpar para tirar o filtro de cor.',
      statuses: [
        {
          label: 'Reserva e/ou contrato em andamento',
          kind: 'Legenda amarela',
          meaning: 'Lead com data reservada que ainda não virou evento ou que aguarda contrato em andamento.',
          when: 'Linha de lead reservado em uma linha comum.',
          tone: 'amber',
        },
        {
          label: 'Coordenador com a agenda bloqueada',
          kind: 'Legenda azul',
          meaning: 'Período em que o coordenador bloqueou a própria agenda. A linha inteira fica azul com o texto “AGENDA BLOQUEADA”.',
          when: 'Linha de bloqueio criada em Meus Eventos → Bloquear agenda.',
          tone: 'sky',
        },
        {
          label: 'Mudança de data do Evento (7 dias)',
          kind: 'Legenda laranja',
          meaning: 'A data do evento foi mudada para outro dia nos últimos 7 dias. A linha fica laranja como alerta.',
          when: 'Quando a data do evento foi alterada e ainda está dentro dos 7 dias.',
          tone: 'amber',
        },
        {
          label: 'Evento cancelado',
          kind: 'Legenda vermelha',
          meaning: 'Evento cancelado. A linha fica vermelha.',
          when: 'Quando o evento está cancelado.',
          tone: 'rose',
        },
        {
          label: 'PINK · Evento fechado',
          kind: 'Legenda rosa',
          meaning: 'Evento fechado (não cancelado) na linha PINK.',
          when: 'Linha do evento PINK em um evento.',
          tone: 'rose',
        },
        {
          label: 'PINK · Data Reservada',
          kind: 'Legenda roxa',
          meaning: 'Reserva de lead ainda não fechada na linha PINK.',
          when: 'Linha do evento PINK em um lead.',
          tone: 'violet',
        },
        {
          label: 'CÊNICA · Evento fechado',
          kind: 'Legenda verde-clara',
          meaning: 'Evento fechado na linha CÊNICA.',
          when: 'Linha do evento CÊNICA em um evento.',
          tone: 'emerald',
        },
        {
          label: 'CÊNICA · Data Reservada',
          kind: 'Legenda verde-escura',
          meaning: 'Reserva de lead na linha CÊNICA.',
          when: 'Linha do evento CÊNICA em um lead.',
          tone: 'emerald',
        },
      ],
      bullets: [
        'Eventos em linhas comuns (sem PINK ou CÊNICA e sem cancelamento ou mudança recente de data) ficam com fundo claro alternado.',
        'Quando uma cor está selecionada, aparece o botão Limpar e a cor ativa fica destacada com um contorno.',
        'A coluna STATUS / ETAPAS pode mostrar status do ciclo de vida que não têm relação com a cor da linha, como “Evento concluído”. A cor e o status são calculados separadamente.',
      ],
    },
    {
      id: 'filtros',
      title: 'Busca e filtros',
      lead:
        'Os filtros ficam em uma barra abaixo da legenda e filtram os registros na própria tela depois do carregamento. O botão Atualizar busca os dados novamente.',
      fields: [
        {
          name: 'Busca rápida na agenda',
          type: 'Campo de texto (faz a busca alguns instantes depois que você para de digitar)',
          required: 'Não',
          rules:
            'O texto de exemplo é “Buscar código (E00001, L00001 ou 1), contratante, evento, local...”. Aceita apenas o número do código (1 encontra E00001 ou L00001), contratante, assessoria, evento, local, gerente de projeto, coordenador, DJ, VJ, banda, vídeo, Piso Light Way, Pixel Line, status do evento e avisos paralelos.',
        },
        {
          name: 'Mês',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções: Todos os meses e Janeiro a Dezembro. Filtra pelo mês em que o evento acontece.',
        },
        {
          name: 'Ano',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções: Todos os anos, os anos próximos do ano atual e os anos que já aparecem nas linhas.',
        },
        {
          name: 'Linha do evento',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções: Linha: Todas, Linha: One Nice Experience, Linha: Pink e Linha: Cênica.',
        },
        {
          name: 'Complexidade',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções: Complexidade: Todas e as complexidades ativas.',
        },
      ],
      actions: [
        {
          label: 'Limpar busca',
          location: 'Ícone X dentro do campo de busca',
          behavior: 'Apaga o texto digitado na busca rápida.',
        },
        {
          label: 'Atualizar',
          location: 'Barra de filtros',
          behavior: 'Busca as linhas da Agenda novamente e mostra o ícone de carregamento enquanto sincroniza.',
        },
        {
          label: 'Limpar (legenda)',
          location: 'Ao lado da legenda, quando há uma cor selecionada',
          behavior: 'Tira o filtro de cor e volta a mostrar todas as cores.',
        },
      ],
      bullets: [
        'Os filtros de Mês, Ano, Linha, Complexidade, Cor e Busca podem ser usados juntos.',
        'A busca dá prioridade para registros cujo código completo é igual ao que você digitou.',
        'O contador de registros no cabeçalho mostra o resultado dos filtros.',
      ],
    },
    {
      id: 'tabela-colunas',
      title: 'Tabela e as 12 colunas',
      lead:
        'A tabela é larga e tem rolagem horizontal própria, com uma barra de rolagem no topo. A coluna AÇÕES fica fixa à direita. O fundo de cada linha muda conforme a cor e o texto se ajusta para continuar legível.',
      bullets: [
        '1. DATA DO EVENTO: data inicial em destaque no formato dia/mês/ano. A dica ao passar o mouse mostra o período completo quando a data final é diferente.',
        '2. STATUS / ETAPAS: em linhas de Evento, mostra o status do ciclo de vida, os avisos paralelos e as etiquetas das etapas de campo (Montagem, Execução e Desmontagem) com o status e a fração de dias; Eventos sem etapas mostram “Sem etapas”. Em linhas de Lead, mostra apenas “Lead evoluindo”, sem avisos paralelos e sem “Sem etapas”. Em linhas de bloqueio, mostra “Agenda bloqueada”.',
        '3. COMPLEXIDADE: etiqueta colorida conforme o nome (Extrema em roxo, Alta em laranja, Média em azul, Baixa em verde-limão) ou “—”.',
        '4. CONTRATANTE: nome do cliente em negrito ou “AGENDA BLOQUEADA” nas linhas de bloqueio.',
        '5. ASSESSORIA: nome da assessoria ou “—”.',
        '6. EVENTO: código do evento ou do lead em destaque e o nome do evento.',
        '7. LOCAL: nome do local ou “—”.',
        '8. GERENTE DE PROJETO: nome do produtor responsável ou “—”.',
        '9. COORDENADOR: nome do coordenador ou, nas linhas de bloqueio, o nome da pessoa que bloqueou a agenda.',
        '10. EQP. CRÍTICOS: blocos “Vídeo:”, “Piso Light Way:” e “Pixel Line:” com os textos preenchidos ou “—”.',
        '11. ARTISTAS: blocos “DJ:”, “VJ:” e “Banda:” com os textos preenchidos ou “—”.',
        '12. AÇÕES: lápis “Editar informações do evento” quando o seu perfil pode editar o registro; nos demais casos, “—”.',
      ],
      tips: [
        {
          title: 'Role a tabela sem perder a coluna AÇÕES',
          body:
            'A coluna AÇÕES fica fixa à direita. Em telas menores, use a barra de rolagem de cima ou arraste para os lados com o touchpad.',
        },
        {
          title: 'Etapas com vários dias',
          body:
            'As etiquetas de etapa mostram “(concluídos/total)” quando a fase tem mais de um dia planejado. Ao passar o mouse, aparece o status de cada etapa.',
        },
      ],
    },
    {
      id: 'status-e-etapas',
      title: 'Status, avisos e etapas na coluna STATUS / ETAPAS',
      lead:
        'A coluna STATUS / ETAPAS mostra informações diferentes conforme o tipo de linha: em um Evento, junta o status principal do ciclo de vida, os avisos paralelos e as etiquetas das etapas de campo; em um Lead, mostra apenas “Lead evoluindo”; em um bloqueio, mostra “Agenda bloqueada”.',
      statuses: [
        {
          label: 'Agenda bloqueada',
          kind: 'Bloqueio',
          meaning: 'Linha azul de um bloqueio de agenda. As colunas mostram “AGENDA BLOQUEADA” e o nome da pessoa em Coordenador.',
          when: 'Quando a linha é um bloqueio de agenda.',
          tone: 'sky',
        },
        {
          label: 'Lead evoluindo',
          kind: 'Status do ciclo de vida',
          meaning:
            'Reserva de Lead ativa no CRM, ainda sem evento criado. Na Agenda, aparece sozinha na coluna STATUS / ETAPAS, sem avisos paralelos e sem “Sem etapas”.',
          when: 'Linha de um Lead ainda não convertido em Evento.',
          tone: 'zinc',
        },
        {
          label: 'Evento cancelado',
          kind: 'Status do ciclo de vida',
          meaning: 'Evento cancelado; a linha fica vermelha.',
          when: 'Evento com status Cancelado.',
          tone: 'rose',
        },
        {
          label: 'Evento concluído',
          kind: 'Status do ciclo de vida',
          meaning: 'Ciclo operacional encerrado: retorno conferido ou evento finalizado.',
          tone: 'emerald',
        },
        {
          label: 'Não iniciada / Em andamento / Finalizada',
          kind: 'Status da etapa de campo',
          meaning:
            'Etiquetas de cada fase (Montagem, Execução e Desmontagem): Não iniciada (branco ou cinza), Em andamento (âmbar) e Finalizada (verde), com um ponto colorido.',
          tone: 'sky',
        },
        {
          label: 'Contrato pendente',
          kind: 'Aviso paralelo de Evento',
          meaning:
            'O Evento ainda não tem contrato assinado. Não aparece em linhas de Lead.',
          tone: 'amber',
        },
        {
          label: 'Equipe pendente',
          kind: 'Aviso paralelo de Evento',
          meaning:
            'Faltam pessoas em pelo menos um dia de etapa de campo do Evento. Não aparece em linhas de Lead.',
          tone: 'sky',
        },
        {
          label: 'Revisão de eqp.',
          kind: 'Aviso paralelo de Evento',
          meaning:
            'A Lista de equipamentos do Evento foi reaberta para edição ou existe uma lista complementar (Lista 02 em diante) ainda não concluída. Não aparece em linhas de Lead.',
          tone: 'violet',
        },
      ],
      bullets: [
        'O status do ciclo de vida do Evento leva em conta o cancelamento, o andamento das listas de equipamentos, os registros de início e fim das etapas de campo e o retorno. Veja o capítulo Ciclo de Vida do Evento e Avisos Paralelos para o fluxo completo.',
        'Em linhas de Lead, a coluna STATUS / ETAPAS mostra apenas “Lead evoluindo”. As etiquetas Contrato pendente, Equipe pendente e Revisão de eqp., assim como “Sem etapas”, só aparecem depois que o Lead é confirmado e vira um Evento.',
        'A busca da Agenda encontra pelo nome do status e pelo nome dos avisos de Evento. Por exemplo, buscar “Aguardando conf. eqp.” ou “Equipe pendente” mostra as linhas de Evento correspondentes.',
      ],
    },
    {
      id: 'editar',
      title: 'Editar informações do evento',
      lead:
        'O lápis da coluna AÇÕES abre a janela “Editar informações do evento” para eventos ou “Atualize os dados do lead em reserva na agenda.” para leads. No topo da janela há atalhos para as seções, e tudo é salvo de uma vez.',
      paragraphs: [
        'Para eventos, a edição inclui dados do evento, Técnica e Atrações, Comercial e Equipe, cliente, assessoria, local, observações e documentos. Se a data for mudada para outro dia, aparece o aviso “Ao alterar a data, o evento ficará destacado em laranja na Agenda por 7 dias.” e a linha passa a ficar laranja.',
        'O status do evento é alterado na própria janela, somente para eventos. A lista mostra o status atual e os próximos status permitidos. Se o novo status for Cancelado, aparece o campo “Motivo do cancelamento”.',
        'Para leads em reserva, a janela edita os dados do lead sem alterar status de evento: não aparecem os campos de status nem de coordenador. Os documentos de orçamento e projeto do lead podem ser baixados por quem tem acesso ao lead.',
      ],
      fields: [
        {
          name: 'Nome do evento *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Máximo de 200 caracteres. Mínimo de 2 caracteres; se ficar vazio, aparece “Informe o nome do evento.”.',
        },
        {
          name: 'Tipo do evento',
          type: 'Campo de escolha',
          required: 'Sim para eventos',
          rules: 'Opções “Não informado” e os tipos ativos. Se ficar vazio em um evento, aparece “Selecione o tipo do evento.”.',
        },
        {
          name: 'Complexidade do evento',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções “Não informada” e as complexidades ativas.',
        },
        {
          name: 'Data e hora',
          type: 'Calendário de data e hora',
          required: 'Sim',
          rules: 'O texto de exemplo é “Selecione data e hora”. Se ficar vazio ou inválido, aparece “Informe a data e hora do evento.”.',
        },
        {
          name: 'Duração do evento',
          type: 'Dois campos numéricos (Horas e Minutos)',
          required: 'Sim',
          rules:
            'A duração total precisa ser maior que zero; se não for, aparece “Informe uma duração maior que zero.”. A data final é calculada somando a duração à data de início.',
        },
        {
          name: 'Linha do evento',
          type: 'Campo de escolha de uma opção',
          required: 'Não',
          rules: 'Máximo de uma linha. Clicar novamente na opção marcada desmarca.',
        },
        {
          name: 'Status do evento',
          type: 'Campo de escolha (somente para eventos)',
          required: 'Não',
          rules: 'Mostra o status atual e os próximos status permitidos, como Planejamento, Confirmado, Em execução, Finalizado e Cancelado.',
        },
        {
          name: 'Motivo do cancelamento',
          type: 'Texto (aparece quando o status é Cancelado)',
          required: 'Não',
          rules: 'Até 2000 caracteres. O texto de exemplo é “Opcional”.',
        },
        {
          name: 'Vídeo / PISO LIGHT WAY / PIXEL LINE',
          type: 'Áreas de texto em Técnica e Atrações',
          required: 'Não',
          rules: 'Até 5000 caracteres cada uma, preenchidas conforme o briefing técnico.',
        },
        {
          name: 'DJ / VJ / Banda',
          type: 'Campo de escolha de pessoa física ou jurídica, com texto livre',
          required: 'Não',
          rules: 'Permite vincular um cadastro de pessoa física ou jurídica ou usar o texto digitado sem vínculo.',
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
          rules: 'Aceita centavos e mostra o valor no formato brasileiro, como “0,00”.',
        },
        {
          name: 'Produtor responsável',
          type: 'Campo de escolha com busca',
          required: 'Sim na prática (o padrão é sem produtor)',
          rules: 'O texto de exemplo é “Selecione o produtor”. Não tem opção para limpar.',
        },
        {
          name: 'Coordenador',
          type: 'Campo de escolha com busca (somente para eventos)',
          required: 'Não',
          rules: 'O texto de exemplo é “Sem coordenador” e a busca mostra “Buscar coordenador...”. Permite limpar.',
        },
        {
          name: 'Colaboradores (Colab)',
          type: 'Campo de escolha de várias pessoas',
          required: 'Não',
          rules: 'Colaboradores também podem ver e editar o item na Agenda de Eventos.',
        },
        {
          name: 'Contrato como *',
          type: 'Campo de escolha (PF ou PJ)',
          required: 'Quando o cliente é pessoa física e jurídica ao mesmo tempo',
          rules: 'Aparece quando o cliente vinculado tem PF e PJ. Escolha qual documento será usado no contrato.',
        },
        {
          name: 'Cliente',
          type: 'Campo de escolha de pessoa com busca',
          required: 'Sim para eventos',
          rules: 'Se ficar vazio em um evento, aparece “Selecione o cliente do evento.”. Um aviso âmbar aparece enquanto o cliente não estiver vinculado.',
        },
        {
          name: 'Assessoria',
          type: 'Campo de escolha de pessoa com busca',
          required: 'Não',
          rules: 'Opcional. Busca pessoas cadastradas como assessoria.',
        },
        {
          name: 'Local do evento',
          type: 'Campo de escolha de local com busca',
          required: 'Sim para eventos',
          rules: 'Se ficar vazio em um evento, aparece “Selecione o local do evento.”.',
        },
        {
          name: 'Observações operacionais / briefing técnico',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 5000 caracteres. O texto de exemplo é “Observações sobre o evento...”.',
        },
      ],
      actions: [
        {
          label: 'Editar informações do evento',
          location: 'Coluna AÇÕES da tabela (ícone de lápis)',
          behavior: 'Abre a janela de edição do evento ou do lead correspondente.',
          conditions: 'Aparece somente quando você pode editar o registro (administrador, produtor ou colaborador).',
        },
        {
          label: 'Salvar alterações',
          location: 'Rodapé da janela de edição',
          behavior:
            'Confere os campos, salva o evento ou lead e fecha a janela atualizando a Agenda. Em eventos, se o status mudou, faz a troca de status e guarda o motivo quando foi cancelado. Durante o salvamento, o botão mostra “Salvando...”.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé da janela',
          behavior: 'Fecha a janela sem salvar. Fica desabilitado durante o salvamento.',
        },
        {
          label: 'Baixar',
          location: 'Seção Documentos da janela',
          behavior: 'Baixa o PDF de orçamento ou projeto vinculado para quem tem acesso ao lead.',
        },
      ],
      commonErrors: [
        {
          question: '“Selecione o cliente do evento.” / “Selecione o local do evento.”',
          answer: 'Todo evento precisa de um cliente e de um local vinculados. Escolha um cadastro existente ou crie um pelos botões de cadastro rápido.',
        },
        {
          question: '“Informe a data e hora do evento.”',
          answer: 'Escolha a data e a hora no calendário de seleção. O Portal ONE não usa os campos de data do próprio navegador.',
        },
        {
          question: 'O lápis não aparece na minha linha',
          answer:
            'Você não é administrador, produtor responsável nem colaborador do registro. Bloqueios de agenda também nunca podem ser editados pela Agenda.',
        },
      ],
    },
  ],
};
