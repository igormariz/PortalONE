import type { ManualModule } from './types';

export const moduleCoordenador: ManualModule = {
  slug: 'coordenador',
  order: 10,
  group: 'Operação',
  title: 'Coordenador',
  shortTitle: 'Coordenador',
  description:
    'Painel do Coordenador e detalhe do evento em campo: eventos atribuídos, downloads de Lista de equipamentos (PDF) e Projeto técnico (PDF), etapa ativa uma por vez com Iniciar/Finalizar, lista de presença, adição de dia em campo e de pessoas com bloqueio de agenda em vermelho com cadeado.',
  icon: 'clipboard-check',
  accent: 'emerald',
  estimatedMinutes: 14,
  lastUpdated: '2026-12-29',
  routes: ['/coordenador', '/coordenador/eventos/:eventId'],
  permissions: ['coordinator:read', 'coordinator:manage', 'coordinator:view_all'],
  audiences: ['Coordenadores', 'Produção', 'Logística', 'Gestores'],
  overviewKeywords: [
    'coordenador',
    'painel do coordenador',
    'operação em campo',
    'etapas multi-dia',
    'status de campo',
    'lista de presença',
    'presente',
    'ausente',
    'atraso',
    'adicionar dia em campo',
    'adicionar pessoa',
    'agenda bloqueada',
    'cadeado',
    'lista de equipamentos pdf',
    'projeto técnico pdf',
    'etapas concluídas',
  ],
  sections: [
    {
      id: 'painel',
      title: 'Painel do Coordenador (/coordenador)',
      lead:
        'A rota /coordenador exibe o eyebrow OPERAÇÃO EM CAMPO, o título “Painel do Coordenador” e o subtítulo “Acompanhe os eventos atribuídos a você, registre os status de campo e mantenha a lista de presença atualizada.”.',
      paragraphs: [
        'O painel lista os eventos em que você atua como coordenador (ou todos os eventos com coordinator:view_all), ordenados para a operação de campo. No topo ficam a busca por código/nome/local, o interruptor Mostrar passados e, para quem tem coordinator:view_all, o filtro por Coordenador.',
        'Cada linha é clicável e abre o detalhe do evento em /coordenador/eventos/:eventId. A tabela vira cartões no celular; os dados são atualizados em tempo real (coordinator, events, logistics_team, equipment_lists).',
      ],
      images: [
        {
          id: 'coordenador-painel',
          file: 'coordenador.png',
          alt: 'Painel do Coordenador com busca, filtro, contador de eventos e tabela de eventos.',
          caption:
            'Painel do Coordenador: cabeçalho OPERAÇÃO EM CAMPO, busca por código/nome/local, Mostrar passados, filtro por Coordenador (quando permitido) e tabela com DATA DO EVENTO, EVENTO, LOCAL, PRODUTOR, STATUS, CAMPO e AÇÃO.',
          viewport: 'desktop',
        },
      ],
      fields: [
        {
          name: 'Buscar eventos do coordenador',
          type: 'Campo de texto com debounce',
          required: 'Não',
          rules: 'Placeholder “Buscar por código (ex.: E00001 ou 1), nome ou local...”. Aceita código seco ou completo.',
        },
        {
          name: 'Mostrar passados',
          type: 'Interruptor',
          required: 'Não',
          rules: 'Desligado por padrão: mostra apenas eventos futuros. Ligado inclui o histórico de eventos passados.',
        },
        {
          name: 'Coordenador',
          type: 'Seletor',
          required: 'Não',
          rules:
            'Visível apenas com coordinator:view_all. Opções “Todos os coordenadores” + coordenadores cadastrados.',
        },
      ],
      bullets: [
        'Colunas da tabela (desktop): DATA DO EVENTO, EVENTO (código E00001, badges de Viagem/ciclo de vida/tags e nome), LOCAL, PRODUTOR (e nome do coordenador), STATUS, CAMPO (etapas concluídas/total, presentes, ausentes e vínculos) e AÇÃO (botão Abrir evento).',
        'No celular, a tabela mostra DATA, EVENTO com local, fração de etapas, badges de ciclo de vida/tags e o botão Abrir.',
        'Contador “{n} evento(s) encontrado(s)”; rodapé com “Última atualização: {data/hora}”.',
        'Vazio: “Nenhum evento encontrado” (ativa Mostrar passados para consultar o histórico).',
      ],
      statuses: [
        {
          label: 'Finalizada',
          kind: 'Status da etapa de campo',
          meaning: 'O dia de campo foi finalizado pelo Coordenador.',
          tone: 'emerald',
        },
        {
          label: 'Em andamento',
          kind: 'Status da etapa de campo',
          meaning: 'O dia de campo foi iniciado e ainda não foi finalizado.',
          tone: 'amber',
        },
        {
          label: 'Não iniciada',
          kind: 'Status da etapa de campo',
          meaning: 'O dia de campo ainda não teve o checkpoint de início.',
          tone: 'zinc',
        },
      ],
      actions: [
        {
          label: 'Atualizar',
          location: 'Cabeçalho do painel',
          behavior: 'Recarrega a lista de eventos em tempo real.',
        },
        {
          label: 'Abrir evento',
          location: 'Coluna AÇÃO / clique na linha',
          behavior: 'Navega para o detalhe do evento no Coordenador.',
        },
      ],
    },
    {
      id: 'detalhe-evento',
      title: 'Detalhe do evento no Coordenador (/coordenador/eventos/:eventId)',
      lead:
        'O detalhe concentra o cabeçalho do evento e a seção “Status de campo e lista de presença”. O cabeçalho mostra código, badge Viagem, data por extenso, nome, tipo e linha do evento, badges de ciclo de vida + tags, local/endereço, produtor, coordenador e janela logística.',
      paragraphs: [
        'No lado direito do cabeçalho ficam os downloads: Lista de equipamentos (PDF) (fica desabilitado quando separatedEquipmentCount é 0, com tooltip “Nenhum equipamento separado para este evento”) e Projeto técnico (PDF) / Projeto técnico vN (PDF) (desabilitado quando não há projeto técnico enviado pela Logística).',
        'Logo abaixo, a seção de etapas exibe o progresso “Etapa {atual} de {total}” quando há dias cadastrados, o botão “+ Adicionar dia em campo” (somente coordinator:manage) e o cartão da etapa ativa. O Coordenador trabalha em apenas uma etapa por vez: a primeira etapa não finalizada na ordem Montagem → Execução → Desmontagem.',
      ],
      images: [
        {
          id: 'coordenador-evento',
          file: 'coordenador-evento.png',
          alt: 'Detalhe do evento no Coordenador com downloads, etapas, status de campo e lista de presença.',
          caption:
            'Detalhe do evento no Coordenador: cabeçalho com código, status, local, produtor/coordenador e janela logística; botões Lista de equipamentos (PDF) e Projeto técnico (PDF); seção Status de campo e lista de presença com etapa ativa, presença e Adicionar pessoa.',
          viewport: 'desktop',
        },
        {
          id: 'coordenador-mobile',
          file: 'coordenador-mobile.png',
          alt: 'Detalhe do evento no Coordenador em celular com cartões de presença.',
          caption:
            'Detalhe do evento no Coordenador em celular (390x844): cabeçalho empilhado, downloads em largura total, etapa ativa e cartões de pessoas com botões Presente/Ausente e observação.',
          viewport: 'mobile',
        },
      ],
      actions: [
        {
          label: 'Voltar',
          location: 'Topo do detalhe',
          behavior: 'Volta para /coordenador.',
        },
        {
          label: 'Atualizar',
          location: 'Topo do detalhe',
          behavior: 'Recarrega o detalhe do evento.',
        },
        {
          label: 'Lista de equipamentos (PDF)',
          location: 'Cabeçalho do evento',
          behavior:
            'Gera e baixa o PDF consolidado dos equipamentos separados do evento. Fica desabilitado quando não há equipamentos separados.',
          conditions: 'Requer equipamentos separados (separatedEquipmentCount > 0).',
        },
        {
          label: 'Projeto técnico (PDF) / Projeto técnico vN (PDF)',
          location: 'Cabeçalho do evento',
          behavior:
            'Baixa o PDF da versão atual do projeto técnico enviada pela Logística. O rótulo mostra a versão (vN) quando existe.',
          conditions: 'Desabilitado quando o evento não possui projeto técnico enviado.',
        },
      ],
      commonErrors: [
        {
          question: '“Nenhum equipamento separado para este evento”',
          answer:
            'O PDF da Lista de equipamentos só é liberado depois que o Armazém separa equipamentos para o evento. Acompanhe o progresso na Logística ou no Armazém.',
        },
        {
          question: '“Nenhum projeto técnico enviado pela Logística”',
          answer: 'A Logística precisa enviar uma versão do projeto técnico em PDF pelo botão Projeto técnico na Logística.',
        },
        {
          question: 'O evento aparece somente leitura',
          answer:
            'O seu perfil não possui coordinator:manage (possui apenas coordinator:read) ou o evento não está atribuído a você. Sem coordinator:manage, os botões de status, presença e adicionar pessoa ficam ocultos/desabilitados.',
        },
      ],
    },
    {
      id: 'etapas-checkpoints',
      title: 'Etapas, checkpoints e a regra de uma etapa por vez',
      lead:
        'O Coordenador só vê e opera o cartão da etapa ativa (o primeiro dia não finalizado). Ao finalizar todos os dias, o cartão ativo some e aparece o cartão “Todas as etapas de campo foram concluídas”.',
      paragraphs: [
        'Cada dia de campo tem um estado Não iniciada → Em andamento → Finalizada. Para iniciar, o Coordenador clica em Iniciar {etapa}; para encerrar, Finalizar {etapa}. Quando o sistema permite registrar outro horário (configuração geral “Permitir que o coordenador selecione outra data e hora ao atualizar status do evento”), o clique abre o diálogo de confirmação com as opções Agora ou Outro horário.',
        'No modo Agora, o checkpoint é gravado no horário atual. No modo Outro horário, informe a Data do registro * (seletor de data) e a Hora do registro (HH:MM) *. Checkpoints com horário manual recebem a badge “Manual” ao lado do horário na etapa. A mudança de checkpoint dispara o recálculo do ciclo de vida do evento (Montagem/Execução/Desmontagem iniciada ou finalizada, inclusive com fração X/Y em etapas multi-dia).',
      ],
      fields: [
        {
          name: 'Agora',
          type: 'Botão de opção (diálogo de checkpoint)',
          required: 'Uma opção obrigatória',
          rules: '“Registrar no horário atual”. É o padrão quando o diálogo abre.',
        },
        {
          name: 'Outro horário',
          type: 'Botão de opção',
          required: 'Uma opção obrigatória',
          rules: '“Informar data e hora manualmente”. Habilita Data do registro * e Hora do registro (HH:MM) *.',
        },
        {
          name: 'Data do registro *',
          type: 'Seletor de data',
          required: 'Sim no modo Outro horário',
          rules: 'Placeholder “Selecionar data”.',
        },
        {
          name: 'Hora do registro (HH:MM) *',
          type: 'Campo de horário',
          required: 'Sim no modo Outro horário',
          rules: 'Máscara HH:MM, inputMode numérico. Erro se o formato/valor for inválido.',
        },
      ],
      actions: [
        {
          label: 'Iniciar {Montagem|Execução|Desmontagem}',
          location: 'Cartão Status da etapa',
          behavior:
            'Registra o checkpoint START do dia ativo (horário atual ou manual conforme o diálogo/configuração). O dia passa para Em andamento e o ciclo de vida do evento é atualizado.',
        },
        {
          label: 'Finalizar {Montagem|Execução|Desmontagem}',
          location: 'Cartão Status da etapa',
          behavior:
            'Registra o checkpoint FINISH do dia ativo. O dia vai para Etapas concluídas, o próximo dia entra como ativo e o ciclo de vida avança (ex.: Montagem finalizada, execução iniciada, aguardando conferência).',
        },
        {
          label: 'Confirmar',
          location: 'Rodapé do diálogo de checkpoint',
          behavior: 'Confirma o checkpoint no modo escolhido; exibe spinner enquanto salva.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé do diálogo de checkpoint',
          behavior: 'Fecha o diálogo sem registrar.',
        },
      ],
      statuses: [
        {
          label: 'Não iniciada',
          kind: 'Status da etapa',
          meaning: 'O dia ainda não teve o checkpoint de início; o botão do cartão é Iniciar {etapa}.',
          tone: 'zinc',
        },
        {
          label: 'Em andamento',
          kind: 'Status da etapa',
          meaning: 'O dia foi iniciado; o cartão mostra Iniciada em {data/hora}, autor e a badge Manual quando registrado manualmente. O botão passa a ser Finalizar {etapa}.',
          tone: 'amber',
        },
        {
          label: 'Finalizada / Etapa finalizada',
          kind: 'Status da etapa',
          meaning: 'O dia foi finalizado; aparece Finalizada em {data/hora} e o cartão ativo avança para o próximo dia. O dia fica listado em Etapas concluídas.',
          tone: 'emerald',
        },
        {
          label: 'Manual',
          kind: 'Badge de checkpoint',
          meaning: 'O checkpoint foi registrado com data/hora informada manualmente (“Outro horário”) em vez do horário atual.',
          tone: 'amber',
        },
      ],
      commonErrors: [
        {
          question: 'O diálogo não abre ao clicar em Iniciar/Finalizar',
          answer:
            'Quando a configuração “Permitir que o coordenador selecione outra data e hora ao atualizar status do evento” está desligada em Configurações → Geral, o checkpoint é registrado imediatamente no horário atual.',
        },
        {
          question: '“Use o formato HH:MM” / data inválida',
          answer: 'Informe a data pelo seletor e a hora no formato HH:MM (por exemplo, 08:30).',
        },
      ],
      tips: [
        {
          title: 'Etapa ativa única',
          body:
            'Não é possível finalizar uma etapa posterior antes da anterior. Conclua os dias da fase vigente para que o sistema libere a próxima fase e recalcule o status oficial do evento.',
        },
      ],
    },
    {
      id: 'presenca',
      title: 'Lista de presença e Adicionar pessoa em campo',
      lead:
        'A Lista de presença da etapa ativa mostra as pessoas vinculadas àquela data separadas em equipe regular e Equipe técnica de execução. Para cada pessoa, o Coordenador marca Presente ou Ausente e pode registrar uma observação.',
      paragraphs: [
        'O cartão da pessoa mostra avatar com iniciais, nome, badge “Adicionado em campo” (quando a pessoa foi incluída pelo Coordenador), avisos de agenda (informativos), função e tag azul de Técnico de execução, além de observação da logística. Ao marcar presença, a linha “Marcado por {nome} em {data/hora}” registra a autoria.',
        'Marcar Presente grava a presença e calcula o atraso em relação ao início real da etapa (startedAt → horário da marcação). O atraso aparece nas telas da Logística/Equipe (ex.: badge “Atrasou 12 min”). Marcar Ausente marca a pessoa como falta naquela etapa: os valores da etapa ficam zerados nas visões financeiras e a tag de valores zerados aparece nas telas de equipe.',
        'A observação é salva ao sair do campo ou pressionar Enter (ou pelo botão Salvar observação). O limite é de 2000 caracteres, com placeholder “Observação opcional (atraso, substituição...)”.',
      ],
      fields: [
        {
          name: 'Observação de presença de {pessoa}',
          type: 'Campo de texto no cartão da pessoa',
          required: 'Não',
          rules: 'Até 2000 caracteres. Placeholder “Observação opcional (atraso, substituição...)”. Salva ao perder foco, Enter ou botão Salvar observação.',
        },
        {
          name: 'Buscar pessoa em campo',
          type: 'Campo de texto (diálogo Adicionar pessoa em campo)',
          required: 'Não',
          rules: 'Placeholder “Buscar pessoa por nome ou função...”. Filtra os candidatos elegíveis para o dia ativo.',
        },
      ],
      actions: [
        {
          label: 'Presente',
          location: 'Cartão da pessoa (botão verde)',
          behavior:
            'Marca a presença na etapa; grava autor e horário e calcula o atraso em relação ao início real da etapa.',
        },
        {
          label: 'Ausente',
          location: 'Cartão da pessoa (botão vermelho)',
          behavior:
            'Marca falta na etapa. Os valores da pessoa na etapa são zerados nas visões de equipe/financeiro e a falta aparece no detalhamento de ganhos e na regra de NF-e.',
        },
        {
          label: 'Salvar observação de {pessoa}',
          location: 'Botão ao lado do campo de observação (aparece quando há alteração)',
          behavior: 'Salva a observação de presença da pessoa.',
        },
        {
          label: '+ Adicionar pessoa',
          location: 'Cabeçalho da Lista de presença',
          behavior: 'Abre o diálogo Adicionar pessoa em campo para vincular pessoas àquela etapa; candidatos com agenda bloqueada aparecem com cadeado vermelho e não podem ser adicionados.',
        },
        {
          label: 'Adicionar {pessoa}',
          location: 'Cartão de candidato no diálogo Adicionar pessoa em campo',
          behavior:
            'Vincula a pessoa à etapa com a função escolhida. A pessoa entra marcada como “Adicionado em campo”. Desabilitado quando a agenda está bloqueada.',
        },
      ],
      statuses: [
        {
          label: 'Presente',
          kind: 'Presença',
          meaning: 'Presença confirmada. Pode gerar badge de atraso quando marcada depois do início real da etapa.',
          tone: 'emerald',
        },
        {
          label: 'Ausente',
          kind: 'Presença',
          meaning: 'Falta registrada na etapa; os valores da etapa são zerados nas visões financeiras e o evento pode perder valor para NF-e.',
          tone: 'rose',
        },
        {
          label: 'Atrasou X min',
          kind: 'Atraso calculado',
          meaning:
            'Exibido nas telas de equipe/Logística quando a presença é marcada após o início real da etapa. Calculado em minutos entre startedAt e attendanceMarkedAt.',
          tone: 'amber',
        },
        {
          label: 'Adicionado em campo',
          kind: 'Origem da pessoa',
          meaning: 'Pessoa incluída pelo Coordenador na etapa; também recebe o mesmo selo no quadro de Equipes da Logística.',
          tone: 'violet',
        },
        {
          label: 'Agenda bloqueada',
          kind: 'Bloqueio de agenda no diálogo de pessoa',
          meaning:
            'Candidato com bloqueio de agenda cobrindo o período da etapa aparece em cartão vermelho com badge e cadeado vermelho de bloqueio e os detalhes do período. O botão Adicionar fica em vermelho desabilitado (aria-disabled) e não vincula a pessoa.',
          tone: 'rose',
        },
      ],
      commonErrors: [
        {
          question: '“Nenhuma pessoa elegível disponível para adicionar em campo.”',
          answer:
            'Não há pessoas elegíveis (cargos/funções) disponíveis para aquela data por já estarem em outra etapa, sem função compatível ou bloqueadas por agenda.',
        },
        {
          question: 'A pessoa aparece em vermelho e não consigo adicionar',
          answer:
            'Ela tem bloqueio de agenda no período da etapa. Os detalhes mostram o bloqueio; escolha outro dia ou outra pessoa. Bloqueios são cadastrados em Meus Eventos → Bloquear agenda.',
        },
        {
          question: 'Marquei presença, mas o valor da pessoa não mudou',
          answer:
            'O valor muda para Ausente (zerado). Presente mantém os valores; o atraso é apenas indicativo nas telas de equipe, não altera valores automaticamente.',
        },
      ],
      tips: [
        {
          title: 'Adicionar pessoa depois do início',
          body:
            'Pessoas adicionadas pelo Coordenador entram com a tag “Adicionado em campo”, aparecem no quadro de Equipes da Logística e no cálculo de ganhos (Meus Eventos) normalmente.',
        },
      ],
    },
    {
      id: 'adicionar-dia',
      title: '+ Adicionar dia em campo',
      lead:
        'O botão “Adicionar dia em campo” (no cabeçalho da seção de etapas) permite ao Coordenador incluir um dia extra em uma etapa, mesmo depois que a Logística montou a equipe. O dia criado fica identificado como adicionado em campo e a numeração é reorganizada por data.',
      steps: [
        {
          title: 'Clique em + Adicionar dia em campo',
          description: 'O diálogo abre com o texto “O dia será incluído na etapa escolhida e ficará identificado como adicionado em campo.”.',
        },
        {
          title: 'Escolha a etapa',
          description: 'Selecione Montagem, Execução ou Desmontagem nos três botões de etapa (Etapa *).',
        },
        {
          title: 'Informe a data e hora',
          description: 'Escolha a Data * pelo seletor (placeholder “Selecionar data”) e, se quiser, a Hora início (opcional) no formato HH:MM.',
        },
        {
          title: 'Confirme',
          description:
            'Clique em Adicionar dia. A numeração dos dias da etapa é reorganizada automaticamente por data e o novo dia entra na sequência correta.',
        },
      ],
      fields: [
        {
          name: 'Etapa *',
          type: 'Três botões de etapa (Montagem, Execução, Desmontagem)',
          required: 'Sim',
          rules: 'Define a fase em que o dia extra será criado. O padrão segue a etapa ativa atual.',
        },
        {
          name: 'Data *',
          type: 'Seletor de data (DatePicker)',
          required: 'Sim',
          rules: 'Placeholder “Selecionar data”. Não aceita limpar; a data define a ordenação dos dias da etapa.',
        },
        {
          name: 'Hora início (opcional)',
          type: 'Campo de horário HH:MM',
          required: 'Não',
          rules: 'Placeholder “HH:MM”. Opcional; pode ser preenchido depois na Logística.',
        },
      ],
      actions: [
        {
          label: 'Adicionar dia',
          location: 'Rodapé do diálogo',
          behavior: 'Cria o dia na etapa escolhida; exibe erro inline em caso de validação.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé do diálogo',
          behavior: 'Fecha sem criar.',
        },
      ],
      tips: [
        {
          title: 'Criar nova etapa depois de tudo finalizado',
          body:
            'Mesmo com “Todas as etapas de campo foram concluídas”, use Adicionar dia em campo para registrar um dia extra. O evento pode voltar a ter uma etapa ativa e o ciclo de vida é recalculado.',
        },
      ],
    },
    {
      id: 'etapas-concluidas',
      title: 'Etapas concluídas',
      lead:
        'Quando existe ao menos um dia finalizado, aparece o botão recolhível “Etapas concluídas ({n})”. Ao expandi-lo, os dias finalizados são exibidos em cartões (dois por linha no desktop) com data, horários de início/fim, autoria e resumo de presença.',
      bullets: [
        'Cada cartão mostra “{Etapa} · Dia {n} — {data}”, badge Finalizada, “Iniciada em ... · Finalizada em ...”, “Presentes: X · Ausentes: Y” e chips das pessoas com o status de presença.',
        'Chips verdes indicam Presente; vermelhos indicam Ausente; pessoas sem status aparecem com “Pendente”.',
        'O accordion é recolhido por padrão e usa aria-expanded para leitores de tela.',
        'Depois que todos os dias são concluídos, o cartão de conclusão mostra “Todas as etapas de campo foram concluídas” e a contagem de etapas finalizadas de total.',
      ],
      statuses: [
        {
          label: 'Finalizada',
          kind: 'Etapa concluída',
          meaning: 'O dia foi finalizado pelo Coordenador e está disponível na lista recolhível para consulta.',
          tone: 'emerald',
        },
        {
          label: 'Sem pessoas vinculadas',
          kind: 'Aviso',
          meaning: 'O dia foi finalizado sem pessoas escaladas; aparece o texto “Sem pessoas vinculadas.” no cartão de etapas concluídas.',
          tone: 'zinc',
        },
      ],
      actions: [
        {
          label: 'Etapas concluídas ({n})',
          location: 'Acima dos cartões de dias finalizados',
          behavior: 'Expande ou recolhe a lista de dias concluídos.',
        },
      ],
      tips: [
        {
          title: 'Auditoria de campo',
          body:
            'Cada etapa concluída preserva horários (com badge Manual quando registrados manualmente), autoria dos checkpoints e o resumo de presença, servindo de base para o histórico de status do evento e para o cálculo financeiro.',
        },
      ],
    },
  ],
};
