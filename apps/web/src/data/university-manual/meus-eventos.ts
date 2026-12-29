import type { ManualModule } from './types';

export const moduleMeusEventos: ManualModule = {
  slug: 'meus-eventos',
  order: 4,
  group: 'Comercial e Planejamento',
  title: 'Meus Eventos',
  shortTitle: 'Meus Eventos',
  description:
    'Minha agenda de trabalho: consulte os eventos em que você atuou, veja quanto ganhou por evento e por etapa, bloqueie períodos indisponíveis e envie NF-e com conferência automática.',
  icon: 'calendar-user',
  accent: 'amber',
  estimatedMinutes: 11,
  lastUpdated: '2026-12-29',
  routes: ['/meus-eventos'],
  permissions: ['Rota autenticada (sem permissão específica)', 'Ações de NF-e conforme vínculo do usuário'],
  audiences: ['Equipe de campo', 'Coordenadores', 'Colaboradores que emitem NF-e'],
  overviewKeywords: [
    'meus eventos',
    'minha agenda',
    'valor total ganho',
    'falta',
    'faltas parciais',
    'cachê',
    'bloquear agenda',
    'agenda bloqueada',
    'envio de nf-e',
    'reenviar nf-e',
    'nota fiscal',
    'conferência automática',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral do Meus Eventos',
      lead:
        'A tela Meus Eventos (rota /meus-eventos) tem o eyebrow MINHA AGENDA e a descrição “Eventos em que você atuou e o valor total ganho no período.”. Ela funciona como sua agenda pessoal de trabalho, espelho dos eventos em que você foi escalado ou atuou como coordenador.',
      paragraphs: [
        'No topo ficam o botão Bloquear agenda e, abaixo, os filtros de busca/mês/ano. Em seguida aparecem o painel Agenda bloqueada, o painel Envio de NF-e e a lista de eventos do período (tabela no desktop e cartões no celular).',
        'Cada evento mostra a Data do evento, o Nome do evento com o código (ex.: E00001), o Valor total ganho e o status da NF-e quando houver. Eventos com falta em alguma etapa recebem indicações específicas e não podem ser selecionados para NF-e quando o valor é zero.',
        'A tela é atualizada por SSE no domínio my_events: mudanças de escala, presença, status de campo, conferência de retorno e revisão de NF-e aparecem sem recarregar. O botão Bloquear agenda alimenta a Agenda de Eventos global com blocos azuis.',
      ],
      images: [
        {
          id: 'meus-eventos-desktop',
          file: 'meus-eventos.png',
          alt: 'Tela Meus Eventos com filtros, Agenda bloqueada, painel de Envio de NF-e e tabela de eventos.',
          caption:
            'Meus Eventos em desktop: cabeçalho MINHA AGENDA com o botão Bloquear agenda, filtros de busca/Mês/Ano, painel Agenda bloqueada, painel Envio de NF-e e a tabela com Data do evento, Nome do evento e Valor total ganho.',
          viewport: 'desktop',
        },
        {
          id: 'meus-eventos-mobile',
          file: 'meus-eventos-mobile.png',
          alt: 'Meus Eventos em celular com cartões de eventos e seleção para NF-e.',
          caption:
            'Meus Eventos em celular (390x844): os eventos viram cartões empilhados, com caixa de seleção, badge de NF-e, valor ganho e acesso ao detalhamento de ganhos.',
          viewport: 'mobile',
        },
      ],
      callout: {
        title: 'Quem vê o quê',
        body:
          'Você vê apenas os eventos em que participou (escalas de equipe, funções técnicas ou coordenação) e os bloqueios da sua própria agenda. Coordenadores também visualizam os eventos em que atuam na coordenação.',
        tone: 'amber',
      },
    },
    {
      id: 'filtros',
      title: 'Busca, Mês e Ano',
      lead:
        'Os filtros ficam em uma barra no topo da lista e combinam busca textual com período de referência.',
      fields: [
        {
          name: 'Buscar',
          type: 'Campo de texto',
          required: 'Não',
          rules:
            'Placeholder “Buscar por código (ex.: E00001 ou 1) ou nome do evento...”. Aceita código completo ou código seco e nome do evento. A lista é filtrada localmente após o carregamento.',
        },
        {
          name: 'Mês',
          type: 'Seletor de mês',
          required: 'Não',
          rules:
            'Opções Todos os meses e Janeiro a Dezembro. Define o mês de referência usado para listar eventos e para o envio de NF-e. Ao trocar o mês, o ano é ajustado quando necessário.',
        },
        {
          name: 'Ano',
          type: 'Seletor de ano',
          required: 'Sim (padrão: ano atual)',
          rules:
            'Lista os anos disponíveis para seleção (ano atual e vizinhos). Muda o período consultado e é enviado como referenceYear no envio de NF-e.',
        },
      ],
      bullets: [
        'O período selecionado (Mês/Ano) vale tanto para os ganhos exibidos quanto para o agrupamento da NF-e.',
        'O rodapé da lista mostra a quantidade de eventos e o Total no período.',
      ],
    },
    {
      id: 'bloquear-agenda',
      title: 'Agenda bloqueada e Bloquear agenda',
      lead:
        'O painel Agenda bloqueada lista os períodos em que a sua agenda fica indisponível. Esses bloqueios aparecem em azul na Agenda de Eventos global e impedem que você seja incluído em etapas de campo no período.',
      steps: [
        {
          title: 'Clique em Bloquear agenda',
          description:
            'O botão fica no cabeçalho da página (ícone de calendário com +). Abre o diálogo Bloquear agenda com o texto “Escolha o período em que sua agenda ficará indisponível. O bloqueio aparece em azul na Agenda de Eventos.”.',
        },
        {
          title: 'Informe o período',
          description:
            'Selecione a Data inicial e a Data final nos seletores de data (DatePicker). A data final deve ser igual ou posterior à data inicial.',
        },
        {
          title: 'Adicione uma observação',
          description:
            'O campo Observação (opcional) aceita até 2000 caracteres, com placeholder “Ex.: viagem, folga, compromisso externo...”.',
        },
        {
          title: 'Confirme o bloqueio',
          description:
            'Clique em Confirmar bloqueio. O período passa a aparecer no painel Agenda bloqueada e na Agenda de Eventos como “Agenda bloqueada”.',
        },
        {
          title: 'Remover um bloqueio',
          description:
            'No painel Agenda bloqueada, cada período tem o botão Remover bloqueio. A remoção libera novamente a sua agenda para o período.',
        },
      ],
      fields: [
        {
          name: 'Data inicial',
          type: 'Seletor de data (DatePicker)',
          required: 'Sim',
          rules:
            'Placeholder “Selecione a data inicial”. Define o primeiro dia do bloqueio (inclusive).',
        },
        {
          name: 'Data final',
          type: 'Seletor de data (DatePicker)',
          required: 'Sim',
          rules:
            'Placeholder “Selecione a data final”. Deve ser igual ou posterior à Data inicial; erro “A data final deve ser igual ou posterior à data inicial.”.',
        },
        {
          name: 'Observação (opcional)',
          type: 'Área de texto',
          required: 'Não',
          rules:
            'Máximo de 2000 caracteres. Exibida abaixo do período no painel Agenda bloqueada.',
        },
      ],
      actions: [
        {
          label: 'Bloquear agenda',
          location: 'Cabeçalho da página Meus Eventos',
          behavior: 'Abre o diálogo para cadastrar um novo período indisponível.',
        },
        {
          label: 'Confirmar bloqueio',
          location: 'Rodapé do diálogo Bloquear agenda',
          behavior:
            'Salva o bloqueio e atualiza o painel Agenda bloqueada. Exibe erro inline quando a validação falha.',
        },
        {
          label: 'Remover bloqueio',
          location: 'Cada linha do painel Agenda bloqueada',
          behavior:
            'Remove o bloqueio após confirmação da API. O botão mostra spinner enquanto a remoção está em andamento.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé do diálogo Bloquear agenda',
          behavior: 'Fecha o diálogo sem salvar.',
        },
      ],
      statuses: [
        {
          label: 'Agenda bloqueada',
          kind: 'Linha da Agenda de Eventos',
          meaning:
            'Linha azul (BLUE_BLOCKED) exibida na Agenda de Eventos para o período bloqueado, com o nome do usuário na coluna Coordenador e “AGENDA BLOQUEADA” nas demais colunas.',
          when: 'Enquanto existir um bloqueio cobrindo a data.',
          tone: 'sky',
        },
      ],
      commonErrors: [
        {
          question: '“A data final deve ser igual ou posterior à data inicial.”',
          answer: 'Escolha uma Data final igual ou depois da Data inicial.',
        },
        {
          question: '“Nenhum bloqueio de agenda cadastrado.”',
          answer: 'Você ainda não possui períodos bloqueados. Use o botão Bloquear agenda para adicionar o primeiro.',
        },
      ],
    },
    {
      id: 'tabela-valores',
      title: 'Lista de eventos, Valor total ganho, Falta e detalhamento',
      lead:
        'A lista de eventos é a tabela principal no desktop e vira cartões no celular. Cada linha traz a caixa de seleção para NF-e, a data, o código e nome do evento, o status da NF-e, o valor total ganho e as indicações de falta.',
      bullets: [
        'Data do evento: exibida em formato brasileiro (dd/mm/aaaa).',
        'Nome do evento: mostra o código do evento (ex.: E00001) em destaque mono e o nome completo; linhas com NF-e aprovada ficam esverdeadas e linhas em revisão ficam azuladas.',
        'Valor total ganho: valor somado das etapas de campo (Montagem, Execução e Desmontagem) mais a coordenação, quando houver. O rodapé mostra o Total no período.',
        'Falta: quando todas as etapas do evento foram marcadas como falta, o valor aparece como pill vermelha “Falta” (sem valor para NF-e) e a linha fica bloqueada para seleção.',
        'Faltas parciais: quando apenas algumas etapas foram marcadas como falta, o valor das etapas faltantes é zerado, o total é exibido normalmente e um micro-badge vermelho indica “{n} falta(s)” ao lado do valor.',
        'Status da NF-e: cada linha pode exibir a badge NF-e em revisão, NF-e aprovada ou NF-e recusada; quando recusada com motivo, o motivo aparece abaixo do nome do evento.',
        'Clique na linha (ou Enter) para abrir o diálogo de detalhamento de ganhos do evento.',
        'Detalhe de etapas e atrasos: o detalhamento mostra cada fase com presença, valores e observações; atrasos registrados na lista de presença aparecem no quadro de Equipes (ex.: “Atrasou 15 min”) e as faltas aparecem como “Falta nesta etapa — valores zerados”.',
      ],
      images: [
        {
          id: 'meus-eventos-nfe-panel',
          file: 'meus-eventos-nfe.png',
          alt: 'Painel Envio de NF-e com eventos selecionados, valor esperado e anexo de PDF.',
          caption:
            'Painel Envio de NF-e: mostra a quantidade de eventos selecionados, o Valor esperado da NF-e, o campo Anexar NF-e (somente PDF, máx. 10 MB) e o botão Enviar NF-e.',
          viewport: 'desktop',
        },
      ],
      steps: [
        {
          title: 'Abra o detalhamento de ganhos',
          description:
            'Clique em qualquer evento da lista (ou pressione Enter com foco na linha) para abrir o diálogo de ganhos.',
        },
        {
          title: 'Confira as etapas',
          description:
            'O diálogo detalha MONTAGEM, EXECUÇÃO e DESMONTAGEM com os valores de Cachê, Adicional de viagem, Outros adicionais e Subtotal. Etapas com falta exibem a badge “Falta nesta etapa — valores zerados”.',
        },
        {
          title: 'Veja a equipe técnica e a coordenação',
          description:
            'A seção Equipe técnica de execução lista os demais integrantes; quando você coordena o evento, aparece o cartão Coordenação do evento com o Valor recebido pela coordenação.',
        },
        {
          title: 'Feche o detalhamento',
          description:
            'O rodapé mostra o Total ganho no evento e o botão Fechar.',
        },
      ],
      statuses: [
        {
          label: 'Falta',
          kind: 'Valor do evento',
          meaning:
            'Todas as etapas foram marcadas como falta: o evento não tem valor a faturar e não pode ser selecionado para NF-e.',
          when: 'Quando todas as etapas do evento estão com presença Ausente.',
          tone: 'rose',
        },
        {
          label: '{n} falta(s)',
          kind: 'Micro-badge de falta parcial',
          meaning:
            'Indica que {n} etapa(s) tiveram falta; apenas os valores dessas etapas foram zerados e o restante continua faturável.',
          when: 'Quando existe ao menos uma etapa com falta e o evento não é 100% falta.',
          tone: 'rose',
        },
        {
          label: 'Falta nesta etapa — valores zerados',
          kind: 'Detalhamento de ganhos',
          meaning: 'A fase (Montagem, Execução ou Desmontagem) foi marcada como ausente e seus valores são zero.',
          tone: 'rose',
        },
      ],
      commonErrors: [
        {
          question: 'O evento não pode ser marcado para NF-e',
          answer:
            'A caixa de seleção fica desabilitada quando o evento está bloqueado por uma NF-e em revisão/aprovada ou quando todas as etapas são falta (sem valor para NF-e). Passe o mouse sobre o ícone para ver o motivo.',
        },
        {
          question: 'O valor do evento diminuiu depois da lista de presença',
          answer:
            'Etapas marcadas como Ausente têm os valores zerados. Faltas parciais zeram apenas a fase ausente e exibem o micro-badge “{n} falta(s)” ao lado do valor.',
        },
      ],
    },
    {
      id: 'envio-nfe',
      title: 'Envio de NF-e e conferência automática',
      lead:
        'O painel Envio de NF-e permite selecionar eventos realizados do período, anexar o PDF da nota fiscal e acompanhar a conferência automática de Nome do Emissor, CNPJ do Emissor, CNPJ do Tomador e Valor Total.',
      paragraphs: [
        'Ao carregar a página, eventos elegíveis (do período, sem falta total e sem NF-e em revisão ou aprovada) são pré-selecionados automaticamente; você pode desmarcar ou remarcar manualmente. O botão Limpar seleção desmarca todos.',
        'O envio é bloqueado quando não há eventos selecionados ou quando não há arquivo PDF anexado. O servidor revalida todos os eventos, recalcula o valor esperado e executa a conferência automática do PDF antes de responder.',
      ],
      fields: [
        {
          name: 'Seleção de eventos (caixas de seleção)',
          type: 'Checkbox por evento e Selecionar todos disponíveis',
          required: 'Sim para enviar',
          rules:
            'Eventos bloqueados por NF-e em revisão/aprovada não podem ser selecionados; eventos 100% falta não têm valor para NF-e. O contador “{n} evento(s) selecionado(s)” e o “Valor esperado da NF-e” recalculam a cada seleção.',
        },
        {
          name: 'Anexar NF-e (somente PDF, máx. 10 MB)',
          type: 'Campo de arquivo',
          required: 'Sim para enviar',
          rules:
            'Aceita somente .pdf com conteúdo iniciado em %PDF-. Validações: “Selecione apenas arquivo PDF (.pdf).”, “O PDF deve ter no máximo 10 MB.”, MIME application/pdf e assinatura do arquivo. Exibe nome e tamanho do arquivo.',
        },
      ],
      actions: [
        {
          label: 'Limpar seleção',
          location: 'Cabeçalho do painel Envio de NF-e',
          behavior: 'Desmarca todos os eventos selecionados; desabilitado quando nada está selecionado ou durante o envio.',
        },
        {
          label: 'Enviar NF-e',
          location: 'Painel Envio de NF-e',
          behavior:
            'Envia os eventos selecionados e o PDF (multipart) para /api/private/my-events/invoices. Muda para “Enviando NF-e...” e desabilita enquanto envia. O resultado aparece no Painel de resultado da conferência.',
          conditions:
            'Habilitado apenas com ao menos 1 evento selecionado e arquivo PDF anexado, fora de um envio em andamento.',
        },
        {
          label: 'Selecionar todos disponíveis',
          location: 'Cabeçalho da tabela/cartões de eventos',
          behavior: 'Marca todos os eventos elegíveis (não bloqueados e com valor).',
        },
        {
          label: 'Reenviar NF-e',
          location: 'Painel Resultado da conferência da NF-e',
          behavior:
            'Abre o diálogo Reenviar NF-e somente quando a NF-e está Em revisão e a conferência automática acusou Divergência ou PDF sem texto legível. Envia um novo PDF substituindo o anterior (mesmos eventos e valor esperado).',
        },
        {
          label: 'Ver NF-e',
          location: 'Painel Resultado da conferência da NF-e',
          behavior: 'Abre o PDF armazenado enquanto o arquivo existir (hasFile).',
        },
        {
          label: 'Confirmar reenvio',
          location: 'Rodapé do diálogo Reenviar NF-e',
          behavior:
            'Envia o novo PDF; o arquivo anterior é excluído automaticamente do servidor. Em conflito 409 (por exemplo, NF-e já revisada), recarrega os dados e informa o motivo.',
        },
      ],
      statuses: [
        {
          label: 'NF-e em revisão',
          kind: 'Status da NF-e',
          meaning: 'NF-e enviada e aguardando aprovação/recusa do Adm/Financeiro. Os eventos ficam vinculados e bloqueados para novo envio.',
          when: 'Status IN_REVIEW. Pode vir acompanhada de “NF-e em revisão · Divergência” ou “NF-e em revisão · Sem texto legível”.',
          tone: 'sky',
        },
        {
          label: 'NF-e em revisão · Divergência',
          kind: 'Status da NF-e',
          meaning: 'A conferência automática encontrou divergência em ao menos uma das quatro checagens (Emissor, CNPJ do Emissor, CNPJ do Tomador ou Valor Total).',
          when: 'Status IN_REVIEW + autoCheckStatus DIVERGENT. Permite reenvio pelo colaborador antes da análise do Financeiro.',
          tone: 'rose',
        },
        {
          label: 'NF-e em revisão · Sem texto legível',
          kind: 'Status da NF-e',
          meaning: 'O PDF parece escaneado ou sem texto extraível; a NF-e foi encaminhada para conferência manual do Adm/Financeiro.',
          when: 'Status IN_REVIEW + autoCheckStatus UNREADABLE. Permite reenvio.',
          tone: 'amber',
        },
        {
          label: 'NF-e aprovada',
          kind: 'Status da NF-e',
          meaning: 'NF-e aprovada pelo Adm/Financeiro. Os eventos seguem vinculados e não podem ser reenviados.',
          when: 'Status APPROVED. Linha esverdeada na lista.',
          tone: 'emerald',
        },
        {
          label: 'NF-e recusada',
          kind: 'Status da NF-e',
          meaning: 'NF-e recusada pelo Adm/Financeiro com motivo obrigatório. Os eventos são desbloqueados para um novo envio e o PDF é removido.',
          when: 'Status REJECTED. Exibe “NF-e recusada pelo Adm/Financeiro: {motivo}” e a pill “PDF removido após recusa”.',
          tone: 'rose',
        },
        {
          label: 'Conferida automaticamente — aguardando aprovação do Financeiro',
          kind: 'Resultado da conferência',
          meaning: 'As quatro checagens passaram (MATCHED) e a NF-e aguarda a decisão humana do Adm/Financeiro.',
          when: 'Status IN_REVIEW + autoCheckStatus MATCHED.',
          tone: 'emerald',
        },
      ],
      steps: [
        {
          title: 'Selecione os eventos do período',
          description:
            'Confira os eventos pré-selecionados e ajuste as caixas de seleção. O contador e o Valor esperado da NF-e são atualizados na hora.',
        },
        {
          title: 'Anexe o PDF da NF-e',
          description:
            'Clique em Anexar NF-e, escolha um arquivo PDF de até 10 MB. O nome e o tamanho são exibidos; mensagens de erro aparecem em vermelho quando o arquivo é inválido.',
        },
        {
          title: 'Clique em Enviar NF-e',
          description:
            'A API valida o arquivo, os eventos e a duplicidade. Cada evento já em NF-e em revisão/aprovada gera conflito 409; evento só com faltas gera erro 400.',
        },
        {
          title: 'Confira o resultado da conferência',
          description:
            'O painel Resultado da conferência da NF-e mostra o título, a badge de status, a headline, o motivo da recusa (quando houver), as quatro checagens e as ações Reenviar NF-e / Ver NF-e.',
        },
        {
          title: 'Reenvie se necessário',
          description:
            'Se a NF-e estiver Em revisão com divergência ou PDF sem texto legível, use Reenviar NF-e. O diálogo mostra o resumo, as divergências da tentativa anterior e o aviso de que o PDF anterior será excluído ao reenviar.',
        },
      ],
      commonErrors: [
        {
          question: '“Selecione apenas arquivo PDF (.pdf).”',
          answer: 'Anexe um arquivo com extensão .pdf e conteúdo PDF válido. Outros formatos não são aceitos.',
        },
        {
          question: '“O PDF deve ter no máximo 10 MB.”',
          answer: 'Comprima o PDF da nota fiscal ou divida o arquivo antes de anexar.',
        },
        {
          question: '“Um ou mais eventos selecionados já possuem NF-e em revisão ou aprovada.”',
          answer:
            'Remova da seleção os eventos bloqueados (ícone de cadeado na caixa de seleção) ou aguarde a decisão do Adm/Financeiro.',
        },
        {
          question: '“Não é possível enviar NF-e para o evento {código} porque todas as etapas foram marcadas como falta e não há valor a faturar.”',
          answer: 'O evento 100% falta não gera valor para NF-e e não pode ser selecionado.',
        },
        {
          question: '“Você só pode enviar NF-e para eventos próprios.”',
          answer: 'A seleção contém evento em que você não atuou ou que foi removido da sua agenda; recarregue a página e tente novamente.',
        },
        {
          question: '“Esta NF-e já foi revisada pelo Adm/Financeiro e não pode ser reenviada.”',
          answer: 'Após aprovação ou recusa, a NF-e não aceita reenvio. Se foi recusada, os eventos foram desbloqueados e você deve enviar uma nova NF-e.',
        },
      ],
      tips: [
        {
          title: 'Conferência automática x manual',
          body:
            'Quando o PDF não tem texto legível (por exemplo, digitalizado como imagem), a NF-e vai para conferência manual do Adm/Financeiro e você pode optar por reenviar um PDF pesquisável.',
        },
        {
          title: 'CNPJ do Tomador',
          body:
            'A checagem do Tomador compara com o CNPJ cadastrado em Configurações → Geral → CNPJ da empresa (Tomador NF-e). Se a empresa ainda não configurou o CNPJ, a checagem falha com aviso indicando Configurações → Geral.',
        },
        {
          title: 'Reenvio mantém tudo',
          body:
            'Ao reenviar, os mesmos eventos, o valor esperado e o mês/ano de referência são mantidos. O PDF anterior é excluído automaticamente do servidor.',
        },
      ],
    },
  ],
};
