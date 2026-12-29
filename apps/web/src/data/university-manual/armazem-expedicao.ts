import type { ManualModule } from './types';

export const moduleArmazemExpedicao: ManualModule = {
  slug: 'armazem-expedicao',
  order: 8,
  group: 'Operação',
  title: 'Armazém & Expedição',
  shortTitle: 'Armazém & Expedição',
  description:
    'Controle físico do galpão e catálogo técnico: fila de separação, conferência de retorno por evento ou livre, expedição com alocação/check-out/check-in, conferência por QR/leitor/lista, locação manual com “Selecionar X primeiros” e estorno, Cases, Equipamentos, Categorias e QR Codes.',
  icon: 'warehouse',
  accent: 'amber',
  estimatedMinutes: 22,
  lastUpdated: '2026-12-29',
  routes: [
    '/armazem',
    '/armazem/expedicao/:eventId',
    '/armazem/expedicao/listas/:listId',
    '/armazem/expedicao/:eventId/conferencia',
    '/armazem/cases/:caseModelId',
    '/armazem/modelos/:modelId',
  ],
  permissions: ['equipment:read', 'equipment:manage', 'records:delete (exclusões permanentes)'],
  audiences: ['Equipe do Armazém', 'Expedição', 'Logística', 'Gestores'],
  overviewKeywords: [
    'armazém',
    'armazem',
    'expedição',
    'expedicao',
    'fila de separação',
    'conferência de retorno',
    'conferencia de retorno',
    'separação',
    'lista de separação',
    'casos',
    'cases',
    'equipamentos',
    'categorias',
    'qr code',
    'leitor usb',
    'câmera',
    'alocação',
    'check-out',
    'check-in',
    'avaria',
    'manutenção',
    'romaneio',
    'estorno',
    'selecionar primeiros',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral do Armazém & Expedição',
      lead:
        'A rota /armazem abre a tela com o eyebrow CONTROLE FÍSICO DO GALPÃO & CATÁLOGO TÉCNICO e o título “Armazém & Expedição”. A tela tem quatro abas principais: Expedição, Cases, Equipamentos e Categorias.',
      paragraphs: [
        'A aba Expedição concentra a Fila de separação e a Conferência de retorno. As demais abas formam o catálogo técnico (modelos de case, modelos de equipamento e categorias). Cada modelo tem uma página de detalhe própria para gerenciar as unidades físicas (cases ou equipamentos) e emitir QR Codes.',
        'A permissão equipment:read permite consultar; equipment:manage libera iniciar separação, alocar, dar saída/retorno, registrar avaria, editar catálogo, criar cases/equipamentos e arquivar modelos. Exclusões permanentes exigem records:delete e são registradas na Auditoria com snapshot.',
        'O cabeçalho sempre traz o botão Atualizar e uma ação contextual conforme a aba: Novo Case (aba Cases), Novo Equipamento (aba Equipamentos) ou Nova Categoria (aba Categorias), visíveis apenas com equipment:manage.',
      ],
      images: [
        {
          id: 'armazem-expedicao',
          file: 'armazem-expedicao.png',
          alt: 'Aba Expedição do Armazém com fila de separação e subaba de conferência de retorno.',
          caption:
            'Armazém & Expedição (aba Expedição): subabas Fila de separação e Conferência de retorno, busca por evento/coordenador/produtor/linha e filtros de status da lista (Todas, Aguardando início, Em edição na Logística, Em separação, Separadas).',
          viewport: 'desktop',
        },
        {
          id: 'armazem-mobile',
          file: 'armazem-mobile.png',
          alt: 'Armazém em celular com fila de separação em cartões.',
          caption:
            'Armazém no celular (390x844): os registros da fila viram cartões empilhados com código do evento, nome, data, coordenador, produtor, linha e o botão de ação da lista.',
          viewport: 'mobile',
        },
      ],
      callout: {
        title: 'Códigos numéricos únicos do Armazém',
        body:
          'Cases, Equipamentos e Kits de equipamentos usam códigos numéricos sequenciais únicos com pelo menos 5 dígitos (ex.: 00001, 00002...). A busca aceita o número seco (1) ou o código completo (00001) e normaliza para 5 dígitos.',
        tone: 'amber',
      },
    },
    {
      id: 'fila-separacao',
      title: 'Fila de separação',
      lead:
        'A subaba Fila de separação mostra as listas versionadas enviadas pela Logística para o evento. É aqui que o Armazém inicia a separação e acompanha o progresso até “Separada”.',
      fields: [
        {
          name: 'Buscar listas de separação',
          type: 'Campo de texto (debounce de 300 ms)',
          required: 'Não',
          rules:
            'Placeholder “Buscar por código do evento (ex.: E00001 ou 1), coordenador, produtor, linha ou número da lista...”.',
        },
      ],
      actions: [
        {
          label: 'Iniciar separação',
          location: 'Linha da lista com status Aguardando início (SENT)',
          behavior:
            'Chama o início da separação da lista e abre a página de detalhe da lista (/armazem/expedicao/listas/{listId}). O botão fica desabilitado sem equipment:manage.',
          conditions: 'Exige equipment:manage e lista no status Enviada ao Armazém ainda não iniciada.',
        },
        {
          label: 'Continuar separação',
          location: 'Linha da lista Em separação (IN_SEPARATION)',
          behavior:
            'Abre a página de detalhe da lista e exibe o contador de itens concluídos / total (ex.: 3/8).',
        },
        {
          label: 'Ver lista',
          location: 'Linha da lista Separada (COMPLETED)',
          behavior:
            'Abre o detalhe da lista em modo consulta com progresso 100% e a badge “Separada”.',
        },
      ],
      statuses: [
        {
          label: 'Aguardando início',
          kind: 'Status da lista (SENT)',
          meaning: 'Lista enviada pela Logística e ainda sem início de separação no Armazém. Libera o botão Iniciar separação.',
          when: 'Após o envio da lista ao Armazém e antes de iniciar a separação.',
          tone: 'sky',
        },
        {
          label: 'Em edição na Logística',
          kind: 'Status da lista (EDITING)',
          meaning:
            'Lista reaberta pela Logística para edição. A linha fica vermelha com o aviso “Lista sendo editada pela Logística” e o nome de quem abriu a edição; nenhuma ação fica disponível.',
          when: 'Enquanto a Logística edita a lista antes de reenviar a versão consolidada.',
          tone: 'rose',
        },
        {
          label: 'Em separação',
          kind: 'Status da lista (IN_SEPARATION)',
          meaning: 'Separação física em andamento no Armazém, com itens pendentes ou parciais.',
          when: 'Entre o início da separação e a conclusão de 100% dos itens.',
          tone: 'violet',
        },
        {
          label: 'Separada',
          kind: 'Status da lista (COMPLETED)',
          meaning: 'Todos os itens da lista foram conferidos e processados (100%).',
          when: 'Ao concluir a lista; a linha mostra a badge verde Separada e o botão Ver lista.',
          tone: 'emerald',
        },
      ],
      bullets: [
        'Filtros em pills: Todas, Aguardando início, Em edição na Logística, Em separação e Separadas (aria-pressed).',
        'Colunas no desktop: ID do evento (código E00001 + nome), Data do evento, Coordenador do evento, Produtor do evento, Linha do evento e Ação.',
        'Cada linha mostra a badge do número da lista (ex.: Lista 01) e o sufixo “· Delta” quando for uma lista delta.',
        'O contador acima da lista mostra “{n} lista(s)”.',
        'Vazio: “Nenhuma lista de separação na fila” com a explicação de que as listas aparecem ao serem enviadas pela Logística.',
      ],
    },
    {
      id: 'conferencia-retorno',
      title: 'Conferência de retorno',
      lead:
        'A subaba Conferência de retorno permite registrar o retorno dos equipamentos e cases ao Armazém em dois modos: Por evento (itens pendentes daquele evento) ou Conferência livre (qualquer equipamento pendente de retorno de todos os eventos).',
      paragraphs: [
        'A conferência pode ser feita por leitura de QR Code, digitando o código ou clicando em um item pendente da lista. Ao localizar o item, o diálogo Conferência de retorno mostra a foto, os dados do item e do evento e permite confirmar a conformidade ou enviar para manutenção.',
        'Itens enviados para manutenção mudam o status físico para Manutenção (indisponível na Logística) e criam uma ordem de manutenção vinculada ao evento de origem; itens em conformidade voltam a ficar disponíveis para a Logística.',
      ],
      images: [
        {
          id: 'armazem-retorno',
          file: 'armazem-retorno.png',
          alt: 'Conferência de retorno do Armazém com modos Por evento e Conferência livre, busca por código e histórico.',
          caption:
            'Conferência de retorno: alternância Por evento / Conferência livre, seletor de evento, busca por código ou QR Code com botão Localizar, lista de Itens pendentes de retorno e Histórico de conferências com filtro por desfecho.',
          viewport: 'desktop',
        },
      ],
      fields: [
        {
          name: 'Evento em conferência',
          type: 'Seletor (modo Por evento)',
          required: 'Sim no modo Por evento',
          rules:
            'Opções “{eventCode} · {eventName} · {n} pendente(s)”. Sem evento selecionado, as listas e o histórico pedem a seleção do evento.',
        },
        {
          name: 'Código do equipamento ou case para conferir o retorno',
          type: 'Campo de texto + botão QR Code',
          required: 'Sim para localizar por código',
          rules:
            'Placeholder “Código ou número (ex.: 1 ou 00001)”. Aceita código seco ou completo. O botão de QR Code abre a câmera para preencher o código automaticamente.',
        },
        {
          name: 'Buscar itens pendentes de retorno',
          type: 'Campo de texto (debounce de 300 ms)',
          required: 'Não',
          rules:
            'Placeholder “Buscar por nome, categoria, código ou evento...” (Conferência livre) ou “Buscar por nome, categoria ou código...” (Por evento). Possui botão para limpar a busca.',
        },
        {
          name: 'Filtrar histórico por desfecho',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções Todos os desfechos, Em conformidade e Manutenção.',
        },
        {
          name: 'Observação para a manutenção (opcional)',
          type: 'Área de texto (diálogo de retorno)',
          required: 'Não',
          rules:
            'Até 2000 caracteres. Placeholder “Descreva o problema ou observação para a manutenção (opcional)...”. Pode ser deixada em branco.',
        },
      ],
      actions: [
        {
          label: 'Por evento',
          location: 'Alternador de modo da Conferência de retorno',
          behavior: 'Lista apenas itens pendentes do evento selecionado e o histórico daquele evento.',
        },
        {
          label: 'Conferência livre',
          location: 'Alternador de modo',
          behavior: 'Localiza qualquer equipamento/case pendente de retorno de todos os eventos.',
        },
        {
          label: 'Localizar',
          location: 'Campo de código/QR',
          behavior:
            'Valida o código (ou QR lido) e abre o diálogo Conferência de retorno do item encontrado. Sem evento no modo Por evento, pede “Selecione o evento para localizar o item pendente.”.',
        },
        {
          label: 'Ler QR Code para conferência de retorno',
          location: 'Ícone de QR ao lado do campo de código',
          behavior: 'Abre a câmera para ler o QR Code e preencher o código.',
        },
        {
          label: 'Conferir',
          location: 'Linha de item pendente de retorno',
          behavior: 'Abre o diálogo Conferência de retorno do item (também acessível clicando em qualquer ponto da linha).',
        },
        {
          label: 'Conferir em conformidade',
          location: 'Rodapé do diálogo Conferência de retorno',
          behavior:
            'Registra o retorno OK; o item muda para Disponível e o aviso mostra “{code} conferido em conformidade e disponível para a Logística.”.',
          conditions: 'Exige equipment:manage.',
        },
        {
          label: 'Enviar para manutenção',
          location: 'Rodapé do diálogo Conferência de retorno',
          behavior:
            'Abre o painel de observação para manutenção. Ao confirmar com “Confirmar envio”, registra a ordem de manutenção, marca o item como Manutenção e mostra “{code} enviado para manutenção.”.',
          conditions: 'Exige equipment:manage.',
        },
        {
          label: 'Confirmar envio',
          location: 'Painel de manutenção do diálogo',
          behavior: 'Confirma o envio para manutenção com a observação opcional.',
        },
        {
          label: 'Voltar',
          location: 'Painel de manutenção do diálogo',
          behavior: 'Retorna à etapa de decisão (Conferir em conformidade / Enviar para manutenção).',
        },
      ],
      statuses: [
        {
          label: 'Em conformidade',
          kind: 'Desfecho do retorno',
          meaning: 'Retorno conferido sem problemas; badge verde com o registro no histórico.',
          tone: 'emerald',
        },
        {
          label: 'Manutenção',
          kind: 'Desfecho do retorno',
          meaning: 'Item enviado para manutenção; status físico fica Manutenção e indisponível para novos eventos até regularização.',
          tone: 'amber',
        },
        {
          label: 'Sem foto cadastrada',
          kind: 'Placeholder de foto',
          meaning: 'O modelo do item não possui foto principal cadastrada no catálogo.',
          tone: 'zinc',
        },
      ],
      commonErrors: [
        {
          question: '“Digite o código do equipamento / case ou use a câmera para ler o QR Code.”',
          answer: 'Informe o código numérico (ex.: 1 ou 00001) ou use o botão de QR Code antes de clicar em Localizar.',
        },
        {
          question: '“Você pode consultar os itens pendentes, mas não tem permissão para confirmar retornos.”',
          answer: 'O seu perfil possui apenas equipment:read. Solicite equipment:manage ao administrador para confirmar retornos e manutenções.',
        },
      ],
      tips: [
        {
          title: 'QR Code impresso',
          body:
            'A etiqueta do item pode ser baixada em PNG ou impressa pelo diálogo QR Code (aba Equipamentos ou detalhe de caso/equipamento). O QR contém o código numérico do Armazém.',
        },
      ],
    },
    {
      id: 'lista-separacao',
      title: 'Detalhe da lista de separação (/armazem/expedicao/listas/:listId)',
      lead:
        'A página da lista tem o eyebrow LISTA DE SEPARAÇÃO DO ARMAZÉM e mostra o resumo, o progresso, os metadados do evento, os blocos de auditoria e os itens separados entre “Equipamentos retirados (Devolver ao estoque)” e “Equipamentos adicionados (Separar para o evento)”.',
      paragraphs: [
        'O botão Iniciar separação aparece nas listas Aguardando início. Enquanto a lista está Aguardando início ou Em edição pela Logística, a conferência dos itens fica bloqueada. A lista em edição exibe o banner vermelho com o cadeado e o nome de quem abriu a edição na Logística.',
        'Para separar cada item, o Armazém usa a busca por código/QR (código seco ou completo) ou clica no botão de itens separados para abrir a Seleção Manual de Saída. Cada unidade confirmada vira uma pílula de código na linha; o estorno devolve a unidade à lista.',
      ],
      images: [
        {
          id: 'armazem-lista',
          file: 'armazem-lista.png',
          alt: 'Página de detalhe de uma Lista de separação com progresso, itens adicionados e retirados e busca por código.',
          caption:
            'Detalhe da lista de separação: badges de status, botões Voltar para Expedição e Imprimir lista, metadados do evento, blocos de auditoria, progresso “x / y itens concluídos” e blocos de itens retirados e adicionados com busca por código/QR.',
          viewport: 'desktop',
        },
      ],
      actions: [
        {
          label: 'Voltar para Expedição',
          location: 'Topo da página da lista',
          behavior: 'Retorna para /armazem?tab=expedicao.',
        },
        {
          label: 'Imprimir lista',
          location: 'Topo da página da lista',
          behavior: 'Abre o layout de impressão da lista de equipamentos do evento.',
        },
        {
          label: 'Iniciar separação',
          location: 'Painel “Lista aguardando início da separação”',
          behavior:
            'Inicia a separação e libera a conferência dos itens. Aviso: “Separação da Lista XX iniciada no Armazém.”.',
          conditions: 'Exige equipment:manage e status Enviada ao Armazém.',
        },
        {
          label: 'Confirmar',
          location: 'Barra “Digite o código” (QR/leitor/digitação)',
          behavior:
            'Consulta o código e abre o diálogo de confirmação do item (Confirmar saída do equipamento ou Confirmar devolução ao estoque).',
        },
        {
          label: 'Confirmar saída do equipamento / Confirmar devolução ao estoque',
          location: 'Diálogo de confirmação do item',
          behavior:
            'Confirma a unidade no item correspondente; mostra a mensagem “{unitCode} confirmado na separação.” ou “{unitCode} devolvido ao estoque.” e atualiza a quantidade processada.',
        },
        {
          label: 'Estornar unidade {código}',
          location: 'Pílula de unidade já confirmada (ícone X)',
          behavior: 'Remove a unidade da conferência (estorno) e atualiza a quantidade processada do item.',
          conditions: 'Exige equipment:manage e lista não bloqueada.',
        },
        {
          label: '100%',
          location: 'Linha do item (controles de quantidade processada)',
          behavior:
            'Marca o item como 100% processado e conferido (isChecked = true). Disponível conforme a permissão e o bloqueio da lista.',
          conditions: 'Exige equipment:manage e lista em separação.',
        },
        {
          label: 'Limpar filtros',
          location: 'Bloco de itens quando há busca/categoria ativa',
          behavior: 'Limpa a busca textual e o filtro de categoria do bloco.',
        },
      ],
      fields: [
        {
          name: 'Código / ID do item ou case',
          type: 'Campo de texto + botão QR',
          required: 'Sim para confirmar por código',
          rules:
            'Placeholder “Digite o código”. Aceita código seco (1) ou completo (00001). O botão de QR Code abre a câmera. No bloco de itens retirados o texto é “devolver”; no de adicionados, “separar”.',
        },
        {
          name: 'Buscar por nome, código ou observação...',
          type: 'Campo de texto',
          required: 'Não',
          rules: 'Filtra os itens do bloco (retirados ou adicionados); botão X limpa a busca.',
        },
        {
          name: 'Todas as categorias',
          type: 'Seletor de categoria',
          required: 'Não',
          rules: 'Filtra os itens do bloco por categoria do catálogo.',
        },
        {
          name: 'Quantidade processada de {item}',
          type: 'Campo numérico na linha do item',
          required: 'Não',
          rules:
            'Aceita apenas dígitos (até 4 caracteres). O valor é limitado entre 0 e a quantidade pedida; salva ao sair do campo ou pressionar Enter.',
        },
        {
          name: 'Conferido',
          type: 'Caixa de seleção na linha do item',
          required: 'Não',
          rules: 'Marca o item como conferido (isChecked) e integra o progresso “x / y itens concluídos”.',
        },
      ],
      statuses: [
        {
          label: 'Em edição pela Logística',
          kind: 'Status da lista (EDITING)',
          meaning: 'Banner vermelho com cadeado informando que a separação está bloqueada até o reenvio pela Logística.',
          tone: 'rose',
        },
        {
          label: 'Aguardando início / Enviada ao Armazém',
          kind: 'Status da lista (SENT)',
          meaning: 'Exibe o painel azul “Lista aguardando início da separação” e o botão Iniciar separação.',
          tone: 'sky',
        },
        {
          label: 'Em separação',
          kind: 'Status da lista (IN_SEPARATION)',
          meaning: 'Separação liberada; itens podem ser confirmados, estornados e marcados como 100%.',
          tone: 'violet',
        },
        {
          label: 'Separada / Concluída',
          kind: 'Status da lista (COMPLETED)',
          meaning: 'Lista com 100% dos itens processados; barra verde e somente consulta/impressão.',
          tone: 'emerald',
        },
      ],
    },
    {
      id: 'selecao-manual',
      title: 'Seleção Manual de Saída (SEP.) — Selecionar X primeiros',
      lead:
        'Ao clicar na quantidade separada de um item adicionado (quando ainda falta separar), abre o diálogo com o eyebrow SELEÇÃO MANUAL DE SAÍDA. Ele lista os itens físicos disponíveis para saída naquela linha ou, nos itens controlados por quantidade, solicita o número de unidades.',
      paragraphs: [
        'O cabeçalho do diálogo mostra o tipo (Case ou Equipamento), a categoria, “Precisa: N”, “Já separados: N” e “Selecionados: X / restante”. No modo serializado (itens com código/QR), a lista é pesquisável por código ou série e permite marcar várias unidades de uma vez, respeitando o limite restante.',
        'O botão “Selecionar X primeiros” (ex.: Selecionar 3 primeiros) marca automaticamente as primeiras unidades disponíveis exibidas, respeitando o limite restante. As unidades selecionadas são confirmadas em lote com o botão Confirmar saída.',
        'No celular/telas compactas, a lista de separação usa layout compacto com as colunas abreviadas Prec. (Precisa) e Sep. (Separados), mantendo os mesmos dados e ações da tabela desktop.',
      ],
      fields: [
        {
          name: 'Buscar itens disponíveis por código ou série',
          type: 'Campo de texto',
          required: 'Não',
          rules:
            'Placeholder “Buscar por código (ex.: 1 ou 00001) ou série...”. Busca por código, série, observação ou notas, ignorando acentos e zeros à esquerda.',
        },
        {
          name: 'Quantidade para saída',
          type: 'Campo numérico com stepper (- / +)',
          required: 'Sim no modo por quantidade',
          rules:
            'Mínimo 1 e máximo o saldo disponível em estoque (bulkMax). Mostra “Saldo disponível em estoque: N un.”.',
        },
      ],
      actions: [
        {
          label: 'Selecionar {n} primeiros',
          location: 'Lista de itens disponíveis (modo serializado)',
          behavior:
            'Seleciona automaticamente o restante das unidades a partir das primeiras opções disponíveis.',
        },
        {
          label: 'Limpar seleção',
          location: 'Lista de itens disponíveis',
          behavior: 'Desmarca todas as unidades selecionadas manualmente.',
        },
        {
          label: 'Confirmar saída / Confirmar saída (N)',
          location: 'Rodapé do diálogo',
          behavior:
            'Envia os códigos selecionados (ou a quantidade) e registra a saída. Desabilitado sem seleção ou com quantidade fora do limite. Botão “Confirmando...” durante o envio.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé do diálogo',
          behavior: 'Fecha sem confirmar.',
        },
      ],
      commonErrors: [
        {
          question: '“Limite de {n} item(ns) atingido.”',
          answer: 'Você já selecionou todas as unidades restantes da linha. Desmarque uma unidade ou confirme a saída das selecionadas.',
        },
        {
          question: '“Nenhum item disponível para saída neste período.”',
          answer: 'As unidades podem estar reservadas para outro evento na mesma janela, em manutenção ou sem saldo. Verifique as reservas e o status do Armazém.',
        },
      ],
      tips: [
        {
          title: 'Já selecionado em outra linha',
          body:
            'Se o código lido já foi separado em outra linha, o Armazém mostra o alerta “Equipamento já selecionado!” com o motivo e o botão Entendi.',
        },
      ],
    },
    {
      id: 'expedicao-evento',
      title: 'Expedição do evento (/armazem/expedicao/:eventId)',
      lead:
        'A página de expedição do evento consolida as listas enviadas pela Logística, as demandas planejadas e as alocações físicas. O cabeçalho traz as ações do evento, a trava por lista em edição, os cinco KPIs e as abas 1. Separação & Expedição Física e 2. Romaneio / Packing List.',
      paragraphs: [
        'Trava por lista: se existir uma lista em edição pela Logística, a separação, alocação, leitura por código/QR, conferência por quantidade e expedição ficam bloqueadas até o reenvio. Se a Lista 01 aguarda início de separação, o sistema exige clicar em Iniciar separação antes de separar itens.',
        'Quando a lista é revisada após o envio, aparece o banner âmbar “Lista revisada pela Logística após o envio” orientando a conferir as quantidades solicitadas mais recentes antes de concluir o check-out.',
      ],
      bullets: [
        'KPIs: Demandados (Planejados pela Logística), Separados (Alocados no galpão), Em Campo (Saída confirmada), Devolvidos (Retorno conferido) e Avariados (Com registro técnico).',
        'Ações em lote (com equipment:manage, evento não terminal e aba de separação): Auto-alocar Disponíveis (aloca unidades disponíveis automaticamente), Check-out em lote ({n}) e Check-in em lote ({n}).',
        'Ações do cabeçalho: Abrir Conferência (QR / Leitor) (bloqueado se houver lista em edição ou separação pendente de início), Atualizar e Ver Evento (com permissão de eventos).',
        'O bloco Listas recebidas da Logística (envio e histórico ao Armazém) mostra cada lista versionada com status, progresso, botão Iniciar separação e Imprimir lista.',
        'Aba 2. Romaneio / Packing List gera o Romaneio de Expedição & Conferência com lista planejada, unidades físicas e campos de assinatura, e botão Imprimir Romaneio.',
      ],
      statuses: [
        {
          label: 'Demandado / Separado / Em Campo / Devolvido / Avariado',
          kind: 'Status da alocação',
          meaning:
            'Alocado aguarda saída; Em campo após Check-out; Devolvido após Check-in; Avariado quando há registro de avaria; Cancelado quando desalocado.',
          tone: 'sky',
        },
        {
          label: 'Pronto para saída / Em campo / Devolvido / Com avaria',
          kind: 'Status da expedição do evento',
          meaning:
            'Resumo consolidado do estágio físico do evento exibido no cabeçalho (WarehouseDispatchStatusBadge).',
          tone: 'amber',
        },
        {
          label: 'Lista revisada pela Logística',
          kind: 'Aviso de revisão',
          meaning: 'A lista foi reaberta e reenviada; confira as quantidades mais recentes antes de concluir o check-out.',
          tone: 'amber',
        },
      ],
      actions: [
        {
          label: 'Auto-alocar Disponíveis',
          location: 'Barra de ações em lote',
          behavior:
            'Aloca automaticamente unidades disponíveis conforme a janela logística (chama autoAllocateWarehouseDispatchEvent). Pode ser acionada por demanda pelo botão Auto.',
          conditions: 'Exige janela logística definida, equipment:manage, evento não terminal e ausência de trava.',
        },
        {
          label: 'Check-out em lote ({n})',
          location: 'Barra de ações em lote',
          behavior: 'Registra a saída de todas as unidades alocadas selecionadas/aptas.',
        },
        {
          label: 'Check-in em lote ({n})',
          location: 'Barra de ações em lote',
          behavior: 'Conclui o retorno das unidades que estão Em campo.',
        },
        {
          label: 'Escolher físico',
          location: 'Linha de demanda (com equipment:manage)',
          behavior:
            'Abre o diálogo Alocar Unidade Física para escolher um case ou equipamento disponível na janela.',
        },
        {
          label: 'Auto',
          location: 'Linha de demanda',
          behavior: 'Tenta alocar automaticamente uma unidade disponível para aquela demanda.',
        },
        {
          label: 'Check-out / Check-in / Desalocar / Avaria',
          location: 'Cartão de unidade alocada (AllocationUnitCard)',
          behavior:
            'Check-out confirma a saída (ALOCADO → RETIRADO); Check-in abre o diálogo de conferência de retorno; Desalocar libera a unidade ao estoque; Avaria abre o diálogo Registrar Avaria. Para cases, o accordion mostra o snapshot de equipamentos internos e o botão Avaria de cada filho Em campo.',
        },
      ],
      fields: [
        {
          name: 'Unidade disponível no período *',
          type: 'Seletor com busca (diálogo de alocação)',
          required: 'Sim',
          rules:
            'Busca por código, apelido, modelo, série ou armazém. Vazio: “Nenhuma unidade disponível para a janela do evento. Verifique reservas sobrepostas e o status do Armazém.”.',
        },
        {
          name: 'Confirmo que desejo alocar este case incompleto.',
          type: 'Caixa de seleção',
          required: 'Sim quando o case está Incompleto',
          rules:
            'Obrigatória para alocar case com pendência de integridade; o snapshot reserva os itens atualmente presentes.',
        },
        {
          name: 'Descrição da avaria *',
          type: 'Área de texto (diálogo Registrar Avaria)',
          required: 'Sim',
          rules:
            'Mínimo de 2 caracteres, até 2000. Placeholder “Descreva o dano identificado na conferência...”. A unidade é devolvida como avariada e o registro físico fica AVARIADO.',
        },
        {
          name: 'Saída (itens por quantidade)',
          type: 'Campo numérico (BulkQuantityPanel)',
          required: 'Sim para registrar saída por quantidade',
          rules:
            'Inteiro entre 0 e a quantidade solicitada. Não pode ser menor que as unidades já devolvidas/avariadas. Botão “Marcar saída total ({q}/{q})” e Salvar.',
        },
        {
          name: 'Devolvidos / Faltantes / avariados (itens por quantidade)',
          type: 'Campos numéricos',
          required: 'Sim no retorno por quantidade',
          rules:
            'A soma não pode exceder a saída registrada. Se houver faltantes/avariados, a Observação obrigatória * deve descrever o ocorrido.',
        },
        {
          name: 'Observação obrigatória *',
          type: 'Área de texto',
          required: 'Sim quando há faltantes ou avariados',
          rules: 'Até 2000 caracteres. Placeholder “Descreva o que faltou ou foi avariado...”.',
        },
      ],
      commonErrors: [
        {
          question: 'Os botões de separar/alocar estão desabilitados',
          answer:
            'Verifique o banner de trava: lista em edição pela Logística, Lista 01 aguardando início de separação ou evento terminal (Finalizado/Cancelado).',
        },
        {
          question: '“A janela logística (saída e retorno) ainda não foi definida pela Logística.”',
          answer:
            'A alocação física com proteção anti-overbooking exige a janela definida. Solicite à Logística definir a janela no evento.',
        },
        {
          question: '“Descreva a observação das unidades faltantes ou avariadas.”',
          answer: 'Ao informar faltantes/avariados no retorno por quantidade, preencha a Observação obrigatória.',
        },
      ],
    },
    {
      id: 'conferencia-scanner',
      title: 'Conferência de expedição (Câmera QR · Leitor USB/BT · Digitação · Lista)',
      lead:
        'A rota /armazem/expedicao/:eventId/conferencia permite conferir saídas e retornos de unidades físicas usando câmera QR, leitor USB/Bluetooth, digitação do código ou seleção na lista. Também concentra os itens controlados por quantidade.',
      paragraphs: [
        'O topo mostra código e nome do evento, status da expedição, cliente, local, janela logística, botões Ler QR com a Câmera / Fechar Câmera, Som ligado / Mudo, barra de progresso (Saída/Retorno) e o alternador de modo Saída (Check-out) / Retorno (Check-in).',
        'A conferência respeita as mesmas travas da expedição: lista em edição bloqueia todas as leituras e mostra o banner com cadeado. Sem equipment:manage, a tela fica em modo consulta com aviso âmbar.',
      ],
      fields: [
        {
          name: 'Código do equipamento ou case (bipe no leitor USB/Bluetooth ou digite)',
          type: 'Campo de texto',
          required: 'Sim para leitura manual',
          rules:
            'Placeholder “Ex.: 00001 ou 1”. Aceita o código seco ou completo. O botão Confirmar envia a leitura; o checkbox “Modo leitor contínuo (manter foco)” captura o bipe do leitor sem clicar no campo (Enter com 3+ caracteres).',
        },
        {
          name: 'Ou selecione na lista',
          type: 'Seletor com busca remota',
          required: 'Não',
          rules:
            'Busca por código (ex.: 1 ou 00001), serial ou modelo. Mostra imagem, código, badge “Já separado” (ALOCATED) ou “Disponível no armazém” (AVAILABLE), modelo, serial e armazém/cidade. Selecionar dispara a leitura.',
        },
        {
          name: 'Câmera',
          type: 'Seletor de câmera (quando há mais de uma)',
          required: 'Não',
          rules: 'Opção “Câmera padrão” + câmeras detectadas; botão Trocar câmera durante a leitura.',
        },
      ],
      actions: [
        {
          label: 'Ler QR com a Câmera / Fechar Câmera',
          location: 'Cartão superior',
          behavior:
            'Abre ou fecha a câmera para leitura contínua de QR Code (com som e cooldown de leitura). Exige HTTPS ou localhost e permissão de câmera do navegador.',
        },
        {
          label: 'Som ligado / Mudo',
          location: 'Cartão superior',
          behavior: 'Liga/desliga o som de sucesso e erro das leituras.',
        },
        {
          label: 'Saída (Check-out) / Retorno (Check-in)',
          location: 'Alternador de modo',
          behavior: 'Define se a leitura registra saída ou retorno das unidades.',
        },
        {
          label: 'Confirmar',
          location: 'Formulário de leitura manual',
          behavior:
            'Envia o código digitado/bipado. Sem código, exibe o alerta “Código obrigatório” com “Digite ou bipe o código do equipamento ou case.”.',
        },
        {
          label: 'Registrar avaria',
          location: 'Resultado da leitura (unidade RETIRADA) ou cartão de alocação',
          behavior: 'Abre o diálogo Registrar Avaria para documentar o dano.',
        },
        {
          label: 'Conferir conteúdo / Recolher',
          location: 'Cartão de case na coluna Acompanhamento vivo',
          behavior: 'Expande ou recolhe a lista de equipamentos internos do case com os status individuais.',
        },
        {
          label: 'Confirmar saída',
          location: 'Diálogo Confirmar saída de case incompleto',
          behavior:
            'Reenvia a leitura com allowIncomplete para aceitar a saída de um case incompleto; a pendência fica registrada no histórico do case.',
        },
      ],
      statuses: [
        {
          label: 'Leitura concluída',
          kind: 'Resultado da leitura',
          meaning: 'Leitura aceita com badge da ação (Check-out, Alocado + check-out ou Check-in), código e modelo do item.',
          tone: 'emerald',
        },
        {
          label: 'Leitura não concluída',
          kind: 'Resultado da leitura',
          meaning: 'Leitura recusada com a mensagem da API (item não encontrado, já selecionado, case incompleto etc.).',
          tone: 'rose',
        },
        {
          label: 'Câmera ativa / Aguardando câmera',
          kind: 'Estado da câmera',
          meaning: 'Indica que a câmera está capturando QR Codes ou aguardando inicialização.',
          tone: 'emerald',
        },
        {
          label: 'Já separado / Disponível no armazém',
          kind: 'Status da unidade na lista',
          meaning: 'ALOCATED (já reservado/separado) ou AVAILABLE (livre no armazém).',
          tone: 'amber',
        },
      ],
      commonErrors: [
        {
          question: '“A câmera exige conexão segura (HTTPS). Acesse o PortalONE por HTTPS ou por localhost.”',
          answer: 'Acesse o sistema por HTTPS ou localhost para liberar a câmera, ou use o leitor USB/Bluetooth e a digitação.',
        },
        {
          question: '“Permissão de câmera negada pelo navegador...”',
          answer: 'Libere o acesso à câmera no ícone ao lado do endereço do site e clique em Tentar novamente.',
        },
        {
          question: '“Digite ou bipe o código do equipamento ou case.”',
          answer: 'Informe um código antes de clicar em Confirmar ou use a lista/câmera.',
        },
      ],
    },
    {
      id: 'catalogo',
      title: 'Catálogo: Cases, Equipamentos e Categorias',
      lead:
        'As abas Cases, Equipamentos e Categorias formam o catálogo técnico do Armazém. Cada modelo pode ser criado, editado, arquivado/reativado e excluído (records:delete); modelos arquivados continuam visíveis com o filtro “Exibir modelos arquivados”/“Exibir categorias arquivadas”.',
      paragraphs: [
        'Categorias organizam o catálogo com nome, prefixo visual de 2 a 8 caracteres (A-Z e 0-9), cor hexadecimal e descrição. O prefixo aparece nas etiquetas e pills de categoria; os códigos numéricos do Armazém continuam sendo uma sequência única global (00001+).',
        'Equipamentos podem ser configurados de duas formas: Equipamento Individual (reservável avulso, controlado por código/QR ou por quantidade) ou Equipamento em Case (unidades físicas com código vinculadas a Cases; não sai avulso). Modelos de Case combinam equipamentos Em Case em uma receita esperada, e a integridade do case físico é calculada contra essa receita.',
      ],
      images: [
        {
          id: 'armazem-equipamentos',
          file: 'armazem-equipamentos.png',
          alt: 'Aba Equipamentos do Armazém com cards de modelos, filtros e ações.',
          caption:
            'Aba Equipamentos: busca por nome/marca/código/categoria, filtro de categoria, checkbox “Exibir modelos arquivados”, cards com categoria, tipo (Individual ou Em Case), disponibilidade e ações Editar, Arquivar/Reativar e Excluir.',
          viewport: 'desktop',
        },
      ],
      bullets: [
        'Abas: Expedição (fila + conferência de retorno), Cases (modelos de case), Equipamentos (modelos de item) e Categorias.',
        'Filtros das abas de catálogo: busca por nome/marca/código/categoria, filtro de categoria (SearchableSelect) e checkbox de arquivados.',
        'Cards de Case: categoria, badges de arquivado e disponibilidade (available/total), dimensões, Receita do Case (itens “Qtd x Modelo”, “Máx. novos: N case(s)”, “N completo(s) · M incompleto(s)”) e link Gerenciar cases.',
        'Cards de Equipamento: categoria, modo (Em Case, Individual (código/QR) ou Individual (por quantidade)), disponibilidade ou saldo em estoque, marca/código comercial, dimensões e link Abrir modelo.',
        'Ações dos cards: Editar, Arquivar/Reativar e Excluir (somente com records:delete; confirmação permanente registrada na Auditoria).',
        'Avisos de sucesso após arquivar/reativar: “Modelo de case arquivado/reativado.”, “Modelo arquivado/reativado.”, “Categoria arquivada/reativada.”.',
      ],
      statuses: [
        {
          label: 'Ativo / Arquivado',
          kind: 'Status do modelo ou categoria',
          meaning: 'Modelos/categorias arquivados não entram em novos cadastros ou reservas, mas permanecem no histórico e podem ser reativados.',
          tone: 'zinc',
        },
        {
          label: 'Em Case',
          kind: 'Enquadramento do equipamento',
          meaning: 'Equipamento rastreado por código individual e vinculado a Cases; não aparece para reserva avulsa na Logística.',
          tone: 'amber',
        },
        {
          label: 'Individual (código/QR)',
          kind: 'Enquadramento do equipamento',
          meaning: 'Equipamento individual rastreado por unidade física com código único e QR Code.',
          tone: 'sky',
        },
        {
          label: 'Individual (por quantidade)',
          kind: 'Enquadramento do equipamento',
          meaning: 'Equipamento sem código individual, controlado por saldo (bulkStockQuantity) e conferido por Nome × Quantidade.',
          tone: 'zinc',
        },
      ],
      tips: [
        {
          title: 'Categoria como filtro visual',
          body:
            'Escolha uma cor e um prefixo curtos (ex.: LED, AUD, ESTR). A cor ajuda a localizar itens rapidamente nas telas de expedição, separação e conferência.',
        },
      ],
      commonErrors: [
        {
          question: '“Use de 2 a 8 caracteres alfanuméricos no prefixo (A-Z e 0-9).”',
          answer: 'O prefixo da categoria aceita apenas letras maiúsculas e números, sem espaços.',
        },
        {
          question: '“Informe uma cor hexadecimal válida (#RRGGBB).”',
          answer: 'Use o seletor de cor ou digite uma cor no formato #RRGGBB.',
        },
      ],
    },
    {
      id: 'modelos-detalhe',
      title: 'Detalhe do modelo: Cases e Equipamentos físicos',
      lead:
        'Cada modelo tem uma página de detalhe com KPIs, composição/receita, filtros de unidades físicas e ações para adicionar lotes, gerenciar cada unidade, gerar QR Code e excluir com records:delete.',
      paragraphs: [
        'No modelo de Case (/armazem/cases/:caseModelId), a seção Composição do modelo de case exibe a receita de equipamentos Em Case e a capacidade “Máx. novos cases agora”. Cada case físico pode ser criado em lote (até 50 por operação) e vinculado apenas a equipamentos livres já cadastrados; o sistema nunca cria unidades extras além do estoque real.',
        'No modelo de Equipamento (/armazem/modelos/:modelId), se o modelo for rastreado por unidade (trackByAsset), a seção Equipamentos cadastrados permite criar lotes de até 200 unidades, filtrar por status/armazém/case e gerenciar cada unidade. Se for controlado por quantidade, mostra o saldo e o botão Ajustar quantidade / modelo.',
      ],
      bullets: [
        'KPIs de Case: Total de Cases, Disponíveis, Alocados / Em campo, Incompletos / Avariados e Em manutenção; avisos de modelo arquivado.',
        'KPIs de Equipamento: Total Ativos, Disponíveis, Alocados / Em campo, Em manutenção (com contagem de avariados) e, para Em Case, Em Cases / Livres.',
        'Filtros de cases físicos: busca por código (1 ou 00001), apelido ou localização; armazém; status (Todos, Disponível, Manutenção, Avariado e Baixados); integridade (Todos, Completo, Incompleto, Avariado) e “Sem armazém”.',
        'Filtros de equipamentos: busca por código/série/localização/case; armazém; status (Todos, Disponível, Alocado, Em campo, Manutenção, Avariado e Baixados); para Em Case, vínculo (Todos, Em Case, Livres) e “Sem armazém”.',
        'Ações do cabeçalho: Atualizar, Editar modelo, Arquivar/Reativar, Excluir modelo (records:delete) e Adicionar Case / Lote ou Adicionar Equipamento / Lote.',
        'Ações por unidade: Gerenciar (abre o diálogo de detalhe), QR Code (gera/baixa/imprime) e Excluir case/equipamento (records:delete).',
        'Alertas de integridade do case: “Falta Nx {item} (atual/esperado)”, itens acima da receita ou fora da receita.',
      ],
      fields: [
        {
          name: 'Nome do modelo de case *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Mínimo de 2 e máximo de 160 caracteres.',
        },
        {
          name: 'Nome do modelo *',
          type: 'Texto (modelo de item)',
          required: 'Sim',
          rules: 'Mínimo de 2 e máximo de 160 caracteres. Placeholder “Ex.: Painel LED P2.6 Indoor / Moving Beam 380W”.',
        },
        {
          name: 'Enquadramento operacional *',
          type: 'Dois botões de cartão (Equipamento Individual / Equipamento em Case)',
          required: 'Sim',
          rules:
            'Em Case força controle por código individual e estoque por quantidade zero. Individual permite marcar/desmarcar “Checkout controlado por código individual”.',
        },
        {
          name: 'Categoria *',
          type: 'Seletor com busca',
          required: 'Sim',
          rules: 'Somente categorias ativas (ou a atual). Erro “Selecione a categoria do modelo.”.',
        },
        {
          name: 'Marca / Código comercial',
          type: 'Texto',
          required: 'Não',
          rules: 'Até 120 caracteres cada.',
        },
        {
          name: 'Peso (kg) / Peso de tara (kg)',
          type: 'Campo numérico',
          required: 'Não',
          rules: 'Maior ou igual a 0. Para cases é o peso de tara.',
        },
        {
          name: 'Dimensões (cm): Altura, Comprimento, Largura',
          type: 'Campos decimais',
          required: 'Não',
          rules: 'Valores positivos em centímetros, aceitando vírgula. Mensagem de erro específica por dimensão.',
        },
        {
          name: 'Potência (W)',
          type: 'Campo numérico',
          required: 'Não',
          rules: 'Inteiro maior ou igual a 0, em watts.',
        },
        {
          name: 'Quantidade total em estoque *',
          type: 'Campo numérico (Individual por quantidade)',
          required: 'Sim quando não é controlado por código',
          rules: 'Inteiro maior ou igual a 0. Define o saldo operacional do item por Nome × Quantidade.',
        },
        {
          name: 'Descrição',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 3000 caracteres.',
        },
        {
          name: 'Foto do modelo / Foto do modelo de case',
          type: 'Campo de arquivo de imagem',
          required: 'Não',
          rules:
            'Aceita PNG, JPG ou WebP até 5 MB, convertida automaticamente para WebP com miniatura. Botão Remover foto disponível. Placeholder visual “Sem foto cadastrada” quando vazio.',
        },
        {
          name: 'Receita esperada do case',
          type: 'Linhas de item (SearchableSelect + Quantidade)',
          required: 'Sim para o case nascer completo',
          rules:
            'Aceita apenas modelos de equipamento ativos do tipo Em Case. Exige ao menos um item com quantidade inteira > 0 e sem repetição. Alterar a receita avisa quantos cases físicos ficaram com pendência.',
        },
        {
          name: 'Quantidade / Apelido operacional / Localização interna / Observações',
          type: 'Campos do lote físico',
          required: 'Quantidade obrigatória',
          rules:
            'Case: quantidade de 1 a 50; Equipamento: quantidade de 1 a 200. Apelido até 160; localização até 200; observações até 3000. Código manual opcional só quando quantidade = 1 (somente números; em branco gera automático).',
        },
      ],
      actions: [
        {
          label: 'Novo Case / Novo Equipamento / Nova Categoria',
          location: 'Cabeçalho da aba correspondente',
          behavior: 'Abre o diálogo de cadastro do catálogo.',
          conditions: 'Exige equipment:manage.',
        },
        {
          label: 'Adicionar Case / Lote',
          location: 'Página do modelo de case (ativo)',
          behavior: 'Abre o diálogo Novo case físico / lote com a receita do modelo e a capacidade máxima de criação.',
          conditions: 'Exige equipment:manage e modelo ativo.',
        },
        {
          label: 'Adicionar Equipamento / Lote',
          location: 'Página do modelo de equipamento rastreado por unidade',
          behavior: 'Abre o diálogo Novo equipamento / lote com numeração automática 00001+.',
          conditions: 'Exige equipment:manage e modelo Individual/Em Case ativo.',
        },
        {
          label: 'Gerenciar',
          location: 'Linha/card da unidade física',
          behavior:
            'Abre o diálogo de detalhe com QR Code, dados cadastrais, alteração de status operacional (Disponível, Manutenção, Avariado, Baixado), histórico imutável e exclusão (records:delete).',
        },
        {
          label: 'QR Code',
          location: 'Linha/card da unidade física',
          behavior: 'Abre o diálogo QR Code com Baixar QR (PNG) e Imprimir etiqueta.',
        },
        {
          label: 'Vincular / Desvincular equipamento',
          location: 'Detalhe do case físico',
          behavior:
            'Vincula um equipamento livre compatível à receita do case ou desvincula um item. O case exibe pendências de integridade quando a receita não confere.',
        },
        {
          label: 'Sincronizar o armazém dos equipamentos vinculados',
          location: 'Dados cadastrais do case físico',
          behavior: 'Aplica o armazém do case a todos os equipamentos vinculados ao salvar os dados.',
        },
        {
          label: 'Aplicar status',
          location: 'Alterar status operacional (equipamento ou case)',
          behavior:
            'Muda o status físico para Disponível, Manutenção, Avariado ou Baixado. Para Manutenção, Avariado e Baixado exige Motivo *. Baixado é terminal e mantém o histórico imutável.',
        },
        {
          label: 'Baixar QR (PNG) / Imprimir etiqueta',
          location: 'Diálogo QR Code para conferência',
          behavior: 'Baixa o PNG do QR ou abre a janela de impressão com a etiqueta (QR 260px + código + nome do modelo).',
        },
      ],
      statuses: [
        {
          label: 'Disponível / Manutenção / Avariado / Baixado',
          kind: 'Status físico da unidade',
          meaning:
            'Disponível=livre para reserva; Manutenção=em revisão técnica e indisponível; Avariado=com dano registrado; Baixado=retirado definitivamente do estoque (histórico preservado).',
          tone: 'sky',
        },
        {
          label: 'Completo / Incompleto / Avariado',
          kind: 'Integridade do case',
          meaning:
            'Completo quando o conteúdo atual confere com a receita do modelo; Incompleto quando faltam itens ou há excesso/fora da receita; Avariado quando o case está marcado como avariado.',
          tone: 'amber',
        },
        {
          label: 'Alocado / Em campo / Avariado / Cancelado',
          kind: 'Status operacional',
          meaning:
            'Reflete a alocação do item em evento: Alocado (separado, aguardando saída), Em campo (após check-out) etc. Na página do modelo e no detalhe aparecem junto ao status físico.',
          tone: 'violet',
        },
      ],
      commonErrors: [
        {
          question: '“Capacidade insuficiente para criar case(s)”',
          answer:
            'Não há equipamentos Em Case livres suficientes para a receita do modelo. Cadastre/adquira mais unidades ou desaloque itens em eventos.',
        },
        {
          question: '“Nenhum equipamento livre compatível disponível.”',
          answer:
            'Todos os equipamentos compatíveis com a receita do case estão alocados, em manutenção/avariados ou já vinculados a outro case.',
        },
        {
          question: 'Não consigo criar novos cases/unidades no modelo arquivado',
          answer: 'Reative o modelo no botão Reativar antes de criar novas unidades físicas ou usá-lo em novas reservas.',
        },
      ],
    },
  ],
};
