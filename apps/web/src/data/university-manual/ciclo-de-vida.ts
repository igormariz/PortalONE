import type { ManualModule } from './types';

export const moduleCicloDeVida: ManualModule = {
  slug: 'ciclo-de-vida',
  order: 2,
  group: 'Fundamentos',
  title: 'Ciclo de Vida Global do Evento & Tags Paralelas',
  shortTitle: 'Ciclo de Vida e Tags',
  description:
    'Entenda a máquina de estados oficial do Portal ONE, do Lead evoluindo ao Evento concluído ou cancelado, incluindo a fração X/Y em etapas multi-dia, a Perda isolada e as três tags paralelas que nunca travam o status principal.',
  icon: 'workflow',
  accent: 'sky',
  estimatedMinutes: 10,
  lastUpdated: '2026-12-29',
  routes: ['/', '/agenda-de-eventos', '/eventos', '/logistica', '/coordenador', '/crm'],
  permissions: ['Leitura conforme o módulo'],
  audiences: ['Todos os usuários', 'Produção', 'Logística', 'Armazém', 'Coordenador', 'CRM'],
  overviewKeywords: [
    'ciclo de vida',
    'lifecycleStatus',
    'lifecycleLabel',
    'lifecycleTone',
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
    'tags',
    'multi-dia',
    'fração',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral do ciclo de vida',
      lead:
        'O ciclo de vida é calculado automaticamente pelo backend a partir das tabelas existentes (listas de equipamentos, separação, checkpoints de campo, alocações e conferência de retorno). Ele não é um campo editável manualmente.',
      paragraphs: [
        'O status oficial aparece como um badge colorido (lifecycleLabel + lifecycleTone) em Agenda, Logística, Coordenador, Detalhe do Evento, lista de Eventos, CRM e telas de Armazém/Expedição. As tags paralelas aparecem ao lado do badge e indicam pendências operacionais sem alterar o status principal.',
        'Cada transição real (novo item na lista, envio/reabertura de lista, separação, checkpoints de campo, assinatura de contrato, equipe, retorno) é publicada por SSE nos canais events, logistics_events, logistics_team, coordinator, warehouse e crm, atualizando as telas abertas sem recarregar.',
      ],
      images: [
        {
          id: 'agenda-ciclo-tags',
          file: 'agenda-eventos.png',
          alt: 'Agenda de Eventos mostrando badge de ciclo de vida e tags paralelas nas linhas.',
          caption:
            'Na coluna STATUS / ETAPAS da Agenda, cada evento exibe o badge de ciclo de vida (ex.: Evento concluído ou Aguardando lista de eqp.) e, logo abaixo, as tags paralelas ativas (Contrato pendente, Equipe pendente, Revisão de eqp.).',
          viewport: 'desktop',
        },
      ],
      callout: {
        title: 'Regra de ouro',
        body:
          'O status principal conta a história operacional do evento em ordem. As tags paralelas são avisos independentes: elas acendem e apagam sem fazer o status principal andar para trás.',
        tone: 'sky',
      },
    },
    {
      id: 'fluxo-oficial',
      title: 'Fluxo oficial completo (ordem exata)',
      lead:
        'Siga a sequência abaixo para entender onde cada evento está e qual é o próximo passo operacional esperado. Cancelamento tem precedência sobre qualquer outro estado.',
      flow: [
        {
          label: 'Lead evoluindo',
          detail: 'Lead ativo no CRM, ainda sem evento criado.',
          tone: 'zinc',
          group: 'CRM',
        },
        {
          label: 'Perda (isolada no Kanban)',
          detail: 'Lead marcado como perdido: não gera evento e fica isolado na coluna de Perdas.',
          tone: 'rose',
          group: 'Desvio',
        },
        {
          label: 'Aguardando lista de eqp.',
          detail: 'Evento criado no Ganho, ainda sem demandas nem lista de equipamentos.',
          tone: 'amber',
          group: 'Logística',
        },
        {
          label: 'Criando lista de eqp.',
          detail: 'Há demandas planejadas ou lista em edição antes do primeiro envio.',
          tone: 'amber',
          group: 'Logística',
        },
        {
          label: 'Lista de eqp. no armazém',
          detail: 'Existe lista enviada ao Armazém aguardando início da separação.',
          tone: 'sky',
          group: 'Armazém',
        },
        {
          label: 'Separando eqp.',
          detail: 'A separação física foi iniciada no Armazém (ao menos uma lista em separação, ainda sem lista concluída).',
          tone: 'violet',
          group: 'Armazém',
        },
        {
          label: 'Eqp. separado',
          detail: 'Ao menos uma lista foi concluída; separação consolidada.',
          tone: 'emerald',
          group: 'Armazém',
        },
        {
          label: 'Montagem iniciada',
          detail: 'Primeiro checkpoint de início em dia de Montagem (sufixo X/Y em etapas multi-dia).',
          tone: 'purple',
          group: 'Campo',
        },
        {
          label: 'Montagem finalizada',
          detail: 'Todos os dias planejados de Montagem foram finalizados (X/Y).',
          tone: 'purple',
          group: 'Campo',
        },
        {
          label: 'Execução iniciada',
          detail: 'Primeiro checkpoint de início em dia de Execução.',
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
          detail: 'Primeiro checkpoint de início em dia de Desmontagem.',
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
          detail: 'Último dia de Desmontagem finalizado, com equipamentos separados pendentes e nenhuma conferência de retorno registrada.',
          tone: 'amber',
          group: 'Retorno',
        },
        {
          label: 'Conferindo eqp.',
          detail: 'Fase de retorno ativa, com ao menos uma conferência registrada e ainda existindo equipamentos pendentes.',
          tone: 'sky',
          group: 'Retorno',
        },
        {
          label: 'Evento concluído',
          detail: 'Nenhum equipamento separado pendente de retorno (inclui retornos antecipados e eventos sem equipamentos em campo).',
          tone: 'emerald',
          group: 'Conclusão',
        },
        {
          label: 'Evento cancelado',
          detail: 'Evento com status CANCELADO: precedência sobre qualquer outra etapa.',
          tone: 'rose',
          group: 'Desvio',
        },
      ],
      paragraphs: [
        'A fase de retorno só começa quando o último dia planejado de Desmontagem é finalizado. Antes disso, mesmo que alguns itens já tenham voltado ao Armazém, o status continua mostrando a etapa de campo vigente.',
        'Se o evento não possuir equipamentos em campo (nenhuma alocação separada pendente), ao finalizar a Desmontagem o status salta diretamente para Evento concluído.',
        'Um evento com status CANCELADO sempre exibe Evento cancelado, independentemente de listas, checkpoints ou retorno existirem.',
      ],
      statuses: [
        {
          label: 'Evento cancelado',
          kind: 'Status principal',
          meaning:
            'Evento cancelado. O status CANCELADO tem precedência sobre qualquer outro estado e bloqueia edições operacionais.',
          when: 'Entra quando o evento é cancelado em Eventos / Detalhe do Evento e permanece até o fim.',
          tone: 'rose',
        },
        {
          label: 'Evento concluído',
          kind: 'Status principal',
          meaning:
            'Ciclo operacional encerrado. Ocorre quando a Desmontagem foi finalizada e não há equipamentos separados pendentes de retorno, inclusive retornos antecipados ou evento sem equipamentos em campo.',
          when: 'Entra ao finalizar o último dia de Desmontagem com pendingReturnCount igual a zero.',
          tone: 'emerald',
        },
        {
          label: 'Evento concluído (status FINALIZADO)',
          kind: 'Conclusão administrativa',
          meaning:
            'Evento marcado manualmente como FINALIZADO no detalhe do evento também é exibido como Evento concluído.',
          when: 'Enquanto o status legado do evento for FINALIZADO.',
          tone: 'emerald',
        },
      ],
    },
    {
      id: 'status-principal',
      title: 'Todos os status do ciclo de vida',
      lead:
        'Cada status possui código técnico (lifecycleStatus), rótulo exibido (lifecycleLabel) e tom visual (lifecycleTone). A tabela abaixo cobre todos os estados oficiais.',
      statuses: [
        {
          label: 'Lead evoluindo',
          kind: 'Lead ativo',
          meaning: 'Lead no funil comercial ainda sem evento criado.',
          when: 'Enquanto o lead não é Ganho nem Perdido (e não há evento vinculado).',
          tone: 'zinc',
        },
        {
          label: 'Aguardando lista de eqp.',
          kind: 'Pré-lista',
          meaning: 'Evento criado pelo Ganho, sem demandas planejadas e sem lista criada.',
          when: 'Após o Ganho do lead, até o primeiro item ser adicionado à Lista de equipamentos.',
          tone: 'amber',
        },
        {
          label: 'Criando lista de eqp.',
          kind: 'Em planejamento logístico',
          meaning: 'Logística já iniciou o planejamento: existe demanda planejada ou lista em edição.',
          when: 'Entra ao adicionar o primeiro item/kit e sai quando a Lista 01 é enviada ao Armazém.',
          tone: 'amber',
        },
        {
          label: 'Lista de eqp. no armazém',
          kind: 'No Armazém',
          meaning: 'Lista enviada ao Armazém aguardando início da separação (ou reaberta para edição).',
          when: 'Entra no envio da Lista 01 e permanece enquanto houver lista enviada sem separação iniciada.',
          tone: 'sky',
        },
        {
          label: 'Separando eqp.',
          kind: 'Separação física',
          meaning: 'Armazém iniciou a separação de uma lista, mas ainda não concluiu nenhuma lista.',
          when: 'Entra ao clicar em Iniciar separação / processar o primeiro item e sai ao concluir a primeira lista.',
          tone: 'violet',
        },
        {
          label: 'Eqp. separado',
          kind: 'Separado',
          meaning: 'Ao menos uma lista foi concluída. É o estado-base antes do início das etapas de campo.',
          when: 'Entra ao concluir a Lista 01 (ou qualquer lista) e não regride por causa de revisões/deltas.',
          tone: 'emerald',
        },
        {
          label: 'Montagem iniciada',
          kind: 'Campo',
          meaning: 'A etapa de Montagem começou. Em eventos com mais de um dia planejado para a fase, exibe sufixo X/Y.',
          when: 'Entra no primeiro checkpoint de início de Montagem e sai quando todos os dias de Montagem são finalizados.',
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
          when: 'Entra no primeiro checkpoint de início de Execução.',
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
          when: 'Entra no primeiro checkpoint de início de Desmontagem.',
          tone: 'purple',
        },
        {
          label: 'Desmontagem finalizada',
          kind: 'Campo',
          meaning: 'Todos os dias planejados de Desmontagem foram concluídos.',
          when: 'Entra ao finalizar o último dia de Desmontagem; em seguida o evento já entra na fase de retorno.',
          tone: 'purple',
        },
        {
          label: 'Aguardando conf. eqp.',
          kind: 'Retorno',
          meaning: 'Desmontagem finalizada, existem equipamentos separados pendentes e ainda não houve nenhuma conferência de retorno.',
          when: 'Entra ao finalizar a Desmontagem com pendingReturnCount > 0 e zero warehouse_return_checks.',
          tone: 'amber',
        },
        {
          label: 'Conferindo eqp.',
          kind: 'Retorno',
          meaning: 'Ao menos um item já foi conferido no retorno, mas ainda restam equipamentos separados pendentes.',
          when: 'Entra na primeira conferência de retorno e permanece até o último item pendente ser conferido.',
          tone: 'sky',
        },
        {
          label: 'Evento concluído',
          kind: 'Conclusão',
          meaning: 'Ciclo operacional concluído, sem pendências de retorno.',
          when: 'Entra quando o último item pendente é conferido (pendingReturnCount = 0) ou quando a Desmontagem termina sem pendências.',
          tone: 'emerald',
        },
        {
          label: 'Evento cancelado',
          kind: 'Cancelamento',
          meaning: 'Evento cancelado; precedência sobre os demais estados.',
          when: 'Enquanto o status do evento for CANCELADO.',
          tone: 'rose',
        },
      ],
      commonErrors: [
        {
          question: '“Finalizei a desmontagem, mas o evento não ficou concluído. Por quê?”',
          answer:
            'Depois da desmontagem o evento entra em Aguardando conf. eqp. ou Conferindo eqp. enquanto houver equipamentos separados pendentes de conferência de retorno. Conclua ou registre o retorno de todos os itens no Armazém.',
        },
        {
          question: '“Por que o status ficou em Lista de eqp. no armazém mesmo após reabrir a lista para edição?”',
          answer:
            'Reabrir uma lista já enviada não faz o status regredir para Criando lista de eqp.; a tag Revisão de eqp. acende para sinalizar a revisão em andamento.',
        },
      ],
    },
    {
      id: 'tags-paralelas',
      title: 'As 3 tags paralelas',
      lead:
        'As tags são independentes do status principal. Elas nunca impedem o avanço do ciclo de vida e servem como alertas operacionais visíveis em Agenda, Logística, Coordenador, Eventos e CRM.',
      paragraphs: [
        'Contrato pendente: permanece acesa enquanto não existir contrato com status ASSINADO para o lead do evento/lead. Ao assinar o contrato no Adm/Financeiro/Contrato, a tag apaga automaticamente em todas as telas via SSE.',
        'Equipe pendente: acende quando o evento ainda não possui nenhuma etapa de campo cadastrada ou quando qualquer dia planejado está sem pessoas vinculadas (event_team_assignments). Ao completar todas as etapas com pelo menos uma pessoa, a tag apaga. Ao adicionar um novo dia sem pessoa ou remover a última pessoa de um dia, volta a acender.',
        'Revisão de eqp.: só pode acender depois que o evento já enviou ao menos uma lista (Lista 01+). Acende se existir lista em edição (EDITING), se houver diferença pendente entre as Demandas Planejadas e as listas já enviadas (delta ainda não enviado) ou se houver Lista 02 ou superior ainda não concluída. Apaga quando a revisão/delta é consolidada. A tag nunca regride o status principal.',
      ],
      statuses: [
        {
          label: 'Contrato pendente',
          kind: 'Tag paralela',
          meaning: 'Ainda não há contrato ASSINADO vinculado ao lead do evento.',
          when: 'Acende quando o contrato não existe, está em rascunho/aprovação ou foi cancelado; apaga ao assinar o contrato.',
          tone: 'amber',
        },
        {
          label: 'Equipe pendente',
          kind: 'Tag paralela',
          meaning: 'Faltam etapas de campo ou há dia planejado sem nenhuma pessoa vinculada.',
          when: 'Acende com zero dias de campo ou com qualquer dia sem event_team_assignments; apaga quando todos os dias planejados têm ao menos uma pessoa.',
          tone: 'sky',
        },
        {
          label: 'Revisão de eqp.',
          kind: 'Tag paralela',
          meaning: 'Existe revisão de lista em andamento (lista em edição, delta pendente não enviado ou Lista 02+ não concluída) após a Lista 01 já ter sido enviada.',
          when: 'Só aparece depois do primeiro envio de lista; apaga quando a revisão é concluída.',
          tone: 'violet',
        },
      ],
      tips: [
        {
          title: 'As tags não travam o fluxo',
          body:
            'O evento pode avançar para separação, campo e retorno mesmo com tags acesas. Elas são sinalizações visíveis para que a equipe resolva pendências sem bloquear a operação.',
        },
        {
          title: 'Revisão nunca regride o status principal',
          body:
            'Se o evento já está em Eqp. separado (ou em etapa de campo posterior) e a Logística reabre uma lista ou envia uma Lista 02 delta, o status principal permanece onde está e apenas a tag Revisão de eqp. acende.',
        },
      ],
    },
    {
      id: 'campo-multi-dia',
      title: 'Etapas de campo multi-dia e a fração X/Y',
      lead:
        'As etapas de campo (Montagem, Execução e Desmontagem) são compostas por dias planejados em event_team_days. Quando uma fase possui mais de um dia planejado, o rótulo do status exibe a fração X/Y apenas nessa situação.',
      bullets: [
        'X representa o dia concluído/em andamento mais avançado e Y é o total de dias planejados daquela fase (plannedDays).',
        'Com um único dia planejado, o sufixo não aparece: “Montagem iniciada” / “Montagem finalizada”.',
        'Com dois dias planejados, exemplos: “Montagem iniciada 1/2” após iniciar o Dia 1; “Montagem iniciada 2/2” após iniciar o Dia 2; “Montagem finalizada 2/2” ao finalizar todos os dias.',
        'Com três dias planejados, a fração evolui como “Montagem iniciada 1/3” após iniciar o Dia 1, “Montagem iniciada 2/3” após iniciar o Dia 2 e “Montagem iniciada 3/3” / “Montagem finalizada 3/3” ao concluir o Dia 3 — o mesmo vale para Execução e Desmontagem.',
        'O Coordenador controla apenas a etapa ativa por vez (o primeiro dia não finalizado na ordem Montagem → Execução → Desmontagem); ao finalizar, o dia vai para “Etapas concluídas”.',
        'A fase de retorno só começa quando o último dia de Desmontagem é finalizado; antes disso, retornos antecipados não mudam o status de campo.',
      ],
      images: [
        {
          id: 'coordenador-etapas',
          file: 'coordenador-evento.png',
          alt: 'Tela do evento no Coordenador exibindo a etapa ativa, status de campo e lista de presença.',
          caption:
            'No detalhe do evento no Coordenador, a etapa ativa mostra o status de campo e a lista de presença; a fração de dias aparece no ciclo de vida do evento e no progresso das etapas.',
          viewport: 'desktop',
        },
      ],
      commonErrors: [
        {
          question: '“Por que não aparece 1/1 no status?”',
          answer:
            'O sufixo X/Y é exibido somente quando plannedDays > 1. Em fase com um único dia, o rótulo fica sem fração.',
        },
        {
          question: '“Iniciei o Dia 2 de Montagem; qual status aparece?”',
          answer:
            'Com dois dias planejados, o status passa a “Montagem iniciada 2/2”. Com três dias, aparece “Montagem iniciada 2/3” ao iniciar o Dia 2 e “Montagem iniciada 3/3” / “Montagem finalizada 3/3” ao concluir o Dia 3.',
        },
      ],
    },
    {
      id: 'onde-aparece',
      title: 'Onde o ciclo de vida e as tags aparecem',
      lead:
        'Os mesmos campos (lifecycleStatus, lifecycleLabel, lifecycleTone e tags) são retornados pelos contratos compartilhados e exibidos de forma consistente em todas as telas operacionais.',
      bullets: [
        'Agenda de Eventos: coluna STATUS / ETAPAS com badge de ciclo de vida + tags paralelas + etapas de campo; a busca encontra por status e por tags.',
        'CRM / Pipeline: cards ativos exibem Lead evoluindo (ou o ciclo do evento vinculado); cards em Perdas ficam isolados e não exibem badge ativo.',
        'Logística (lista e detalhe do evento): cabeçalho/cards com badge e tags oficiais.',
        'Coordenador (painel e detalhe): lista e cabeçalho do evento com badge e tags.',
        'Eventos e Detalhe do Evento: cards, tabela e cabeçalho do evento com badge e tags.',
        'Armazém / Expedição: detalhes de expedição e listas também exibem o status oficial do evento.',
      ],
      tips: [
        {
          title: 'Atualização em tempo real',
          body:
            'Quando um contrato é assinado, uma lista é enviada/reaberta, uma separação começa/termina, um checkpoint é registrado, uma pessoa é adicionada/removida da equipe ou um retorno é conferido, o badge e as tags mudam automaticamente nas abas abertas.',
        },
      ],
    },
  ],
};
