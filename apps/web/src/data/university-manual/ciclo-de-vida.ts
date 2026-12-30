import type { ManualModule } from './types';

export const moduleCicloDeVida: ManualModule = {
  slug: 'ciclo-de-vida',
  order: 2,
  group: 'Fundamentos',
  title: 'Ciclo de Vida do Evento e Avisos Paralelos',
  shortTitle: 'Ciclo de Vida e Avisos',
  description:
    'Entenda como um evento caminha do Lead evoluindo até Evento concluído ou Evento cancelado, como funciona a fração de dias nas etapas com vários dias, a Perda isolada e os três avisos paralelos que só aparecem depois que o Lead vira Evento e nunca travam o andamento principal.',
  icon: 'workflow',
  accent: 'sky',
  estimatedMinutes: 10,
  lastUpdated: '2026-12-29',
  whereToFind: [
    'Menu lateral → Agenda de Eventos',
    'Menu lateral → Eventos',
    'Menu lateral → Logística',
    'Menu lateral → Coordenador',
    'Menu lateral → CRM / Pipeline',
    'Menu lateral → Armazém',
  ],
  whoCanAccess: [
    'Qualquer pessoa com acesso à tela em que o status aparece (Agenda de Eventos, Eventos, Logística, Coordenador, CRM / Pipeline ou Armazém)',
  ],
  audiences: ['Todos os usuários', 'Produção', 'Logística', 'Armazém', 'Coordenador', 'Comercial'],
  overviewKeywords: [
    'ciclo de vida',
    'andamento do evento',
    'Lead evoluindo',
    'Aguardando lista de eqp.',
    'Criando lista de eqp.',
    'Lista de eqp. no armazém',
    'Separando eqp.',
    'Eqp. separado',
    'Montagem iniciada',
    'Montagem finalizada',
    'Execução iniciada',
    'Execução finalizada',
    'Desmontagem iniciada',
    'Desmontagem finalizada',
    'Aguardando conf. eqp.',
    'Conferindo eqp.',
    'Evento concluído',
    'Evento cancelado',
    'Contrato pendente',
    'Equipe pendente',
    'Revisão de eqp.',
    'avisos paralelos',
    'vários dias',
    'fração de dias',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral do ciclo de vida',
      lead:
        'O status do evento é calculado automaticamente pelo sistema com base no que já foi feito: listas de equipamentos, separação no Armazém, registros de início e fim das etapas de campo, alocações e conferência de retorno. Você não digita o status manualmente.',
      paragraphs: [
        'O status principal aparece como uma etiqueta colorida em Agenda de Eventos, Logística, Coordenador, Detalhe do Evento, lista de Eventos, CRM / Pipeline e nas telas de Armazém e Expedição. Ao lado dela podem aparecer os avisos paralelos, que mostram pendências sem mudar o status principal.',
        'Enquanto o registro ainda é um Lead, a Agenda de Eventos e o CRM / Pipeline mostram apenas “Lead evoluindo”, sem avisos paralelos e sem etapas. Os avisos paralelos só passam a aparecer depois que o Lead é confirmado e vira um Evento.',
        'Sempre que alguém muda algo importante (novo item na lista, envio ou reabertura de lista, separação, início ou fim de etapa, assinatura de contrato, inclusão de equipe ou retorno de equipamento), as telas abertas são atualizadas na hora, sem precisar recarregar a página.',
      ],
      images: [
        {
          id: 'agenda-ciclo-avisos',
          file: 'agenda-eventos.png',
          alt: 'Agenda de Eventos mostrando o status do ciclo de vida e os avisos paralelos nas linhas de Evento.',
          caption:
            'Na coluna STATUS / ETAPAS da Agenda de Eventos, cada Evento mostra o status principal (por exemplo, Evento concluído ou Aguardando lista de eqp.) e, logo abaixo, os avisos paralelos acesos (Contrato pendente, Equipe pendente e Revisão de eqp.). Linhas de Lead mostram apenas Lead evoluindo, sem avisos paralelos e sem etapas.',
          viewport: 'computador',
        },
      ],
      callout: {
        title: 'Regra de ouro',
        body:
          'O status principal conta a história operacional do evento em ordem. Os avisos paralelos são independentes: eles acendem e apagam sem fazer o status principal voltar para trás. Um Lead ainda não convertido mostra apenas “Lead evoluindo”; os avisos paralelos só passam a aparecer depois que ele vira um Evento.',
        tone: 'sky',
      },
    },
    {
      id: 'fluxo-oficial',
      title: 'Fluxo completo do evento (na ordem)',
      lead:
        'Acompanhe a sequência abaixo para entender em que ponto cada evento está e qual é o próximo passo esperado. O cancelamento vem antes de qualquer outra etapa.',
      flow: [
        {
          label: 'Lead evoluindo',
          detail:
            'Lead ativo no CRM, ainda sem evento criado. Na Agenda, mostra apenas Lead evoluindo, sem avisos paralelos e sem etapas.',
          tone: 'zinc',
          group: 'CRM',
        },
        {
          label: 'Perda (isolada no Kanban)',
          detail: 'Lead marcado como perdido: não gera evento e fica separado na coluna de Perdas.',
          tone: 'rose',
          group: 'Desvio',
        },
        {
          label: 'Aguardando lista de eqp.',
          detail:
            'Evento criado no Ganho, ainda sem demandas nem Lista de equipamentos. A partir daqui aparecem os avisos paralelos aplicáveis (Contrato pendente, Equipe pendente e Revisão de eqp.).',
          tone: 'amber',
          group: 'Logística',
        },
        {
          label: 'Criando lista de eqp.',
          detail: 'A Logística já planejou itens ou está com uma lista em edição antes do primeiro envio.',
          tone: 'amber',
          group: 'Logística',
        },
        {
          label: 'Lista de eqp. no armazém',
          detail: 'Existe uma lista enviada ao Armazém aguardando o início da separação.',
          tone: 'sky',
          group: 'Armazém',
        },
        {
          label: 'Separando eqp.',
          detail: 'A separação física começou no Armazém, mas nenhuma lista foi concluída ainda.',
          tone: 'violet',
          group: 'Armazém',
        },
        {
          label: 'Eqp. separado',
          detail: 'Pelo menos uma lista foi concluída; a separação está consolidada.',
          tone: 'emerald',
          group: 'Armazém',
        },
        {
          label: 'Montagem iniciada',
          detail: 'O primeiro dia de Montagem foi iniciado. Com mais de um dia planejado, aparece a fração de dias (ex.: 1/3).',
          tone: 'purple',
          group: 'Campo',
        },
        {
          label: 'Montagem finalizada',
          detail: 'Todos os dias planejados de Montagem foram finalizados (ex.: 3/3).',
          tone: 'purple',
          group: 'Campo',
        },
        {
          label: 'Execução iniciada',
          detail: 'O primeiro dia de Execução foi iniciado.',
          tone: 'purple',
          group: 'Campo',
        },
        {
          label: 'Execução finalizada',
          detail: 'Todos os dias planejados de Execução foram finalizados.',
          tone: 'purple',
          group: 'Campo',
        },
        {
          label: 'Desmontagem iniciada',
          detail: 'O primeiro dia de Desmontagem foi iniciado.',
          tone: 'purple',
          group: 'Campo',
        },
        {
          label: 'Desmontagem finalizada',
          detail: 'Todos os dias planejados de Desmontagem foram finalizados.',
          tone: 'purple',
          group: 'Campo',
        },
        {
          label: 'Aguardando conf. eqp.',
          detail: 'A Desmontagem terminou, existem equipamentos separados aguardando retorno e ninguém iniciou a conferência de retorno.',
          tone: 'amber',
          group: 'Retorno',
        },
        {
          label: 'Conferindo eqp.',
          detail: 'Pelo menos um item já foi conferido no retorno, mas ainda restam equipamentos pendentes.',
          tone: 'sky',
          group: 'Retorno',
        },
        {
          label: 'Evento concluído',
          detail: 'Não há mais equipamentos separados pendentes de retorno (inclui retornos antecipados e eventos sem equipamentos em campo).',
          tone: 'emerald',
          group: 'Conclusão',
        },
        {
          label: 'Evento cancelado',
          detail: 'Evento cancelado: vem antes de qualquer outra etapa.',
          tone: 'rose',
          group: 'Desvio',
        },
      ],
      paragraphs: [
        'A etapa de retorno só começa quando o último dia de Desmontagem é finalizado. Antes disso, mesmo que alguns itens já tenham voltado ao Armazém, o status continua mostrando a etapa de campo em andamento.',
        'Se o evento não tiver nenhum equipamento separado aguardando retorno, ao finalizar a Desmontagem o status vai direto para Evento concluído.',
        'Um evento cancelado sempre mostra Evento cancelado, mesmo que já existam listas, etapas ou retornos registrados.',
      ],
      statuses: [
        {
          label: 'Evento cancelado',
          kind: 'Status principal',
          meaning:
            'Evento cancelado. O cancelamento vem antes de qualquer outro estado e bloqueia novas edições operacionais.',
          when: 'Entra quando o evento é cancelado em Eventos ou no Detalhe do Evento e permanece até o fim.',
          tone: 'rose',
        },
        {
          label: 'Evento concluído',
          kind: 'Status principal',
          meaning:
            'Ciclo operacional encerrado. Acontece quando a Desmontagem foi finalizada e não há equipamentos separados pendentes de retorno, inclusive nos casos de retorno antecipado ou evento sem equipamentos em campo.',
          when: 'Entra ao finalizar o último dia de Desmontagem sem equipamentos pendentes de retorno.',
          tone: 'emerald',
        },
        {
          label: 'Evento concluído (evento finalizado)',
          kind: 'Conclusão administrativa',
          meaning:
            'Evento marcado manualmente como Finalizado no Detalhe do Evento também aparece como Evento concluído.',
          when: 'Enquanto o evento estiver marcado como Finalizado.',
          tone: 'emerald',
        },
      ],
    },
    {
      id: 'status-principal',
      title: 'Todos os status do ciclo de vida',
      lead:
        'Cada status tem um nome que aparece na tela e uma cor. A lista abaixo mostra todos os estados oficiais e o que cada um significa.',
      statuses: [
        {
          label: 'Lead evoluindo',
          kind: 'Lead ativo',
          meaning:
            'Lead no funil comercial que ainda não virou evento. Na Agenda de Eventos e no CRM / Pipeline, aparece sozinho, sem avisos paralelos e sem etapas.',
          when: 'Enquanto o lead não for marcado como Ganho nem como Perdido e não houver evento vinculado.',
          tone: 'zinc',
        },
        {
          label: 'Aguardando lista de eqp.',
          kind: 'Antes da lista',
          meaning: 'Evento criado no Ganho, sem itens planejados e sem Lista de equipamentos criada.',
          when: 'Começa no Ganho do lead e dura até o primeiro item ser adicionado à Lista de equipamentos.',
          tone: 'amber',
        },
        {
          label: 'Criando lista de eqp.',
          kind: 'Planejamento da Logística',
          meaning: 'A Logística já começou o planejamento: existe item planejado ou lista em edição.',
          when: 'Entra ao adicionar o primeiro item ou Kit de equipamentos e sai quando a Lista 01 é enviada ao Armazém.',
          tone: 'amber',
        },
        {
          label: 'Lista de eqp. no armazém',
          kind: 'No Armazém',
          meaning: 'Lista enviada ao Armazém aguardando o início da separação ou reaberta para edição pela Logística.',
          when: 'Entra no envio da Lista 01 e permanece enquanto existir lista enviada sem separação iniciada.',
          tone: 'sky',
        },
        {
          label: 'Separando eqp.',
          kind: 'Separação física',
          meaning: 'O Armazém começou a separar uma lista, mas ainda não concluiu nenhuma.',
          when: 'Entra ao clicar em Iniciar separação ou ao processar o primeiro item e sai ao concluir a primeira lista.',
          tone: 'violet',
        },
        {
          label: 'Eqp. separado',
          kind: 'Separado',
          meaning: 'Pelo menos uma lista foi concluída. É a base antes de começar as etapas de campo.',
          when: 'Entra ao concluir a Lista 01 ou qualquer outra lista e não volta atrás por causa de revisões ou listas complementares.',
          tone: 'emerald',
        },
        {
          label: 'Montagem iniciada',
          kind: 'Campo',
          meaning: 'A etapa de Montagem começou. Quando há mais de um dia planejado, mostra a fração de dias (ex.: 1/3).',
          when: 'Entra no primeiro início de Montagem e sai quando todos os dias de Montagem são finalizados.',
          tone: 'purple',
        },
        {
          label: 'Montagem finalizada',
          kind: 'Campo',
          meaning: 'Todos os dias planejados de Montagem foram concluídos.',
          when: 'Entra ao finalizar o último dia de Montagem.',
          tone: 'purple',
        },
        {
          label: 'Execução iniciada',
          kind: 'Campo',
          meaning: 'A etapa de Execução começou.',
          when: 'Entra no primeiro início de Execução.',
          tone: 'purple',
        },
        {
          label: 'Execução finalizada',
          kind: 'Campo',
          meaning: 'Todos os dias planejados de Execução foram concluídos.',
          when: 'Entra ao finalizar o último dia de Execução.',
          tone: 'purple',
        },
        {
          label: 'Desmontagem iniciada',
          kind: 'Campo',
          meaning: 'A etapa de Desmontagem começou.',
          when: 'Entra no primeiro início de Desmontagem.',
          tone: 'purple',
        },
        {
          label: 'Desmontagem finalizada',
          kind: 'Campo',
          meaning:
            'Todos os dias planejados de Desmontagem foram concluídos. Logo depois, o evento entra na fase de retorno.',
          when: 'Entra ao finalizar o último dia de Desmontagem.',
          tone: 'purple',
        },
        {
          label: 'Aguardando conf. eqp.',
          kind: 'Retorno',
          meaning:
            'A Desmontagem terminou, existem equipamentos separados pendentes de retorno e ainda não houve nenhuma conferência de retorno.',
          when: 'Entra ao finalizar a Desmontagem com equipamentos pendentes de retorno e nenhuma conferência feita.',
          tone: 'amber',
        },
        {
          label: 'Conferindo eqp.',
          kind: 'Retorno',
          meaning:
            'Pelo menos um item já foi conferido no retorno, mas ainda restam equipamentos separados pendentes.',
          when: 'Entra na primeira conferência de retorno e fica até o último item pendente ser conferido.',
          tone: 'sky',
        },
        {
          label: 'Evento concluído',
          kind: 'Conclusão',
          meaning: 'Ciclo operacional concluído, sem pendências de retorno.',
          when: 'Entra quando o último item pendente é conferido ou quando a Desmontagem termina sem pendências.',
          tone: 'emerald',
        },
        {
          label: 'Evento cancelado',
          kind: 'Cancelamento',
          meaning: 'Evento cancelado, com prioridade sobre os demais estados.',
          when: 'Enquanto o evento estiver marcado como Cancelado.',
          tone: 'rose',
        },
      ],
      commonErrors: [
        {
          question: '“Finalizei a desmontagem, mas o evento não ficou concluído. Por quê?”',
          answer:
            'Depois da desmontagem, o evento fica em Aguardando conf. eqp. ou em Conferindo eqp. enquanto existirem equipamentos separados aguardando a conferência de retorno. Registre o retorno de todos os itens no Armazém.',
        },
        {
          question: '“Por que o status ficou em Lista de eqp. no armazém mesmo depois de reabrir a lista para edição?”',
          answer:
            'Reabrir uma lista já enviada não faz o status voltar para Criando lista de eqp.. Em vez disso, acende o aviso Revisão de eqp. para indicar que a lista está sendo revista.',
        },
      ],
    },
    {
      id: 'avisos-paralelos',
      title: 'Os 3 avisos paralelos',
      lead:
        'Os avisos paralelos são independentes do status principal e valem somente para Eventos. Um Lead ainda não convertido mostra apenas “Lead evoluindo”, sem nenhum aviso paralelo, na Agenda de Eventos e no CRM / Pipeline. Depois que o Lead vira Evento, os avisos nunca impedem o evento de avançar e aparecem em Agenda de Eventos, Logística, Coordenador, Eventos e CRM / Pipeline.',
      paragraphs: [
        'Contrato pendente: fica aceso, no Evento, enquanto não existir um contrato assinado para o lead do evento. Quando o contrato é assinado no Adm/Financeiro, o aviso apaga sozinho em todas as telas.',
        'Equipe pendente: acende no Evento quando ele ainda não tem nenhuma etapa de campo cadastrada ou quando algum dia planejado está sem pessoas escaladas. Quando todos os dias planejados têm pelo menos uma pessoa, o aviso apaga. Se você adicionar um novo dia sem pessoa ou tirar a última pessoa de um dia, ele acende de novo.',
        'Revisão de eqp.: só pode acender depois que o Evento já enviou pelo menos uma lista (Lista 01 em diante). Acende quando existe uma lista em edição pela Logística, quando há diferença entre o que foi planejado e o que já foi enviado ou quando existe uma Lista 02 ou superior ainda não concluída. Apaga quando a revisão ou a lista complementar é concluída. O aviso nunca faz o status principal voltar para trás.',
      ],
      statuses: [
        {
          label: 'Contrato pendente',
          kind: 'Aviso paralelo de Evento',
          meaning:
            'O Evento ainda não tem um contrato assinado vinculado ao lead de origem. Não aparece em linhas de Lead.',
          when: 'Acende no Evento quando o contrato não existe, está em rascunho ou aprovação, ou foi cancelado; apaga quando o contrato é assinado.',
          tone: 'amber',
        },
        {
          label: 'Equipe pendente',
          kind: 'Aviso paralelo de Evento',
          meaning:
            'O Evento ainda não tem etapas de campo ou existe algum dia planejado sem nenhuma pessoa escalada. Não aparece em linhas de Lead.',
          when: 'Acende no Evento quando não há dias de campo ou quando qualquer dia está sem pessoas; apaga quando todos os dias planejados têm pelo menos uma pessoa.',
          tone: 'sky',
        },
        {
          label: 'Revisão de eqp.',
          kind: 'Aviso paralelo de Evento',
          meaning:
            'Existe uma revisão de lista em andamento no Evento (lista em edição, lista complementar pendente ou Lista 02 em diante ainda não concluída) depois do envio da Lista 01. Não aparece em linhas de Lead.',
          when: 'Só aparece depois do primeiro envio de lista; apaga quando a revisão é concluída.',
          tone: 'violet',
        },
      ],
      tips: [
        {
          title: 'Os avisos não travam o andamento',
          body:
            'O evento pode seguir para separação, campo e retorno mesmo com avisos acesos. Eles servem para a equipe ver rapidamente o que ainda falta resolver, sem bloquear a operação.',
        },
        {
          title: 'Revisão não volta o status principal',
          body:
            'Se o evento já está em Eqp. separado ou em uma etapa de campo posterior e a Logística reabre uma lista ou envia uma Lista 02 complementar, o status principal continua onde está e apenas o aviso Revisão de eqp. acende.',
        },
      ],
    },
    {
      id: 'campo-multi-dia',
      title: 'Etapas de campo com vários dias e a fração de dias',
      lead:
        'As etapas de campo (Montagem, Execução e Desmontagem) são formadas por dias planejados. Quando uma etapa tem mais de um dia planejado, o nome do status mostra a fração de dias concluídos ou em andamento em relação ao total.',
      bullets: [
        'A fração mostra o dia mais avançado e o total de dias planejados daquela etapa. Por exemplo, 1/3 significa que o primeiro de três dias foi iniciado.',
        'Com um único dia planejado, a fração não aparece: o status fica “Montagem iniciada” ou “Montagem finalizada”.',
        'Com dois dias planejados: “Montagem iniciada 1/2” depois de iniciar o Dia 1, “Montagem iniciada 2/2” depois de iniciar o Dia 2 e “Montagem finalizada 2/2” ao finalizar todos os dias.',
        'Com três dias planejados: “Montagem iniciada 1/3” depois de iniciar o Dia 1, “Montagem iniciada 2/3” depois de iniciar o Dia 2 e “Montagem iniciada 3/3” ou “Montagem finalizada 3/3” ao concluir o Dia 3. O mesmo vale para Execução e Desmontagem.',
        'O Coordenador trabalha com uma etapa por vez: sempre o primeiro dia ainda não finalizado, na ordem Montagem → Execução → Desmontagem. Ao finalizar, o dia vai para “Etapas concluídas”.',
        'A fase de retorno só começa quando o último dia de Desmontagem é finalizado. Antes disso, retornos antecipados não mudam o status de campo.',
      ],
      images: [
        {
          id: 'coordenador-etapas',
          file: 'coordenador-evento.png',
          alt: 'Tela do evento no Coordenador mostrando a etapa ativa, o status de campo e a lista de presença.',
          caption:
            'No Detalhe do Evento no Coordenador, a etapa ativa mostra o status de campo e a lista de presença. A fração de dias aparece no andamento do evento e no progresso das etapas.',
          viewport: 'computador',
        },
      ],
      commonErrors: [
        {
          question: '“Por que não aparece 1/1 no status?”',
          answer:
            'A fração só aparece quando a etapa tem mais de um dia planejado. Com um único dia, o nome do status fica sem fração.',
        },
        {
          question: '“Iniciei o Dia 2 de Montagem; qual status aparece?”',
          answer:
            'Com dois dias planejados, o status fica “Montagem iniciada 2/2”. Com três dias, fica “Montagem iniciada 2/3” ao iniciar o Dia 2 e “Montagem iniciada 3/3” ou “Montagem finalizada 3/3” ao concluir o Dia 3.',
        },
      ],
    },
    {
      id: 'onde-aparece',
      title: 'Onde o ciclo de vida e os avisos aparecem',
      lead:
        'O mesmo status e os mesmos avisos aparecem em todas as telas operacionais, sempre com o mesmo nome e a mesma cor.',
      bullets: [
        'Agenda de Eventos: coluna STATUS / ETAPAS com o status principal, os avisos paralelos e as etapas de campo do Evento. Linhas de Lead mostram apenas Lead evoluindo, sem avisos paralelos e sem etapas. A busca encontra por status e por aviso de Evento.',
        'CRM / Pipeline: os cartões ativos de Lead mostram apenas Lead evoluindo, sem avisos paralelos. Depois que o Lead vira Evento, o cartão passa a mostrar o andamento do evento vinculado e os avisos paralelos aplicáveis. Os cartões de leads perdidos ficam separados e não mostram status ativo.',
        'Logística (lista e detalhe do evento): cabeçalho e cartões mostram o status e os avisos oficiais.',
        'Coordenador (painel e detalhe): lista e cabeçalho do evento mostram o status e os avisos.',
        'Eventos e Detalhe do Evento: cartões, tabela e cabeçalho do evento mostram o status e os avisos.',
        'Armazém e Expedição: os detalhes da expedição e das listas também mostram o status oficial do evento.',
      ],
      tips: [
        {
          title: 'Atualização automática',
          body:
            'Quando um contrato é assinado, uma lista é enviada ou reaberta, uma separação começa ou termina, uma etapa é iniciada ou finalizada, uma pessoa entra ou sai da equipe ou um retorno é conferido, o status e os avisos mudam sozinhos nas telas abertas. Ao confirmar o Ganho de um Lead, a Agenda de Eventos e o CRM / Pipeline também são atualizados sozinhos, sem recarregar a página: a linha vira Evento e passa a mostrar o status do evento e os avisos paralelos aplicáveis.',
        },
      ],
    },
  ],
};
