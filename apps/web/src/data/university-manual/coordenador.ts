import type { ManualModule } from './types';

export const moduleCoordenador: ManualModule = {
  slug: 'coordenador',
  order: 10,
  group: 'Operação',
  title: 'Coordenador',
  shortTitle: 'Coordenador',
  description:
    'Painel do Coordenador e detalhe do evento em campo: eventos atribuídos, botões para baixar a Lista de equipamentos em PDF e o Projeto técnico em PDF, etapa ativa uma por vez com Iniciar e Finalizar, lista de presença, inclusão de dia em campo e de pessoas com bloqueio de agenda em vermelho e cadeado.',
  icon: 'clipboard-check',
  accent: 'emerald',
  estimatedMinutes: 14,
  lastUpdated: '2026-12-29',
  whereToFind: [
    'Menu lateral → Coordenador',
    'Menu lateral → Coordenador → clique no evento que deseja acompanhar',
  ],
  whoCanAccess: [
    'Coordenadores de campo, produção, logística e gestores com acesso ao Coordenador',
    'Cada coordenador vê os eventos atribuídos a ele; quem recebeu a permissão de ver todos os eventos vê o painel completo e pode filtrar por coordenador',
    'Registrar início e fim de etapa, marcar presença e adicionar pessoas ou dias exige a permissão de gerenciamento do Coordenador',
  ],
  audiences: ['Coordenadores', 'Produção', 'Logística', 'Gestores'],
  overviewKeywords: [
    'coordenador',
    'painel do coordenador',
    'operação em campo',
    'etapas com vários dias',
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
      title: 'Painel do Coordenador',
      lead:
        'O Painel do Coordenador tem o subtítulo “Acompanhe os eventos atribuídos a você, registre os status de campo e mantenha a lista de presença atualizada.”. É a tela de entrada de quem coordena os eventos em campo.',
      paragraphs: [
        'O painel lista os eventos em que você atua como coordenador ou, para quem tem permissão de ver todos os eventos, todos os eventos da operação, organizados para o trabalho de campo. No topo ficam a busca por código, nome ou local, o botão Mostrar passados e, para quem pode ver todos os eventos, o filtro por Coordenador.',
        'Cada linha pode ser clicada e abre o detalhe do evento no Coordenador. No celular, a tabela vira cartões. Os dados são atualizados automaticamente quando a equipe, as listas ou a Logística mudam alguma informação.',
      ],
      images: [
        {
          id: 'coordenador-painel',
          file: 'coordenador.png',
          alt: 'Painel do Coordenador com busca, filtro, contador de eventos e tabela de eventos.',
          caption:
            'Painel do Coordenador: cabeçalho OPERAÇÃO EM CAMPO, busca por código, nome ou local, botão Mostrar passados, filtro por Coordenador (quando permitido) e tabela com DATA DO EVENTO, EVENTO, LOCAL, PRODUTOR, STATUS, CAMPO e AÇÃO.',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Buscar eventos do coordenador',
          type: 'Campo de texto (a busca acontece alguns instantes depois que você para de digitar)',
          required: 'Não',
          rules:
            'O texto de exemplo é “Buscar por código (ex.: E00001 ou 1), nome ou local...”. Aceita o código completo ou apenas o número do código.',
        },
        {
          name: 'Mostrar passados',
          type: 'Botão de ligar/desligar',
          required: 'Não',
          rules: 'Desligado por padrão: mostra apenas eventos futuros. Ligado inclui o histórico de eventos passados.',
        },
        {
          name: 'Coordenador',
          type: 'Campo de escolha',
          required: 'Não',
          rules:
            'Aparece apenas para quem pode ver todos os eventos. Opções “Todos os coordenadores” e os coordenadores cadastrados.',
        },
      ],
      bullets: [
        'Colunas da tabela no computador: DATA DO EVENTO, EVENTO (código como E00001, etiquetas de Viagem, andamento do evento e avisos, e o nome), LOCAL, PRODUTOR (com o nome do coordenador), STATUS, CAMPO (etapas concluídas em relação ao total, presentes, ausentes e vínculos) e AÇÃO (botão Abrir evento).',
        'No celular, a tabela mostra a data, o evento com o local, a fração de etapas, as etiquetas de andamento e avisos e o botão Abrir.',
        'O contador informa quantos eventos foram encontrados e o rodapé mostra “Última atualização:” com a data e a hora.',
        'Quando não há eventos, aparece “Nenhum evento encontrado”. Ligue Mostrar passados para consultar o histórico.',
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
          meaning: 'O dia de campo ainda não teve o registro de início.',
          tone: 'zinc',
        },
      ],
      actions: [
        {
          label: 'Atualizar',
          location: 'Cabeçalho do painel',
          behavior: 'Busca novamente a lista de eventos.',
        },
        {
          label: 'Abrir evento',
          location: 'Coluna AÇÃO ou clique na linha',
          behavior: 'Abre o detalhe do evento no Coordenador.',
        },
      ],
    },
    {
      id: 'detalhe-evento',
      title: 'Detalhe do evento no Coordenador',
      lead:
        'O detalhe concentra o cabeçalho do evento e a seção “Status de campo e lista de presença”. O cabeçalho mostra o código, a etiqueta Viagem, a data por extenso, o nome, o tipo e a linha do evento, as etiquetas de andamento e avisos, o local com endereço, o produtor, o coordenador e a janela logística.',
      paragraphs: [
        'No lado direito do cabeçalho ficam os botões para baixar: Lista de equipamentos (PDF), que fica desabilitado quando ainda não há equipamentos separados (a dica ao passar o mouse explica “Nenhum equipamento separado para este evento”), e Projeto técnico (PDF), que fica desabilitado quando a Logística ainda não enviou um projeto técnico.',
        'Logo abaixo, a seção de etapas mostra o progresso (por exemplo, “Etapa 2 de 5”) quando há dias cadastrados, o botão “+ Adicionar dia em campo” (para quem pode gerenciar o Coordenador) e o cartão da etapa ativa. O Coordenador trabalha com uma etapa por vez: sempre a primeira etapa ainda não finalizada, na ordem Montagem → Execução → Desmontagem.',
      ],
      images: [
        {
          id: 'coordenador-evento',
          file: 'coordenador-evento.png',
          alt: 'Detalhe do evento no Coordenador com botões para baixar PDFs, etapas, status de campo e lista de presença.',
          caption:
            'Detalhe do evento no Coordenador: cabeçalho com código, status, local, produtor, coordenador e janela logística; botões Lista de equipamentos (PDF) e Projeto técnico (PDF); seção Status de campo e lista de presença com a etapa ativa, a presença e o botão Adicionar pessoa.',
          viewport: 'computador',
        },
        {
          id: 'coordenador-celular',
          file: 'coordenador-mobile.png',
          alt: 'Detalhe do evento no Coordenador no celular com cartões de presença.',
          caption:
            'Detalhe do evento no Coordenador no celular: cabeçalho empilhado, botões para baixar PDFs ocupando a largura toda, etapa ativa e cartões de pessoas com os botões Presente e Ausente e o campo de observação.',
          viewport: 'celular',
        },
      ],
      actions: [
        {
          label: 'Voltar',
          location: 'Topo do detalhe',
          behavior: 'Volta para o Painel do Coordenador.',
        },
        {
          label: 'Atualizar',
          location: 'Topo do detalhe',
          behavior: 'Busca novamente os dados do evento.',
        },
        {
          label: 'Lista de equipamentos (PDF)',
          location: 'Cabeçalho do evento',
          behavior:
            'Gera e baixa o PDF consolidado dos equipamentos separados para o evento. Fica desabilitado quando ainda não há equipamentos separados.',
          conditions: 'Disponível depois que o Armazém separa equipamentos para o evento.',
        },
        {
          label: 'Projeto técnico (PDF) ou Projeto técnico v3 (PDF)',
          location: 'Cabeçalho do evento',
          behavior:
            'Baixa o PDF da versão atual do projeto técnico enviada pela Logística. O nome do botão mostra a versão quando existe (por exemplo, v3).',
          conditions: 'Fica desabilitado quando a Logística ainda não enviou o projeto técnico.',
        },
      ],
      commonErrors: [
        {
          question: '“Nenhum equipamento separado para este evento”',
          answer:
            'O PDF da Lista de equipamentos só é liberado depois que o Armazém separa equipamentos para o evento. Acompanhe o andamento na Logística ou no Armazém.',
        },
        {
          question: '“Nenhum projeto técnico enviado pela Logística”',
          answer:
            'A Logística precisa enviar uma versão do projeto técnico em PDF pelo botão Projeto técnico na tela de Logística.',
        },
        {
          question: 'O evento aparece somente para leitura',
          answer:
            'O seu perfil não tem a permissão de gerenciamento do Coordenador ou o evento não está atribuído a você. Sem essa permissão, os botões de status, presença e adicionar pessoa ficam ocultos ou desabilitados.',
        },
      ],
    },
    {
      id: 'etapas-checkpoints',
      title: 'Etapas, registros de início e fim e a regra de uma etapa por vez',
      lead:
        'O Coordenador só vê e opera o cartão da etapa ativa (o primeiro dia ainda não finalizado). Ao finalizar todos os dias, o cartão ativo some e aparece o cartão “Todas as etapas de campo foram concluídas”.',
      paragraphs: [
        'Cada dia de campo passa por Não iniciada → Em andamento → Finalizada. Para iniciar, o Coordenador clica em Iniciar Montagem (ou Iniciar Execução, Iniciar Desmontagem); para encerrar, Finalizar Montagem (ou Finalizar Execução, Finalizar Desmontagem). Quando o sistema permite registrar outro horário (opção “Permitir que o coordenador selecione outra data e hora ao atualizar status do evento” em Configurações → Geral), o clique abre a janela de confirmação com as opções Agora ou Outro horário.',
        'No modo Agora, o registro é gravado no horário atual. No modo Outro horário, informe a Data do registro e a Hora do registro. Registros com horário informado manualmente recebem a etiqueta “Manual” ao lado do horário na etapa. A mudança do registro faz o sistema recalcular o andamento do evento (Montagem, Execução ou Desmontagem iniciada ou finalizada, inclusive com a fração de dias em etapas com vários dias).',
      ],
      fields: [
        {
          name: 'Agora',
          type: 'Botão de opção na janela de registro',
          required: 'Escolher uma das opções',
          rules: '“Registrar no horário atual”. É a opção marcada quando a janela abre.',
        },
        {
          name: 'Outro horário',
          type: 'Botão de opção',
          required: 'Escolher uma das opções',
          rules: '“Informar data e hora manualmente”. Libera os campos Data do registro e Hora do registro.',
        },
        {
          name: 'Data do registro *',
          type: 'Calendário de seleção de data',
          required: 'Sim no modo Outro horário',
          rules: 'O texto de exemplo é “Selecionar data”.',
        },
        {
          name: 'Hora do registro (HH:MM) *',
          type: 'Campo de horário',
          required: 'Sim no modo Outro horário',
          rules: 'Usa o formato de horas e minutos (HH:MM). Mostra um erro se o formato ou o valor for inválido.',
        },
      ],
      actions: [
        {
          label: 'Iniciar Montagem / Iniciar Execução / Iniciar Desmontagem',
          location: 'Cartão Status da etapa',
          behavior:
            'Registra o início do dia ativo (no horário atual ou no horário informado). O dia passa para Em andamento e o andamento do evento é atualizado.',
        },
        {
          label: 'Finalizar Montagem / Finalizar Execução / Finalizar Desmontagem',
          location: 'Cartão Status da etapa',
          behavior:
            'Registra o fim do dia ativo. O dia vai para Etapas concluídas, o próximo dia entra como ativo e o andamento do evento avança (por exemplo, Montagem finalizada, Execução iniciada ou Aguardando conf. eqp.).',
        },
        {
          label: 'Confirmar',
          location: 'Rodapé da janela de registro',
          behavior: 'Confirma o registro no modo escolhido. Mostra o ícone de carregamento enquanto salva.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé da janela de registro',
          behavior: 'Fecha a janela sem registrar.',
        },
      ],
      statuses: [
        {
          label: 'Não iniciada',
          kind: 'Status da etapa',
          meaning: 'O dia ainda não teve o registro de início. O botão do cartão é Iniciar, seguido do nome da etapa.',
          tone: 'zinc',
        },
        {
          label: 'Em andamento',
          kind: 'Status da etapa',
          meaning:
            'O dia foi iniciado. O cartão mostra “Iniciada em” com data e hora, o autor e a etiqueta Manual quando o horário foi informado manualmente. O botão passa a ser Finalizar, seguido do nome da etapa.',
          tone: 'amber',
        },
        {
          label: 'Finalizada / Etapa finalizada',
          kind: 'Status da etapa',
          meaning:
            'O dia foi finalizado. Aparece “Finalizada em” com data e hora, o cartão ativo avança para o próximo dia e o dia fica listado em Etapas concluídas.',
          tone: 'emerald',
        },
        {
          label: 'Manual',
          kind: 'Etiqueta de registro',
          meaning: 'O registro foi feito com data e hora informadas manualmente em Outro horário, em vez do horário atual.',
          tone: 'amber',
        },
      ],
      commonErrors: [
        {
          question: 'A janela não abre ao clicar em Iniciar ou Finalizar',
          answer:
            'Quando a opção “Permitir que o coordenador selecione outra data e hora ao atualizar status do evento” está desligada em Configurações → Geral, o registro é gravado imediatamente no horário atual.',
        },
        {
          question: '“Use o formato HH:MM” ou data inválida',
          answer: 'Informe a data pelo calendário de seleção e a hora no formato de horas e minutos (por exemplo, 08:30).',
        },
      ],
      tips: [
        {
          title: 'Uma etapa ativa por vez',
          body:
            'Não é possível finalizar uma etapa posterior antes da anterior. Conclua os dias da fase atual para que o sistema libere a próxima fase e recalcule o status oficial do evento.',
        },
      ],
    },
    {
      id: 'presenca',
      title: 'Lista de presença e Adicionar pessoa em campo',
      lead:
        'A Lista de presença da etapa ativa mostra as pessoas vinculadas àquela data separadas em equipe regular e Equipe técnica de execução. Para cada pessoa, o Coordenador marca Presente ou Ausente e pode registrar uma observação.',
      paragraphs: [
        'O cartão da pessoa mostra as iniciais, o nome, a etiqueta “Adicionado em campo” (quando a pessoa foi incluída pelo Coordenador), os avisos informativos de agenda, a função e a etiqueta azul de Técnico de execução, além da observação da Logística. Ao marcar presença, a linha “Marcado por” com o nome e a data e hora registra quem marcou.',
        'Marcar Presente grava a presença e calcula o atraso em relação ao início real da etapa. O atraso aparece nas telas da Logística e de Equipe (por exemplo, a etiqueta “Atrasou 12 min”). Marcar Ausente registra a falta naquela etapa: os valores da etapa ficam zerados nas visões financeiras e a etiqueta de valores zerados aparece nas telas de equipe.',
        'A observação é salva ao sair do campo, ao pressionar Enter ou pelo botão Salvar observação. O limite é de 2000 caracteres e o texto de exemplo é “Observação opcional (atraso, substituição...)”.',
      ],
      fields: [
        {
          name: 'Observação de presença da pessoa',
          type: 'Campo de texto no cartão da pessoa',
          required: 'Não',
          rules:
            'Até 2000 caracteres. O texto de exemplo é “Observação opcional (atraso, substituição...)”. Salva ao sair do campo, ao pressionar Enter ou pelo botão Salvar observação.',
        },
        {
          name: 'Buscar pessoa em campo',
          type: 'Campo de texto na janela Adicionar pessoa em campo',
          required: 'Não',
          rules: 'O texto de exemplo é “Buscar pessoa por nome ou função...”. Filtra as pessoas que podem ser incluídas no dia ativo.',
        },
      ],
      actions: [
        {
          label: 'Presente',
          location: 'Cartão da pessoa (botão verde)',
          behavior:
            'Marca a presença na etapa, grava quem marcou e o horário e calcula o atraso em relação ao início real da etapa.',
        },
        {
          label: 'Ausente',
          location: 'Cartão da pessoa (botão vermelho)',
          behavior:
            'Marca falta na etapa. Os valores da pessoa naquela etapa ficam zerados nas visões de equipe e financeiro, e a falta aparece no detalhamento de ganhos e na regra de NF-e.',
        },
        {
          label: 'Salvar observação',
          location: 'Botão ao lado do campo de observação (aparece quando há alteração)',
          behavior: 'Salva a observação de presença da pessoa.',
        },
        {
          label: '+ Adicionar pessoa',
          location: 'Cabeçalho da Lista de presença',
          behavior:
            'Abre a janela Adicionar pessoa em campo para vincular pessoas àquela etapa. Pessoas com agenda bloqueada aparecem com cadeado vermelho e não podem ser adicionadas.',
        },
        {
          label: 'Adicionar',
          location: 'Cartão da pessoa candidata na janela Adicionar pessoa em campo',
          behavior:
            'Vincula a pessoa à etapa com a função escolhida. A pessoa entra marcada como “Adicionado em campo”. O botão fica desabilitado quando a agenda está bloqueada.',
        },
      ],
      statuses: [
        {
          label: 'Presente',
          kind: 'Presença',
          meaning: 'Presença confirmada. Pode mostrar a etiqueta de atraso quando marcada depois do início real da etapa.',
          tone: 'emerald',
        },
        {
          label: 'Ausente',
          kind: 'Presença',
          meaning:
            'Falta registrada na etapa. Os valores da etapa ficam zerados nas visões financeiras e o evento pode perder valor para NF-e.',
          tone: 'rose',
        },
        {
          label: 'Atrasou 12 min',
          kind: 'Atraso calculado',
          meaning:
            'Aparece nas telas de equipe e Logística quando a presença é marcada depois do início real da etapa. O tempo é calculado em minutos entre o início da etapa e a marcação da presença.',
          tone: 'amber',
        },
        {
          label: 'Adicionado em campo',
          kind: 'Origem da pessoa',
          meaning:
            'Pessoa incluída pelo Coordenador na etapa. Recebe a mesma etiqueta no quadro de Equipes da Logística.',
          tone: 'violet',
        },
        {
          label: 'Agenda bloqueada',
          kind: 'Bloqueio de agenda na janela de pessoa',
          meaning:
            'A pessoa candidata tem um bloqueio de agenda que cobre o período da etapa. Ela aparece em um cartão vermelho com etiqueta e cadeado vermelho de bloqueio, com os detalhes do período. O botão Adicionar fica vermelho, desabilitado, e não vincula a pessoa.',
          tone: 'rose',
        },
      ],
      commonErrors: [
        {
          question: '“Nenhuma pessoa elegível disponível para adicionar em campo.”',
          answer:
            'Não há pessoas com cargo ou função compatível disponíveis para aquela data: elas já estão em outra etapa, não têm função compatível ou estão com a agenda bloqueada.',
        },
        {
          question: 'A pessoa aparece em vermelho e não consigo adicionar',
          answer:
            'Ela tem um bloqueio de agenda no período da etapa. Os detalhes mostram o bloqueio; escolha outro dia ou outra pessoa. Os bloqueios são cadastrados em Meus Eventos → Bloquear agenda.',
        },
        {
          question: 'Marquei presença, mas o valor da pessoa não mudou',
          answer:
            'O valor muda apenas para Ausente, quando fica zerado. Presente mantém os valores; o atraso é só um indicativo nas telas de equipe e não altera valores automaticamente.',
        },
      ],
      tips: [
        {
          title: 'Adicionar pessoa depois do início',
          body:
            'Pessoas adicionadas pelo Coordenador entram com a etiqueta “Adicionado em campo”, aparecem no quadro de Equipes da Logística e entram normalmente no cálculo de ganhos em Meus Eventos.',
        },
      ],
    },
    {
      id: 'adicionar-dia',
      title: '+ Adicionar dia em campo',
      lead:
        'O botão “Adicionar dia em campo”, no cabeçalho da seção de etapas, permite ao Coordenador incluir um dia extra em uma etapa, mesmo depois que a Logística montou a equipe. O dia criado fica identificado como adicionado em campo e a numeração é reorganizada por data.',
      steps: [
        {
          title: 'Clique em + Adicionar dia em campo',
          description:
            'A janela abre com o texto “O dia será incluído na etapa escolhida e ficará identificado como adicionado em campo.”.',
        },
        {
          title: 'Escolha a etapa',
          description: 'Selecione Montagem, Execução ou Desmontagem nos três botões de etapa.',
        },
        {
          title: 'Informe a data e a hora',
          description:
            'Escolha a Data pelo calendário de seleção (texto de exemplo “Selecionar data”) e, se quiser, a Hora início no formato de horas e minutos (HH:MM).',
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
          type: 'Três botões de etapa (Montagem, Execução e Desmontagem)',
          required: 'Sim',
          rules: 'Define a fase em que o dia extra será criado. O padrão segue a etapa ativa atual.',
        },
        {
          name: 'Data *',
          type: 'Calendário de seleção de data',
          required: 'Sim',
          rules: 'O texto de exemplo é “Selecionar data”. O campo não pode ficar vazio; a data define a ordem dos dias da etapa.',
        },
        {
          name: 'Hora início (opcional)',
          type: 'Campo de horário (HH:MM)',
          required: 'Não',
          rules: 'O texto de exemplo é “HH:MM”. É opcional e pode ser preenchido depois na Logística.',
        },
      ],
      actions: [
        {
          label: 'Adicionar dia',
          location: 'Rodapé da janela',
          behavior: 'Cria o dia na etapa escolhida e mostra o erro de validação na própria janela.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé da janela',
          behavior: 'Fecha a janela sem criar o dia.',
        },
      ],
      tips: [
        {
          title: 'Criar uma nova etapa depois de tudo finalizado',
          body:
            'Mesmo quando aparece “Todas as etapas de campo foram concluídas”, use Adicionar dia em campo para registrar um dia extra. O evento pode voltar a ter uma etapa ativa e o andamento é recalculado.',
        },
      ],
    },
    {
      id: 'etapas-concluidas',
      title: 'Etapas concluídas',
      lead:
        'Quando existe ao menos um dia finalizado, aparece a lista recolhível “Etapas concluídas”, com a quantidade de dias. Ao abrir, os dias finalizados são exibidos em cartões (dois por linha no computador) com data, horários de início e fim, autoria e resumo de presença.',
      bullets: [
        'Cada cartão mostra o nome da etapa, o número do dia e a data; a etiqueta Finalizada; “Iniciada em” e “Finalizada em” com data e hora; “Presentes:” e “Ausentes:” com as quantidades; e as etiquetas das pessoas com o status de presença.',
        'Etiquetas verdes indicam Presente; vermelhas indicam Ausente; pessoas ainda sem marcação aparecem como “Pendente”.',
        'A lista fica recolhida por padrão e pode ser aberta ou fechada pelo botão, que informa aos leitores de tela se está aberta ou fechada.',
        'Depois que todos os dias são concluídos, o cartão de conclusão mostra “Todas as etapas de campo foram concluídas” e a contagem de etapas finalizadas em relação ao total.',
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
          meaning:
            'O dia foi finalizado sem pessoas escaladas. Aparece o texto “Sem pessoas vinculadas.” no cartão de etapas concluídas.',
          tone: 'zinc',
        },
      ],
      actions: [
        {
          label: 'Etapas concluídas',
          location: 'Acima dos cartões de dias finalizados',
          behavior: 'Abre ou recolhe a lista de dias concluídos.',
        },
      ],
      tips: [
        {
          title: 'Histórico de campo',
          body:
            'Cada etapa concluída guarda os horários (com a etiqueta Manual quando registrados manualmente), quem registrou o início e o fim e o resumo de presença. Essas informações servem de base para o histórico de status do evento e para o cálculo financeiro.',
        },
      ],
    },
  ],
};
