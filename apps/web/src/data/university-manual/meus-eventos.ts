import type { ManualModule } from './types';

export const moduleMeusEventos: ManualModule = {
  slug: 'meus-eventos',
  order: 4,
  group: 'Comercial e Planejamento',
  title: 'Meus Eventos',
  shortTitle: 'Meus Eventos',
  description:
    'Sua agenda de trabalho: veja os eventos em que você atuou, quanto ganhou em cada evento e etapa, bloqueie dias indisponíveis e envie a NF-e com conferência automática.',
  icon: 'calendar-user',
  accent: 'amber',
  estimatedMinutes: 11,
  lastUpdated: '2026-12-29',
  whereToFind: ['Menu lateral → Meus Eventos'],
  whoCanAccess: [
    'Qualquer pessoa com acesso ao Portal ONE',
    'Você vê apenas os eventos em que foi escalado ou em que coordenou, além dos seus próprios bloqueios de agenda',
  ],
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
    'envio de NF-e',
    'reenviar NF-e',
    'nota fiscal',
    'conferência automática',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral do Meus Eventos',
      lead:
        'A tela Meus Eventos tem o subtítulo MINHA AGENDA e a descrição “Eventos em que você atuou e o valor total ganho no período.”. Ela funciona como a sua agenda pessoal de trabalho: mostra os eventos em que você foi escalado ou atuou como coordenador.',
      paragraphs: [
        'No topo fica o botão Bloquear agenda. Abaixo estão os filtros de busca, mês e ano; depois vêm o painel Agenda bloqueada, o painel Envio de NF-e e a lista de eventos do período (em tabela no computador e em cartões no celular).',
        'Cada evento mostra a Data do evento, o Nome do evento com o código (ex.: E00001), o Valor total ganho e o status da NF-e quando existir. Eventos com falta em alguma etapa recebem avisos próprios e não podem ser marcados para NF-e quando o valor é zero.',
        'A tela se atualiza sozinha quando alguém muda a sua escala, a presença, o status de campo, a conferência de retorno ou a análise de uma NF-e. O botão Bloquear agenda também coloca os seus períodos indisponíveis na Agenda de Eventos geral, em linhas azuis.',
      ],
      images: [
        {
          id: 'meus-eventos-computador',
          file: 'meus-eventos.png',
          alt: 'Tela Meus Eventos com filtros, Agenda bloqueada, painel de Envio de NF-e e tabela de eventos.',
          caption:
            'Meus Eventos no computador: no cabeçalho MINHA AGENDA fica o botão Bloquear agenda; abaixo aparecem os filtros de busca, Mês e Ano, o painel Agenda bloqueada, o painel Envio de NF-e e a tabela com Data do evento, Nome do evento e Valor total ganho.',
          viewport: 'computador',
        },
        {
          id: 'meus-eventos-celular',
          file: 'meus-eventos-mobile.png',
          alt: 'Meus Eventos no celular com cartões de eventos e seleção para NF-e.',
          caption:
            'Meus Eventos no celular: os eventos aparecem em cartões empilhados, com caixa de seleção, etiqueta de NF-e, valor ganho e acesso ao detalhamento de ganhos.',
          viewport: 'celular',
        },
      ],
      callout: {
        title: 'Quem vê o quê',
        body:
          'Você vê apenas os eventos em que participou (escalas de equipe, funções técnicas ou coordenação) e os bloqueios da sua própria agenda.',
        tone: 'amber',
      },
    },
    {
      id: 'filtros',
      title: 'Busca, Mês e Ano',
      lead: 'Os filtros ficam em uma barra no topo da lista e combinam a busca por texto com o período escolhido.',
      fields: [
        {
          name: 'Buscar',
          type: 'Campo de texto',
          required: 'Não',
          rules:
            'O texto de exemplo é “Buscar por código (ex.: E00001 ou 1) ou nome do evento...”. Você pode digitar o código completo, apenas o número do código ou parte do nome do evento.',
        },
        {
          name: 'Mês',
          type: 'Campo de escolha',
          required: 'Não',
          rules:
            'Opções: Todos os meses e Janeiro a Dezembro. Define o mês usado para listar os eventos e para o envio de NF-e. Ao trocar o mês, o ano se ajusta quando necessário.',
        },
        {
          name: 'Ano',
          type: 'Campo de escolha',
          required: 'Sim (vem preenchido com o ano atual)',
          rules:
            'Mostra os anos disponíveis para escolha (o ano atual e os próximos). Muda o período consultado e é o ano usado na NF-e.',
        },
      ],
      bullets: [
        'O Mês e o Ano escolhidos valem tanto para os ganhos mostrados quanto para o agrupamento da NF-e.',
        'No rodapé da lista aparecem a quantidade de eventos e o Total no período.',
      ],
    },
    {
      id: 'bloquear-agenda',
      title: 'Agenda bloqueada e Bloquear agenda',
      lead:
        'O painel Agenda bloqueada mostra os períodos em que a sua agenda fica indisponível. Esses bloqueios aparecem em azul na Agenda de Eventos geral e impedem que você seja escalado em etapas de campo naquele período.',
      steps: [
        {
          title: 'Clique em Bloquear agenda',
          description:
            'O botão fica no cabeçalho da página, com um ícone de calendário e sinal de mais. Abre a janela Bloquear agenda com o texto “Escolha o período em que sua agenda ficará indisponível. O bloqueio aparece em azul na Agenda de Eventos.”.',
        },
        {
          title: 'Informe o período',
          description:
            'Escolha a Data inicial e a Data final no calendário. A data final precisa ser igual ou depois da data inicial.',
        },
        {
          title: 'Adicione uma observação',
          description:
            'O campo Observação (opcional) aceita até 2000 caracteres. O texto de exemplo é “Ex.: viagem, folga, compromisso externo...”.',
        },
        {
          title: 'Confirme o bloqueio',
          description:
            'Clique em Confirmar bloqueio. O período aparece no painel Agenda bloqueada e na Agenda de Eventos como “Agenda bloqueada”.',
        },
        {
          title: 'Remover um bloqueio',
          description:
            'No painel Agenda bloqueada, cada período tem o botão Remover bloqueio. Ao remover, a sua agenda volta a ficar disponível naquele período.',
        },
      ],
      fields: [
        {
          name: 'Data inicial',
          type: 'Calendário de seleção de data',
          required: 'Sim',
          rules: 'O texto de exemplo é “Selecione a data inicial”. Define o primeiro dia do bloqueio, incluindo esse dia.',
        },
        {
          name: 'Data final',
          type: 'Calendário de seleção de data',
          required: 'Sim',
          rules:
            'O texto de exemplo é “Selecione a data final”. Precisa ser igual ou depois da Data inicial. Se ficar antes, aparece o aviso “A data final deve ser igual ou posterior à data inicial.”.',
        },
        {
          name: 'Observação (opcional)',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Máximo de 2000 caracteres. Aparece abaixo do período no painel Agenda bloqueada.',
        },
      ],
      actions: [
        {
          label: 'Bloquear agenda',
          location: 'Cabeçalho da página Meus Eventos',
          behavior: 'Abre a janela para cadastrar um novo período indisponível.',
        },
        {
          label: 'Confirmar bloqueio',
          location: 'Rodapé da janela Bloquear agenda',
          behavior: 'Salva o bloqueio e atualiza o painel Agenda bloqueada. Se algum campo estiver errado, mostra o erro na própria janela.',
        },
        {
          label: 'Remover bloqueio',
          location: 'Cada período do painel Agenda bloqueada',
          behavior: 'Remove o bloqueio depois de confirmar. O botão mostra um ícone de carregamento enquanto a remoção está em andamento.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé da janela Bloquear agenda',
          behavior: 'Fecha a janela sem salvar.',
        },
      ],
      statuses: [
        {
          label: 'Agenda bloqueada',
          kind: 'Linha da Agenda de Eventos',
          meaning:
            'Linha azul na Agenda de Eventos para o período bloqueado. O nome da pessoa aparece na coluna Coordenador e as demais colunas mostram “AGENDA BLOQUEADA”.',
          when: 'Enquanto existir um bloqueio cobrindo aquela data.',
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
          answer: 'Você ainda não tem nenhum período bloqueado. Use o botão Bloquear agenda para adicionar o primeiro.',
        },
      ],
    },
    {
      id: 'tabela-valores',
      title: 'Lista de eventos, Valor total ganho, Falta e detalhamento',
      lead:
        'A lista de eventos é uma tabela no computador e vira cartões no celular. Cada linha traz a caixa de seleção para NF-e, a data, o código e o nome do evento, o status da NF-e, o valor total ganho e os avisos de falta.',
      bullets: [
        'Data do evento: aparece no formato brasileiro (dia/mês/ano).',
        'Nome do evento: mostra o código do evento (ex.: E00001) em destaque e o nome completo. Linhas com NF-e aprovada ficam esverdeadas e linhas em revisão ficam azuladas.',
        'Valor total ganho: soma das etapas de campo (Montagem, Execução e Desmontagem) mais a coordenação, quando houver. No rodapé aparece o Total no período.',
        'Falta: quando todas as etapas do evento foram marcadas como falta, o valor aparece como um aviso vermelho “Falta” (sem valor para NF-e) e a linha fica bloqueada para seleção.',
        'Faltas parciais: quando só algumas etapas foram marcadas como falta, os valores dessas etapas ficam zerados, o total aparece normalmente e um selo vermelho mostra a quantidade de faltas (ex.: “1 falta”) ao lado do valor.',
        'Status da NF-e: cada linha pode mostrar NF-e em revisão, NF-e aprovada ou NF-e recusada. Quando a NF-e é recusada, o motivo aparece abaixo do nome do evento.',
        'Clique na linha (ou pressione Enter) para abrir a janela de detalhamento de ganhos do evento.',
        'Detalhe de etapas e atrasos: a janela mostra cada fase com presença, valores e observações. Os atrasos registrados na lista de presença aparecem no quadro de Equipes (ex.: “Atrasou 15 min”) e as faltas aparecem como “Falta nesta etapa — valores zerados”.',
      ],
      images: [
        {
          id: 'meus-eventos-painel-nfe',
          file: 'meus-eventos-nfe.png',
          alt: 'Painel Envio de NF-e com eventos selecionados, valor esperado e anexo de PDF.',
          caption:
            'Painel Envio de NF-e: mostra a quantidade de eventos selecionados, o Valor esperado da NF-e, o campo Anexar NF-e (somente PDF, máximo de 10 MB) e o botão Enviar NF-e.',
          viewport: 'computador',
        },
      ],
      steps: [
        {
          title: 'Abra o detalhamento de ganhos',
          description:
            'Clique em qualquer evento da lista (ou pressione Enter com o foco na linha) para abrir a janela de ganhos.',
        },
        {
          title: 'Confira as etapas',
          description:
            'A janela detalha MONTAGEM, EXECUÇÃO e DESMONTAGEM com os valores de Cachê, Adicional de viagem, Outros adicionais e Subtotal. Etapas com falta mostram o aviso “Falta nesta etapa — valores zerados”.',
        },
        {
          title: 'Veja a equipe técnica e a coordenação',
          description:
            'A seção Equipe técnica de execução lista os outros integrantes. Quando você coordena o evento, aparece o cartão Coordenação do evento com o Valor recebido pela coordenação.',
        },
        {
          title: 'Feche o detalhamento',
          description: 'No rodapé aparecem o Total ganho no evento e o botão Fechar.',
        },
      ],
      statuses: [
        {
          label: 'Falta',
          kind: 'Valor do evento',
          meaning:
            'Todas as etapas foram marcadas como falta: o evento não tem valor para faturar e não pode ser selecionado para NF-e.',
          when: 'Quando todas as etapas do evento estão com presença Ausente.',
          tone: 'rose',
        },
        {
          label: '1 falta (ou mais)',
          kind: 'Aviso de falta parcial',
          meaning:
            'Indica que uma ou mais etapas tiveram falta. Somente os valores dessas etapas ficaram zerados; o restante continua valendo para a NF-e.',
          when: 'Quando existe pelo menos uma etapa com falta e o evento não está com falta em todas as etapas.',
          tone: 'rose',
        },
        {
          label: 'Falta nesta etapa — valores zerados',
          kind: 'Detalhamento de ganhos',
          meaning: 'A fase (Montagem, Execução ou Desmontagem) foi marcada como ausente e os seus valores ficaram zerados.',
          tone: 'rose',
        },
      ],
      commonErrors: [
        {
          question: 'O evento não pode ser marcado para NF-e',
          answer:
            'A caixa de seleção fica desabilitada quando o evento já tem uma NF-e em revisão ou aprovada, ou quando todas as etapas são falta (sem valor para NF-e). Passe o mouse sobre o ícone para ver o motivo.',
        },
        {
          question: 'O valor do evento diminuiu depois da lista de presença',
          answer:
            'Etapas marcadas como Ausente têm os valores zerados. Nas faltas parciais, só a etapa ausente fica zerada e aparece o selo vermelho com a quantidade de faltas ao lado do valor.',
        },
      ],
    },
    {
      id: 'envio-nfe',
      title: 'Envio de NF-e e conferência automática',
      lead:
        'O painel Envio de NF-e permite marcar os eventos realizados do período, anexar o PDF da nota fiscal e acompanhar a conferência automática de Nome do Emissor, CNPJ do Emissor, CNPJ do Tomador e Valor Total.',
      paragraphs: [
        'Ao abrir a página, os eventos que podem ser faturados no período (sem falta total e sem NF-e em revisão ou aprovada) já vêm marcados automaticamente. Você pode desmarcar ou marcar de novo quando quiser. O botão Limpar seleção desmarca todos.',
        'O envio fica bloqueado quando não há eventos selecionados ou quando não há arquivo PDF anexado. Ao receber o envio, o sistema confere novamente os eventos, recalcula o valor esperado e faz a conferência automática do PDF antes de mostrar a resposta.',
      ],
      fields: [
        {
          name: 'Seleção de eventos (caixas de seleção)',
          type: 'Caixa de seleção por evento e Selecionar todos disponíveis',
          required: 'Sim para enviar',
          rules:
            'Eventos com NF-e em revisão ou aprovada não podem ser selecionados; eventos com falta em todas as etapas não têm valor para NF-e. O contador de eventos selecionados e o Valor esperado da NF-e mudam a cada marcação.',
        },
        {
          name: 'Anexar NF-e (somente PDF, máx. 10 MB)',
          type: 'Campo de arquivo',
          required: 'Sim para enviar',
          rules:
            'Aceita somente arquivo PDF verdadeiro, com até 10 MB. Se o arquivo não for PDF, aparece “Selecione apenas arquivo PDF (.pdf).”; se passar de 10 MB, aparece “O PDF deve ter no máximo 10 MB.”. O nome e o tamanho do arquivo aparecem ao lado do botão.',
        },
      ],
      actions: [
        {
          label: 'Limpar seleção',
          location: 'Cabeçalho do painel Envio de NF-e',
          behavior: 'Desmarca todos os eventos selecionados. Fica desabilitado quando nada está marcado ou durante o envio.',
        },
        {
          label: 'Enviar NF-e',
          location: 'Painel Envio de NF-e',
          behavior:
            'Envia os eventos marcados e o PDF da nota fiscal. O botão muda para “Enviando NF-e...” e fica desabilitado enquanto o envio acontece. O resultado aparece no painel de resultado da conferência.',
          conditions:
            'Fica disponível apenas quando existe pelo menos um evento marcado e um PDF anexado, e fora de um envio em andamento.',
        },
        {
          label: 'Selecionar todos disponíveis',
          location: 'Cabeçalho da tabela ou dos cartões de eventos',
          behavior: 'Marca todos os eventos que podem ser faturados (sem bloqueio de NF-e e com valor).',
        },
        {
          label: 'Reenviar NF-e',
          location: 'Painel Resultado da conferência da NF-e',
          behavior:
            'Abre a janela Reenviar NF-e somente quando a NF-e está Em revisão e a conferência automática encontrou divergência ou PDF sem texto legível. Envia um novo PDF no lugar do anterior, mantendo os mesmos eventos e o valor esperado.',
        },
        {
          label: 'Ver NF-e',
          location: 'Painel Resultado da conferência da NF-e',
          behavior: 'Abre o PDF guardado enquanto o arquivo ainda existir.',
        },
        {
          label: 'Confirmar reenvio',
          location: 'Rodapé da janela Reenviar NF-e',
          behavior:
            'Envia o novo PDF. O arquivo anterior é apagado automaticamente do sistema. Se a NF-e já tiver sido analisada pelo Adm/Financeiro, a tela recarrega os dados e explica o motivo.',
        },
      ],
      statuses: [
        {
          label: 'NF-e em revisão',
          kind: 'Status da NF-e',
          meaning:
            'NF-e enviada e aguardando aprovação ou recusa do Adm/Financeiro. Os eventos ficam vinculados e bloqueados para um novo envio.',
          when: 'Após o envio, até o Adm/Financeiro aprovar ou recusar. Pode aparecer junto com “Divergência” ou “Sem texto legível”.',
          tone: 'sky',
        },
        {
          label: 'NF-e em revisão · Divergência',
          kind: 'Status da NF-e',
          meaning:
            'A conferência automática encontrou diferença em pelo menos uma das quatro verificações: Nome do Emissor, CNPJ do Emissor, CNPJ do Tomador ou Valor Total.',
          when: 'Enquanto a NF-e está em revisão e a conferência encontrou alguma diferença. Você pode reenviar antes da análise do Financeiro.',
          tone: 'rose',
        },
        {
          label: 'NF-e em revisão · Sem texto legível',
          kind: 'Status da NF-e',
          meaning:
            'O PDF parece ser uma imagem escaneada ou não tem texto que o sistema consiga ler. A NF-e foi encaminhada para a conferência manual do Adm/Financeiro.',
          when: 'Enquanto a NF-e está em revisão e o sistema não conseguiu ler o texto do PDF. Você pode reenviar.',
          tone: 'amber',
        },
        {
          label: 'NF-e aprovada',
          kind: 'Status da NF-e',
          meaning: 'NF-e aprovada pelo Adm/Financeiro. Os eventos continuam vinculados e não podem ser reenviados.',
          when: 'Depois que o Adm/Financeiro aprova a NF-e. A linha do evento fica esverdeada na lista.',
          tone: 'emerald',
        },
        {
          label: 'NF-e recusada',
          kind: 'Status da NF-e',
          meaning:
            'NF-e recusada pelo Adm/Financeiro, com motivo obrigatório. Os eventos são liberados para um novo envio e o PDF é removido.',
          when: 'Depois da recusa. A tela mostra “NF-e recusada pelo Adm/Financeiro:” seguido do motivo e o aviso “PDF removido após recusa”.',
          tone: 'rose',
        },
        {
          label: 'Conferida automaticamente — aguardando aprovação do Financeiro',
          kind: 'Resultado da conferência',
          meaning: 'As quatro verificações passaram e a NF-e aguarda a decisão do Adm/Financeiro.',
          when: 'Quando a NF-e está em revisão e todas as verificações automáticas conferiram.',
          tone: 'emerald',
        },
      ],
      steps: [
        {
          title: 'Selecione os eventos do período',
          description:
            'Confira os eventos que já vêm marcados e ajuste as caixas de seleção. O contador e o Valor esperado da NF-e são atualizados na hora.',
        },
        {
          title: 'Anexe o PDF da NF-e',
          description:
            'Clique em Anexar NF-e e escolha um arquivo PDF de até 10 MB. O nome e o tamanho aparecem na tela. Se o arquivo for inválido, aparece uma mensagem de erro em vermelho.',
        },
        {
          title: 'Clique em Enviar NF-e',
          description:
            'O sistema confere o arquivo, os eventos e se algum evento já foi faturado. Se um evento já tiver NF-e em revisão ou aprovada, o envio é barrado e a tela explica o motivo. Evento só com faltas também não pode ser enviado.',
        },
        {
          title: 'Confira o resultado da conferência',
          description:
            'O painel Resultado da conferência da NF-e mostra o título do resultado, o status, a mensagem principal, o motivo da recusa (quando houver), as quatro verificações e os botões Reenviar NF-e e Ver NF-e.',
        },
        {
          title: 'Reenvie se necessário',
          description:
            'Se a NF-e estiver Em revisão com divergência ou PDF sem texto legível, clique em Reenviar NF-e. A janela mostra o resumo, as diferenças encontradas na tentativa anterior e o aviso de que o PDF anterior será excluído ao reenviar.',
        },
      ],
      commonErrors: [
        {
          question: '“Selecione apenas arquivo PDF (.pdf).”',
          answer: 'Anexe um arquivo com extensão .pdf e que seja realmente um PDF. Outros formatos não são aceitos.',
        },
        {
          question: '“O PDF deve ter no máximo 10 MB.”',
          answer: 'Reduza o tamanho do PDF da nota fiscal (por exemplo, compactando as imagens) ou divida o arquivo antes de anexar.',
        },
        {
          question: '“Um ou mais eventos selecionados já possuem NF-e em revisão ou aprovada.”',
          answer:
            'Desmarque os eventos bloqueados (os que mostram o ícone de cadeado na caixa de seleção) ou aguarde a decisão do Adm/Financeiro.',
        },
        {
          question: '“Não é possível enviar NF-e para o evento [código] porque todas as etapas foram marcadas como falta e não há valor a faturar.”',
          answer: 'O evento com falta em todas as etapas não gera valor para NF-e e não pode ser selecionado.',
        },
        {
          question: '“Você só pode enviar NF-e para eventos próprios.”',
          answer:
            'A seleção contém um evento em que você não atuou ou que saiu da sua agenda. Recarregue a página e tente novamente.',
        },
        {
          question: '“Esta NF-e já foi revisada pelo Adm/Financeiro e não pode ser reenviada.”',
          answer:
            'Depois de aprovada ou recusada, a NF-e não aceita reenvio. Se foi recusada, os eventos foram liberados e você deve enviar uma nova NF-e.',
        },
      ],
      tips: [
        {
          title: 'Conferência automática e conferência manual',
          body:
            'Quando o PDF não tem texto que o sistema consiga ler (por exemplo, uma foto ou documento escaneado), a NF-e vai para a conferência manual do Adm/Financeiro. Você também pode reenviar um PDF com texto legível.',
        },
        {
          title: 'CNPJ do Tomador',
          body:
            'A verificação do Tomador compara com o CNPJ cadastrado em Configurações → Geral → CNPJ da empresa (Tomador NF-e). Se a empresa ainda não tiver esse CNPJ configurado, essa verificação falha e a tela indica Configurações → Geral.',
        },
        {
          title: 'O reenvio mantém os dados',
          body:
            'Ao reenviar, os mesmos eventos, o valor esperado e o mês e ano de referência são mantidos. O PDF anterior é apagado automaticamente do sistema.',
        },
      ],
    },
  ],
};
