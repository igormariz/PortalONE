import type { ManualModule } from './types';

export const moduleArmazemExpedicao: ManualModule = {
  slug: 'armazem-expedicao',
  order: 8,
  group: 'Operação',
  title: 'Armazém & Expedição',
  shortTitle: 'Armazém & Expedição',
  description:
    'Controle físico do galpão e catálogo por unidade: seleção do Armazém, unidade ativa, fila de separação, conferência de retorno por evento ou livre, expedição com separação de unidades, saída e retorno, conferência por QR Code, leitor ou lista, escolha manual de unidades com “Selecionar X primeiros” e estorno, edição em lote de modelos de Equipamento, Cases, Equipamentos, Categorias e QR Codes.',
  icon: 'warehouse',
  accent: 'amber',
  estimatedMinutes: 22,
  lastUpdated: '2027-01-01',
  whereToFind: [
    'Menu lateral → Armazém → Selecione o Armazém (quando o usuário tem acesso a mais de uma unidade)',
    'Menu lateral → Armazém → aba Expedição',
    'Menu lateral → Armazém → aba Cases',
    'Menu lateral → Armazém → aba Equipamentos',
    'Menu lateral → Armazém → aba Categorias',
    'Menu lateral → Armazém → Expedição → abrir a lista de um evento',
    'Menu lateral → Armazém → abrir um Case ou Equipamento do catálogo',
  ],
  whoCanAccess: [
    'Equipe do Armazém, Expedição, Logística e gestores com acesso ao Armazém',
    'O usuário precisa estar vinculado a pelo menos uma unidade que opera como Armazém em Configurações → Unidades, Matriz e Filiais',
    'Com uma única unidade liberada, o Armazém abre direto nessa unidade; com duas ou mais, é preciso escolher a unidade na tela Selecione o Armazém',
    'Consultar a fila, o catálogo e as conferências exige apenas acesso de leitura ao Armazém',
    'Iniciar separação, alocar unidades, registrar saída ou retorno, registrar avaria, editar o catálogo e criar Cases ou Equipamentos exige permissão de gerenciamento do Armazém',
    'A exclusão permanente de modelos, unidades, categorias e registros só aparece para quem recebeu essa permissão do administrador',
  ],
  audiences: ['Equipe do Armazém', 'Expedição', 'Logística', 'Gestores'],
  overviewKeywords: [
    'armazém',
    'armazem',
    'unidade',
    'unidades',
    'unidade ativa',
    'selecione o armazém',
    'selecione o armazem',
    'trocar unidade',
    'matriz',
    'filial',
    'expedição',
    'expedicao',
    'fila de separação',
    'conferência de retorno',
    'conferencia de retorno',
    'separação',
    'lista de separação',
    'cases',
    'equipamentos',
    'categorias',
    'qr code',
    'leitor',
    'câmera',
    'alocação',
    'saída',
    'retorno',
    'avaria',
    'manutenção',
    'romaneio',
    'estorno',
    'selecionar primeiros',
    'edição em lote',
    'editar em lote',
    'selecionar todos visíveis',
    'seleção em lote',
  ],
  sections: [
    {
      id: 'unidade-ativa',
      title: 'Unidade ativa e seleção do Armazém',
      lead:
        'Todo o módulo Armazém trabalha com uma unidade ativa por vez. Os equipamentos, Cases, contagens e expedições exibidos pertencem à unidade escolhida.',
      paragraphs: [
        'Quando o usuário não está vinculado a nenhuma unidade que opera como Armazém, a tela mostra o aviso “Seu usuário não está vinculado a nenhuma unidade de armazém.”. Se o seu perfil tiver acesso às Configurações, também aparece o botão “Ir para Unidades, Matriz e Filiais”; caso contrário, peça ao administrador para vincular o seu usuário a uma unidade.',
        'Quando existe apenas uma unidade liberada para o usuário, o Armazém abre direto nessa unidade e mostra no alto o selo “Unidade ativa: nome da unidade”. Quando existem duas ou mais unidades, o menu Armazém abre a tela “Selecione o Armazém”, com cartões contendo nome, tipo (Matriz, Filial ou Unidade), cidade, endereço, quantidade de equipamentos e quantidade de Cases. Escolha o cartão desejado e clique em “Acessar armazém”.',
        'Depois de escolher, o selo “Unidade ativa: nome da unidade” aparece no alto das telas do Armazém e o botão “Trocar unidade” permite voltar à tela de seleção. A unidade escolhida é mantida ao trocar de aba, de subaba e ao abrir telas internas, como o detalhe de uma lista de separação, um modelo de Case ou um modelo de Equipamento.',
        'As Categorias do catálogo são compartilhadas entre as unidades, mas continuam exigindo uma unidade ativa válida para serem abertas. Modelos de Equipamento, modelos de Case, Equipamentos, Cases e Kits de equipamentos ficam vinculados a uma unidade: ao criar um novo modelo, Equipamento ou Case, o registro entra automaticamente na unidade ativa, e nas janelas de cadastro e edição a unidade aparece apenas para consulta, sem escolha para trocar de unidade. Ao trocar de unidade, todas as listas, buscas, filtros, contadores e formulários são limpos e recarregados com os dados da nova unidade, sem sobrar nenhum registro da unidade anterior. Modelos de Equipamento e modelos de Case de outra unidade não aparecem e não podem ser editados, arquivados, excluídos nem usados para montar Case, Equipamento ou Kit. Na Expedição e na Conferência, as listas e os eventos continuam visíveis para todas as unidades, mas os itens físicos disponíveis para separação, retirada, retorno e conferência respeitam a unidade ativa; itens de outra unidade não podem ser operados.',
      ],
      bullets: [
        'Nenhuma unidade vinculada: aparece o aviso e o módulo não abre equipamentos, Cases ou expedições.',
        'Uma unidade vinculada: o Armazém abre direto com o selo “Unidade ativa: nome da unidade”.',
        'Duas ou mais unidades: o menu Armazém abre a tela “Selecione o Armazém” com os cartões de cada unidade.',
        'Dentro do Armazém: o botão “Trocar unidade” exibe novamente a tela de escolha.',
        'Modelos de Equipamento, modelos de Case, Equipamentos e Cases pertencem a uma única unidade; cada aba mostra apenas os registros e contadores da unidade ativa.',
        'Ao trocar de unidade, listas, buscas, filtros, contadores e formulários são limpos e recarregados com os dados da nova unidade.',
        'Ao mudar unidades ou permissões em Configurações, as telas abertas se atualizam sozinhas, sem recarregar a página.',
      ],
      images: [
        {
          id: 'armazem-selecao',
          file: 'armazem-selecao.png',
          alt: 'Tela Selecione o Armazém com cartões de unidades, tipo, cidade, endereço, contagens e botão Acessar armazém.',
          caption:
            'Tela Selecione o Armazém: cada cartão mostra nome, tipo (Matriz, Filial ou Unidade), cidade, endereço, quantidade de equipamentos e de Cases, com o botão Acessar armazém.',
          viewport: 'computador',
        },
      ],
      callout: {
        title: 'O que acontece ao acessar outra unidade',
        body:
          'Ao escolher outra unidade, todas as abas passam a listar apenas os modelos de Equipamento, modelos de Case, Equipamentos e Cases daquela unidade, com contadores próprios. Listas, buscas, filtros e formulários em andamento são limpos e recarregados para evitar sobras da unidade anterior. O catálogo de Categorias continua igual para todas as unidades.',
        tone: 'amber',
      },
    },
    {
      id: 'visao-geral',
      title: 'Visão geral do Armazém & Expedição',
      lead:
        'A tela Armazém & Expedição tem o aviso de topo CONTROLE FÍSICO DO GALPÃO & CATÁLOGO TÉCNICO e o título “Armazém & Expedição”. A tela tem quatro abas principais: Expedição, Cases, Equipamentos e Categorias.',
      paragraphs: [
        'A aba Expedição concentra a Fila de separação e a Conferência de retorno. As demais abas formam o catálogo (modelos de Case, modelos de Equipamento e Categorias). Cada modelo tem uma página de detalhe própria para gerenciar as unidades físicas (Cases ou Equipamentos) e emitir QR Codes.',
        'Quem tem apenas acesso de leitura pode consultar as telas. A permissão de gerenciamento do Armazém libera iniciar separação, alocar, registrar saída e retorno, registrar avaria, editar o catálogo, criar Cases e Equipamentos e arquivar modelos. As exclusões permanentes exigem a permissão de exclusão permanente e são registradas na Auditoria com uma cópia do registro excluído.',
        'O cabeçalho sempre traz o botão Atualizar e uma ação conforme a aba: Novo Case (aba Cases), Novo Equipamento (aba Equipamentos) ou Nova Categoria (aba Categorias), visíveis apenas para quem pode gerenciar o Armazém.',
        'Quando a Conferência de retorno registra um item com desfecho Manutenção, o sistema abre automaticamente uma ordem de serviço no módulo Manutenção (Menu lateral → Operação → Manutenção), com origem Conferência de retorno e o código do evento. O item fica bloqueado para novas reservas e separações até a conclusão da manutenção.',
      ],
      images: [
        {
          id: 'armazem-expedicao',
          file: 'armazem-expedicao.png',
          alt: 'Aba Expedição do Armazém com fila de separação e subaba de conferência de retorno.',
          caption:
            'Armazém & Expedição (aba Expedição): subabas Fila de separação e Conferência de retorno, busca por evento, coordenador, produtor, linha ou número da lista e filtros de status da lista (Todas, Aguardando início, Em edição na Logística, Em separação e Separadas).',
          viewport: 'computador',
        },
        {
          id: 'armazem-celular',
          file: 'armazem-mobile.png',
          alt: 'Armazém no celular com fila de separação em cartões.',
          caption:
            'Armazém no celular: os registros da fila viram cartões empilhados com código do evento, nome, data, coordenador, produtor, linha e o botão de ação da lista.',
          viewport: 'celular',
        },
      ],
      callout: {
        title: 'Códigos numéricos únicos do Armazém',
        body:
          'Cases, Equipamentos e Kits de equipamentos usam códigos numéricos sequenciais únicos com pelo menos 5 dígitos (por exemplo, 00001, 00002...). A busca aceita apenas o número (1) ou o código completo (00001) e completa o código com zeros à esquerda até 5 dígitos.',
        tone: 'amber',
      },
    },
    {
      id: 'fila-separacao',
      title: 'Fila de separação',
      lead:
        'A subaba Fila de separação mostra as listas com versão enviadas pela Logística para o evento. É aqui que o Armazém inicia a separação e acompanha o progresso até “Separada”.',
      fields: [
        {
          name: 'Buscar listas de separação',
          type: 'Campo de texto (a busca acontece alguns instantes depois que você para de digitar)',
          required: 'Não',
          rules:
            'O texto de exemplo é “Buscar por código do evento (ex.: E00001 ou 1), coordenador, produtor, linha ou número da lista...”.',
        },
      ],
      actions: [
        {
          label: 'Iniciar separação',
          location: 'Linha da lista com status Aguardando início',
          behavior:
            'Inicia a separação da lista e abre a página de detalhe da lista. O botão fica desabilitado para quem não tem permissão de gerenciamento do Armazém.',
          conditions: 'Exige permissão de gerenciamento do Armazém e lista Enviada ao Armazém ainda não iniciada.',
        },
        {
          label: 'Continuar separação',
          location: 'Linha da lista Em separação',
          behavior: 'Abre a página de detalhe da lista e mostra o contador de itens concluídos em relação ao total (por exemplo, 3/8).',
        },
        {
          label: 'Ver lista',
          location: 'Linha da lista Separada',
          behavior: 'Abre o detalhe da lista em modo consulta, com progresso de 100% e a etiqueta “Separada”.',
        },
      ],
      statuses: [
        {
          label: 'Aguardando início',
          kind: 'Status da lista',
          meaning: 'Lista enviada pela Logística e ainda sem início de separação no Armazém. Libera o botão Iniciar separação.',
          when: 'Depois do envio da lista ao Armazém e antes de iniciar a separação.',
          tone: 'sky',
        },
        {
          label: 'Em edição na Logística',
          kind: 'Status da lista',
          meaning:
            'Lista reaberta pela Logística para edição. A linha fica vermelha com o aviso “Lista sendo editada pela Logística” e o nome de quem abriu a edição. Nenhuma ação fica disponível.',
          when: 'Enquanto a Logística edita a lista antes de reenviar a versão consolidada.',
          tone: 'rose',
        },
        {
          label: 'Em separação',
          kind: 'Status da lista',
          meaning: 'Separação física em andamento no Armazém, com itens pendentes ou parciais.',
          when: 'Entre o início da separação e a conclusão de 100% dos itens.',
          tone: 'violet',
        },
        {
          label: 'Separada',
          kind: 'Status da lista',
          meaning: 'Todos os itens da lista foram conferidos e processados (100%).',
          when: 'Ao concluir a lista. A linha mostra a etiqueta verde Separada e o botão Ver lista.',
          tone: 'emerald',
        },
      ],
      bullets: [
        'Filtros em botões: Todas, Aguardando início, Em edição na Logística, Em separação e Separadas.',
        'Colunas no computador: ID do evento (código como E00001 e nome), Data do evento, Coordenador do evento, Produtor do evento, Linha do evento e Ação.',
        'Cada linha mostra a etiqueta do número da lista (por exemplo, Lista 01) e o texto “lista complementar” quando for uma lista complementar.',
        'O contador acima da lista mostra a quantidade de listas encontradas.',
        'Quando não há listas, aparece “Nenhuma lista de separação na fila” com a explicação de que as listas aparecem ao serem enviadas pela Logística.',
      ],
    },
    {
      id: 'conferencia-retorno',
      title: 'Conferência de retorno',
      lead:
        'A subaba Conferência de retorno permite registrar o retorno dos equipamentos, Cases e equipamentos controlados por quantidade ao Armazém em dois modos: Por evento (itens pendentes daquele evento) ou Conferência livre (qualquer item pendente de retorno de todos os eventos).',
      paragraphs: [
        'A conferência pode ser feita pela leitura de QR Code, digitando o código ou clicando em um item pendente da lista. Ao localizar o item, a janela Conferência de retorno mostra a foto, os dados do item e do evento e permite confirmar a conformidade ou enviar para manutenção.',
        'Os equipamentos controlados por quantidade usam um único código e QR Code para todo o estoque. Ao localizar esse código, a janela mostra a quantidade pendente e permite informar quantas unidades estão voltando, de 1 até o total pendente. É possível devolver parte das unidades em uma conferência e o restante em outra.',
        'Na Conferência livre, quando o mesmo equipamento controlado por quantidade tem retornos pendentes em mais de um evento, a janela mostra o campo Evento do retorno para escolher qual evento será conferido antes de confirmar.',
        'Itens enviados para manutenção mudam o status físico para Manutenção, ficam indisponíveis na Logística e criam uma ordem de manutenção vinculada ao evento de origem. Nos equipamentos controlados por quantidade, a ordem de serviço recebe a mesma quantidade informada, por exemplo 10 un., e essas unidades continuam fora da disponibilidade até a conclusão da manutenção. Itens em conformidade voltam a ficar disponíveis para a Logística imediatamente.',
        'O Histórico de conferências mostra a quantidade devolvida em cada registro, por exemplo 10 un., além do desfecho Em conformidade ou Manutenção, da observação e de quem conferiu.',
      ],
      images: [
        {
          id: 'armazem-retorno',
          file: 'armazem-retorno.png',
          alt: 'Conferência de retorno do Armazém com modos Por evento e Conferência livre, busca por código e histórico.',
          caption:
            'Conferência de retorno: alternância Por evento e Conferência livre, escolha do evento, busca por código ou QR Code com o botão Localizar, lista de itens pendentes de retorno e Histórico de conferências com filtro por resultado.',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Evento em conferência',
          type: 'Campo de escolha (modo Por evento)',
          required: 'Sim no modo Por evento',
          rules:
            'Opções com o código do evento, o nome e a quantidade de itens pendentes. Sem evento selecionado, as listas e o histórico pedem a escolha do evento.',
        },
        {
          name: 'Código do equipamento, Case ou modelo por quantidade para conferir o retorno',
          type: 'Campo de texto e botão QR Code',
          required: 'Sim para localizar por código',
          rules:
            'O texto de exemplo é “Código ou número (ex.: 1 ou 00001)”. Aceita apenas o número ou o código completo, incluindo o código único dos equipamentos controlados por quantidade. O botão de QR Code abre a câmera para preencher o código automaticamente.',
        },
        {
          name: 'Evento do retorno *',
          type: 'Campo de escolha na janela de retorno',
          required: 'Sim quando o equipamento por quantidade tem retornos pendentes em mais de um evento na Conferência livre',
          rules:
            'Lista os eventos com retorno pendente para o equipamento controlado por quantidade, mostrando código, nome e quantidade pendente, por exemplo E00001 · 10 un. Ao escolher outro evento, a quantidade máxima para devolução passa a ser a pendente daquele evento.',
        },
        {
          name: 'Quantidade devolvida *',
          type: 'Campo numérico na janela de retorno',
          required: 'Sim para equipamento controlado por quantidade',
          rules:
            'Aceita número inteiro de 1 até a quantidade pendente do evento. Permite devolver parte das unidades. O texto de exemplo não define um valor fixo: o campo já abre com a quantidade total pendente e pode ser reduzido antes de confirmar.',
        },
        {
          name: 'Buscar itens pendentes de retorno',
          type: 'Campo de texto (a busca acontece alguns instantes depois que você para de digitar)',
          required: 'Não',
          rules:
            'O texto de exemplo é “Buscar por nome, categoria, código ou evento...” (Conferência livre) ou “Buscar por nome, categoria ou código...” (Por evento). Tem botão para limpar a busca.',
        },
        {
          name: 'Filtrar histórico por resultado',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções Todos os resultados, Em conformidade e Manutenção.',
        },
        {
          name: 'Observação para a manutenção (opcional)',
          type: 'Área de texto na janela de retorno',
          required: 'Não',
          rules:
            'Até 2000 caracteres. O texto de exemplo é “Descreva o problema ou observação para a manutenção (opcional)...”. Pode ser deixada em branco.',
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
          behavior: 'Localiza qualquer Equipamento ou Case pendente de retorno de todos os eventos.',
        },
        {
          label: 'Localizar',
          location: 'Campo de código ou QR Code',
          behavior:
            'Confere o código ou o QR Code lido e abre a janela Conferência de retorno do item encontrado. Sem evento no modo Por evento, pede “Selecione o evento para localizar o item pendente.”.',
        },
        {
          label: 'Ler QR Code para conferência de retorno',
          location: 'Ícone de QR ao lado do campo de código',
          behavior: 'Abre a câmera para ler o QR Code e preencher o código.',
        },
        {
          label: 'Conferir',
          location: 'Linha de item pendente de retorno',
          behavior: 'Abre a janela Conferência de retorno do item. Também é possível abrir clicando em qualquer ponto da linha.',
        },
        {
          label: 'Conferir em conformidade',
          location: 'Rodapé da janela Conferência de retorno, à direita',
          behavior:
            'Registra o retorno sem problemas. O item muda para Disponível e o aviso mostra “Item conferido em conformidade e disponível para a Logística.”. Nos equipamentos controlados por quantidade, dá entrada da quantidade informada e libera imediatamente esse saldo para a Logística e o Armazém.',
          conditions: 'Exige permissão de gerenciamento do Armazém.',
        },
        {
          label: 'Enviar para manutenção',
          location: 'Rodapé da janela Conferência de retorno, à esquerda',
          behavior:
            'Abre o campo de observação para manutenção. Ao confirmar com “Confirmar envio”, registra a ordem de manutenção, marca o item como Manutenção e mostra o aviso de envio. Nos equipamentos controlados por quantidade, a ordem de serviço recebe a quantidade devolvida e essas unidades ficam indisponíveis até a conclusão.',
          conditions: 'Exige permissão de gerenciamento do Armazém.',
        },
        {
          label: 'Confirmar envio',
          location: 'Painel de manutenção da janela',
          behavior: 'Confirma o envio para manutenção com a observação opcional.',
        },
        {
          label: 'Voltar',
          location: 'Painel de manutenção da janela',
          behavior: 'Volta para a escolha entre Conferir em conformidade e Enviar para manutenção.',
        },
      ],
      statuses: [
        {
          label: 'Em conformidade',
          kind: 'Resultado do retorno',
          meaning: 'Retorno conferido sem problemas. Etiqueta verde com o registro no histórico.',
          tone: 'emerald',
        },
        {
          label: 'Manutenção',
          kind: 'Resultado do retorno',
          meaning:
            'Item enviado para manutenção. O status físico fica Manutenção e o item fica indisponível para novos eventos até ser regularizado. Nos equipamentos controlados por quantidade, a quantidade enviada fica reservada na ordem de serviço e fora do saldo disponível.',
          tone: 'amber',
        },
        {
          label: 'Sem foto cadastrada',
          kind: 'Aviso de foto',
          meaning: 'O modelo do item não possui foto principal cadastrada no catálogo.',
          tone: 'zinc',
        },
      ],
      commonErrors: [
        {
          question: '“Digite o código do equipamento / Case ou use a câmera para ler o QR Code.”',
          answer:
            'Informe o código numérico (por exemplo, 1 ou 00001, ou o código único do modelo por quantidade) ou use o botão de QR Code antes de clicar em Localizar.',
        },
        {
          question: '“Selecione o evento para confirmar o retorno.”',
          answer:
            'Na Conferência livre com retorno pendente em mais de um evento, escolha no campo Evento do retorno qual evento será conferido. Na Conferência por evento, selecione o evento no alto da tela antes de localizar o código.',
        },
        {
          question: '“Informe uma quantidade inteira entre 1 e 10 unidade(s).” (exemplo)',
          answer:
            'A quantidade devolvida precisa ser um número inteiro a partir de 1 e não pode passar do total pendente do evento escolhido.',
        },
        {
          question: '“Você pode consultar os itens pendentes, mas não tem permissão para confirmar retornos.”',
          answer:
            'O seu perfil tem apenas acesso de leitura ao Armazém. Peça ao administrador a permissão de gerenciamento do Armazém para confirmar retornos e manutenções.',
        },
      ],
      tips: [
        {
          title: 'QR Code impresso',
          body:
            'A etiqueta do item pode ser baixada em PNG ou impressa pela janela QR Code, na aba Equipamentos ou no detalhe do Case ou Equipamento. O QR Code contém o código numérico do Armazém.',
        },
      ],
    },
    {
      id: 'lista-separacao',
      title: 'Detalhe da lista de separação',
      lead:
        'A página da lista tem o aviso de topo LISTA DE SEPARAÇÃO DO ARMAZÉM e mostra o resumo, o progresso, os dados do evento, os blocos de auditoria e os itens separados entre “Equipamentos retirados (Devolver ao estoque)” e “Equipamentos adicionados (Separar para o evento)”.',
      paragraphs: [
        'O botão Iniciar separação aparece nas listas Aguardando início. Enquanto a lista está Aguardando início ou Em edição pela Logística, a conferência dos itens fica bloqueada. A lista em edição exibe a faixa vermelha com o cadeado e o nome de quem abriu a edição na Logística.',
        'Para separar cada item, o Armazém usa a busca por código ou QR Code (número ou código completo) ou clica na quantidade separada para abrir a Seleção Manual de Saída. Cada unidade confirmada vira uma etiqueta de código na linha. O estorno devolve a unidade à lista.',
        'Nos equipamentos controlados por quantidade, o Armazém lê o código único ou o QR Code do modelo. A janela Separação em lote mostra a foto, o código, o necessário, o já separado, o restante e o saldo disponível em estoque, e pede a quantidade a separar de 1 até o restante da linha. A saída só é confirmada quando há saldo disponível e atualiza a lista e o estoque na hora.',
      ],
      images: [
        {
          id: 'armazem-lista',
          file: 'armazem-lista.png',
          alt: 'Página de detalhe de uma Lista de separação com progresso, itens adicionados e retirados e busca por código.',
          caption:
            'Detalhe da lista de separação: etiquetas de status, botões Voltar para Expedição e Imprimir lista, dados do evento, blocos de auditoria, progresso de itens concluídos e blocos de itens retirados e adicionados com busca por código ou QR Code.',
          viewport: 'computador',
        },
      ],
      actions: [
        {
          label: 'Voltar para Expedição',
          location: 'Topo da página da lista',
          behavior: 'Volta para a aba Expedição do Armazém.',
        },
        {
          label: 'Imprimir lista',
          location: 'Topo da página da lista',
          behavior: 'Abre a versão para impressão da Lista de equipamentos do evento.',
        },
        {
          label: 'Iniciar separação',
          location: 'Painel “Lista aguardando início da separação”',
          behavior:
            'Inicia a separação e libera a conferência dos itens. Aviso: “Separação da Lista 01 iniciada no Armazém.”.',
          conditions: 'Exige permissão de gerenciamento do Armazém e status Enviada ao Armazém.',
        },
        {
          label: 'Confirmar',
          location: 'Barra “Digite o código” (QR Code, leitor ou digitação)',
          behavior:
            'Consulta o código e abre a janela de confirmação do item (Confirmar saída do equipamento ou Confirmar devolução ao estoque). Para equipamento controlado por quantidade, abre a janela Separação em lote.',
        },
        {
          label: 'Confirmar saída do equipamento / Confirmar devolução ao estoque',
          location: 'Janela de confirmação do item',
          behavior:
            'Confirma a unidade no item correspondente, mostra “Unidade confirmada na separação.” ou “Unidade devolvida ao estoque.” e atualiza a quantidade processada.',
        },
        {
          label: 'Confirmar saída (exemplo: Confirmar saída (10)) / Confirmar devolução (exemplo: Confirmar devolução (4))',
          location: 'Janela Separação em lote',
          behavior:
            'Confirma a quantidade informada de 1 até o restante da linha para o equipamento controlado por quantidade, valida o saldo disponível e atualiza a quantidade processada e o estoque na hora.',
          conditions: 'Exige permissão de gerenciamento do Armazém e lista em separação.',
        },
        {
          label: 'Estornar unidade',
          location: 'Etiqueta de unidade já confirmada (ícone X)',
          behavior: 'Remove a unidade da conferência (estorno) e atualiza a quantidade processada do item.',
          conditions: 'Exige permissão de gerenciamento do Armazém e lista não bloqueada.',
        },
        {
          label: '100%',
          location: 'Linha do item (controles de quantidade processada)',
          behavior:
            'Marca o item como 100% processado e conferido. Fica disponível conforme a permissão e o bloqueio da lista.',
          conditions: 'Exige permissão de gerenciamento do Armazém e lista em separação.',
        },
        {
          label: 'Limpar filtros',
          location: 'Bloco de itens quando há busca ou categoria ativa',
          behavior: 'Limpa a busca por texto e o filtro de categoria do bloco.',
        },
      ],
      fields: [
        {
          name: 'Código ou número do item ou Case',
          type: 'Campo de texto e botão QR Code',
          required: 'Sim para confirmar por código',
          rules:
            'O texto de exemplo é “Digite o código”. Aceita apenas o número (1) ou o código completo (00001). O botão de QR Code abre a câmera. No bloco de itens retirados a ação é devolver ao estoque; no de adicionados, separar para o evento.',
        },
        {
          name: 'Buscar por nome, código ou observação...',
          type: 'Campo de texto',
          required: 'Não',
          rules: 'Filtra os itens do bloco (retirados ou adicionados). O botão X limpa a busca.',
        },
        {
          name: 'Todas as categorias',
          type: 'Campo de escolha de categoria',
          required: 'Não',
          rules: 'Filtra os itens do bloco pela categoria do catálogo.',
        },
        {
          name: 'Quantidade processada do item',
          type: 'Campo numérico na linha do item',
          required: 'Não',
          rules:
            'Aceita apenas dígitos (até 4 caracteres). O valor fica limitado entre 0 e a quantidade pedida e é salvo ao sair do campo ou pressionar Enter.',
        },
        {
          name: 'Quantidade para separação / Quantidade para devolução *',
          type: 'Campo numérico com botões de menos e mais na janela Separação em lote',
          required: 'Sim no equipamento controlado por quantidade',
          rules:
            'Aceita número inteiro de 1 até o restante da linha. Na saída, também respeita o saldo disponível em estoque do equipamento. Mostra o saldo disponível em estoque e o total restante antes de confirmar.',
        },
        {
          name: 'Conferido',
          type: 'Caixa de seleção na linha do item',
          required: 'Não',
          rules: 'Marca o item como conferido e inclui o item no progresso de itens concluídos.',
        },
      ],
      statuses: [
        {
          label: 'Em edição pela Logística',
          kind: 'Status da lista',
          meaning: 'Faixa vermelha com cadeado informando que a separação está bloqueada até o reenvio pela Logística.',
          tone: 'rose',
        },
        {
          label: 'Aguardando início / Enviada ao Armazém',
          kind: 'Status da lista',
          meaning: 'Exibe o painel azul “Lista aguardando início da separação” e o botão Iniciar separação.',
          tone: 'sky',
        },
        {
          label: 'Em separação',
          kind: 'Status da lista',
          meaning: 'Separação liberada. Os itens podem ser confirmados, estornados e marcados como 100%.',
          tone: 'violet',
        },
        {
          label: 'Separada / Concluída',
          kind: 'Status da lista',
          meaning: 'Lista com 100% dos itens processados. Barra verde e somente consulta ou impressão.',
          tone: 'emerald',
        },
      ],
    },
    {
      id: 'selecao-manual',
      title: 'Seleção Manual de Saída — Selecionar primeiros',
      lead:
        'Ao clicar na quantidade separada de um item adicionado (quando ainda falta separar), abre a janela com o aviso de topo SELEÇÃO MANUAL DE SAÍDA. Ela lista os itens físicos disponíveis para saída naquela linha ou, nos itens controlados por quantidade, pede o número de unidades.',
      paragraphs: [
        'O cabeçalho da janela mostra o tipo (Case ou Equipamento), a categoria, “Precisa:”, “Já separados:” e “Selecionados:” com a quantidade restante. No modo com código ou QR Code, a lista pode ser pesquisada por código ou série e permite marcar várias unidades de uma vez, respeitando o limite restante.',
        'O botão “Selecionar X primeiros” (por exemplo, Selecionar 3 primeiros) marca automaticamente as primeiras unidades disponíveis exibidas, respeitando o limite restante. As unidades selecionadas são confirmadas juntas com o botão Confirmar saída.',
        'No celular e em telas menores, a lista de separação usa um formato compacto com as colunas abreviadas Prec. (Precisa) e Sep. (Separados), mantendo os mesmos dados e ações da tabela no computador.',
      ],
      fields: [
        {
          name: 'Buscar itens disponíveis por código ou série',
          type: 'Campo de texto',
          required: 'Não',
          rules:
            'O texto de exemplo é “Buscar por código (ex.: 1 ou 00001) ou série...”. Busca por código, série, observação ou notas, ignorando acentos e zeros à esquerda.',
        },
        {
          name: 'Quantidade para saída',
          type: 'Campo numérico com botões de menos e mais',
          required: 'Sim no modo por quantidade',
          rules:
            'Mínimo 1 e máximo o saldo disponível em estoque. Mostra “Saldo disponível em estoque: [quantidade] un.”.',
        },
      ],
      actions: [
        {
          label: 'Selecionar 3 primeiros (exemplo)',
          location: 'Lista de itens disponíveis (modo com código ou QR Code)',
          behavior:
            'Seleciona automaticamente o restante das unidades a partir das primeiras opções disponíveis.',
        },
        {
          label: 'Limpar seleção',
          location: 'Lista de itens disponíveis',
          behavior: 'Desmarca todas as unidades selecionadas manualmente.',
        },
        {
          label: 'Confirmar saída',
          location: 'Rodapé da janela',
          behavior:
            'Envia os códigos selecionados ou a quantidade e registra a saída. Fica desabilitado sem seleção ou com quantidade fora do limite. Mostra “Confirmando...” durante o envio.',
        },
        {
          label: 'Cancelar',
          location: 'Rodapé da janela',
          behavior: 'Fecha a janela sem confirmar.',
        },
      ],
      commonErrors: [
        {
          question: '“Limite de 3 itens atingido.” (exemplo)',
          answer:
            'Você já selecionou todas as unidades restantes da linha. Desmarque uma unidade ou confirme a saída das selecionadas.',
        },
        {
          question: '“Nenhum item disponível para saída neste período.”',
          answer:
            'As unidades podem estar reservadas para outro evento na mesma janela, em manutenção ou sem saldo. Verifique as reservas e o status do Armazém.',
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
      title: 'Expedição do evento',
      lead:
        'A página de expedição do evento consolida as listas enviadas pela Logística, as demandas planejadas e as alocações físicas. O cabeçalho traz as ações do evento, o bloqueio por lista em edição, cinco indicadores e as abas 1. Separação & Expedição Física e 2. Romaneio / Lista de embalagem.',
      paragraphs: [
        'Bloqueio por lista: se existir uma lista em edição pela Logística, a separação, a alocação, a leitura por código ou QR Code, a conferência por quantidade e a expedição ficam bloqueadas até o reenvio. Se a Lista 01 aguarda início de separação, o sistema pede clicar em Iniciar separação antes de separar itens.',
        'Quando a lista é revisada depois do envio, aparece a faixa âmbar “Lista revisada pela Logística após o envio”, orientando a conferir as quantidades solicitadas mais recentes antes de concluir a saída das unidades.',
      ],
      bullets: [
        'Indicadores: Demandados (planejados pela Logística), Separados (alocados no galpão), Em Campo (saída confirmada), Devolvidos (retorno conferido) e Avariados (com registro técnico).',
        'Ações em lote (para quem pode gerenciar o Armazém, com o evento não finalizado nem cancelado e na aba de separação): Alocar disponíveis automaticamente, Registrar saída em lote e Registrar retorno em lote.',
        'Ações do cabeçalho: Abrir Conferência (QR Code ou leitor), bloqueado se houver lista em edição ou separação pendente de início; Atualizar; e Ver Evento, para quem tem acesso a Eventos.',
        'O bloco Listas recebidas da Logística mostra cada lista com status, progresso, botão Iniciar separação e Imprimir lista.',
        'A aba 2. Romaneio / Lista de embalagem gera o Romaneio de Expedição e Conferência com a lista planejada, as unidades físicas e os campos de assinatura, além do botão Imprimir Romaneio.',
      ],
      statuses: [
        {
          label: 'Demandado / Separado / Em Campo / Devolvido / Avariado',
          kind: 'Status da alocação',
          meaning:
            'Separado aguarda saída; Em campo aparece depois do registro de saída; Devolvido aparece depois do registro de retorno; Avariado quando há registro de avaria; Cancelado quando a unidade é desalocada.',
          tone: 'sky',
        },
        {
          label: 'Pronto para saída / Em campo / Devolvido / Com avaria',
          kind: 'Status da expedição do evento',
          meaning: 'Resumo consolidado do estágio físico do evento exibido no cabeçalho.',
          tone: 'amber',
        },
        {
          label: 'Lista revisada pela Logística',
          kind: 'Aviso de revisão',
          meaning:
            'A lista foi reaberta e reenviada. Confira as quantidades mais recentes antes de concluir a saída das unidades.',
          tone: 'amber',
        },
      ],
      actions: [
        {
          label: 'Alocar disponíveis automaticamente',
          location: 'Barra de ações em lote',
          behavior:
            'Aloca automaticamente unidades disponíveis conforme a janela logística. Também pode ser acionada por demanda pelo botão Automático.',
          conditions:
            'Exige janela logística definida, permissão de gerenciamento do Armazém, evento não finalizado nem cancelado e ausência de bloqueio.',
        },
        {
          label: 'Registrar saída em lote',
          location: 'Barra de ações em lote',
          behavior: 'Registra a saída de todas as unidades alocadas selecionadas ou aptas.',
        },
        {
          label: 'Registrar retorno em lote',
          location: 'Barra de ações em lote',
          behavior: 'Conclui o retorno das unidades que estão Em campo.',
        },
        {
          label: 'Escolher físico',
          location: 'Linha de demanda (para quem pode gerenciar o Armazém)',
          behavior:
            'Abre a janela Alocar Unidade Física para escolher um Case ou Equipamento disponível na janela do evento.',
        },
        {
          label: 'Automático',
          location: 'Linha de demanda',
          behavior: 'Tenta alocar automaticamente uma unidade disponível para aquela demanda.',
        },
        {
          label: 'Saída / Retorno / Desalocar / Avaria',
          location: 'Cartão de unidade alocada',
          behavior:
            'Saída confirma a retirada da unidade; Retorno abre a janela de conferência de retorno; Desalocar libera a unidade ao estoque; Avaria abre a janela Registrar Avaria. Para Cases, o bloco expansível mostra a relação dos equipamentos internos e o botão Avaria de cada equipamento Em campo.',
        },
      ],
      fields: [
        {
          name: 'Unidade disponível no período *',
          type: 'Campo de escolha com busca (janela de alocação)',
          required: 'Sim',
          rules:
            'Busca por código, apelido, modelo, série ou armazém. Quando não há unidade, mostra “Nenhuma unidade disponível para a janela do evento. Verifique reservas sobrepostas e o status do Armazém.”.',
        },
        {
          name: 'Confirmo que desejo alocar este Case incompleto.',
          type: 'Caixa de seleção',
          required: 'Sim quando o Case está Incompleto',
          rules:
            'Obrigatória para alocar um Case com pendência de integridade. O sistema guarda a relação dos itens atualmente presentes no Case.',
        },
        {
          name: 'Descrição da avaria *',
          type: 'Área de texto na janela Registrar Avaria',
          required: 'Sim',
          rules:
            'Mínimo de 2 caracteres e até 2000. O texto de exemplo é “Descreva o dano identificado na conferência...”. A unidade é devolvida como avariada e o registro físico fica Avariado.',
        },
        {
          name: 'Saída (itens por quantidade)',
          type: 'Campo numérico',
          required: 'Sim para registrar saída por quantidade',
          rules:
            'Número inteiro entre 0 e a quantidade solicitada. Não pode ser menor que as unidades já devolvidas ou avariadas. Tem o botão “Marcar saída total” e o botão Salvar.',
        },
        {
          name: 'Devolvidos / Faltantes / avariados (itens por quantidade)',
          type: 'Campos numéricos',
          required: 'Sim no retorno por quantidade',
          rules:
            'A soma não pode ultrapassar a saída registrada. Se houver faltantes ou avariados, a Observação obrigatória * deve descrever o ocorrido.',
        },
        {
          name: 'Observação obrigatória *',
          type: 'Área de texto',
          required: 'Sim quando há faltantes ou avariados',
          rules: 'Até 2000 caracteres. O texto de exemplo é “Descreva o que faltou ou foi avariado...”.',
        },
      ],
      commonErrors: [
        {
          question: 'Os botões de separar ou alocar estão desabilitados',
          answer:
            'Confira o aviso de bloqueio: lista em edição pela Logística, Lista 01 aguardando início de separação ou evento finalizado ou cancelado.',
        },
        {
          question: '“A janela logística (saída e retorno) ainda não foi definida pela Logística.”',
          answer:
            'A alocação física exige a janela logística definida para evitar que a mesma unidade seja usada em dois eventos ao mesmo tempo. Peça à Logística para definir a janela no evento.',
        },
        {
          question: '“Descreva a observação das unidades faltantes ou avariadas.”',
          answer: 'Ao informar faltantes ou avariados no retorno por quantidade, preencha a Observação obrigatória.',
        },
      ],
    },
    {
      id: 'conferencia-scanner',
      title: 'Conferência de expedição (Câmera QR, leitor ou digitação)',
      lead:
        'A tela de conferência de expedição permite conferir saídas e retornos de unidades físicas usando a câmera do aparelho para QR Code, um leitor conectado por cabo ou sem fio, a digitação do código ou a escolha na lista. Também concentra os itens controlados por quantidade.',
      paragraphs: [
        'O topo mostra o código e o nome do evento, o status da expedição, o cliente, o local, a janela logística, os botões Ler QR com a Câmera e Fechar Câmera, Som ligado ou Mudo, a barra de progresso de saída e retorno e o alternador de modo Saída ou Retorno.',
        'A conferência respeita os mesmos bloqueios da expedição: lista em edição bloqueia todas as leituras e mostra a faixa com cadeado. Sem permissão de gerenciamento do Armazém, a tela fica em modo consulta com aviso âmbar.',
      ],
      fields: [
        {
          name: 'Código do equipamento ou Case (leia no leitor ou digite)',
          type: 'Campo de texto',
          required: 'Sim para leitura manual',
          rules:
            'O texto de exemplo é “Ex.: 00001 ou 1”. Aceita apenas o número ou o código completo. O botão Confirmar envia a leitura. A opção “Modo leitor contínuo (manter foco)” captura a leitura do leitor sem clicar no campo, confirmando com Enter quando há 3 ou mais caracteres.',
        },
        {
          name: 'Ou selecione na lista',
          type: 'Campo de escolha com busca',
          required: 'Não',
          rules:
            'Busca por código (por exemplo, 1 ou 00001), série ou modelo. Mostra imagem, código, etiqueta “Já separado” ou “Disponível no armazém”, modelo, série e armazém ou cidade. Ao escolher, a leitura é registrada.',
        },
        {
          name: 'Câmera',
          type: 'Campo de escolha de câmera (quando há mais de uma)',
          required: 'Não',
          rules: 'Opção “Câmera padrão” e as câmeras encontradas. O botão Trocar câmera aparece durante a leitura.',
        },
      ],
      actions: [
        {
          label: 'Ler QR com a Câmera / Fechar Câmera',
          location: 'Cartão superior',
          behavior:
            'Abre ou fecha a câmera para leitura contínua de QR Code, com som e pausa entre leituras. Exige conexão segura e permissão de câmera do navegador.',
        },
        {
          label: 'Som ligado / Mudo',
          location: 'Cartão superior',
          behavior: 'Liga ou desliga o som de sucesso e erro das leituras.',
        },
        {
          label: 'Saída / Retorno',
          location: 'Alternador de modo',
          behavior: 'Define se a leitura registra a saída ou o retorno das unidades.',
        },
        {
          label: 'Confirmar',
          location: 'Formulário de leitura manual',
          behavior:
            'Envia o código digitado ou lido. Sem código, exibe o alerta “Código obrigatório” com “Digite ou bipe o código do equipamento ou Case.”.',
        },
        {
          label: 'Registrar avaria',
          location: 'Resultado da leitura (unidade retirada) ou cartão de alocação',
          behavior: 'Abre a janela Registrar Avaria para documentar o dano.',
        },
        {
          label: 'Conferir conteúdo / Recolher',
          location: 'Cartão de Case na coluna Acompanhamento em tempo real',
          behavior: 'Abre ou recolhe a lista de equipamentos internos do Case com os status individuais.',
        },
        {
          label: 'Confirmar saída',
          location: 'Janela Confirmar saída de Case incompleto',
          behavior:
            'Reenvia a leitura aceitando a saída de um Case incompleto. A pendência fica registrada no histórico do Case.',
        },
      ],
      statuses: [
        {
          label: 'Leitura concluída',
          kind: 'Resultado da leitura',
          meaning: 'Leitura aceita com a etiqueta da ação (Saída, Separação com saída ou Retorno), o código e o modelo do item.',
          tone: 'emerald',
        },
        {
          label: 'Leitura não concluída',
          kind: 'Resultado da leitura',
          meaning:
            'Leitura recusada com a mensagem do sistema (item não encontrado, item já selecionado, Case incompleto etc.).',
          tone: 'rose',
        },
        {
          label: 'Câmera ativa / Aguardando câmera',
          kind: 'Estado da câmera',
          meaning: 'Indica que a câmera está capturando QR Codes ou aguardando a inicialização.',
          tone: 'emerald',
        },
        {
          label: 'Já separado / Disponível no armazém',
          kind: 'Status da unidade na lista',
          meaning: 'Já separado indica unidade reservada ou separada para um evento; Disponível no armazém indica unidade livre.',
          tone: 'amber',
        },
      ],
      commonErrors: [
        {
          question: '“A câmera exige conexão segura. Acesse o Portal ONE por um endereço seguro.”',
          answer:
            'Acesse o sistema por um endereço seguro para liberar a câmera, ou use o leitor conectado por cabo ou sem fio e a digitação.',
        },
        {
          question: '“Permissão de câmera negada pelo navegador...”',
          answer: 'Libere o acesso à câmera no ícone ao lado do endereço do site e clique em Tentar novamente.',
        },
        {
          question: '“Digite ou bipe o código do equipamento ou Case.”',
          answer: 'Informe um código antes de clicar em Confirmar, ou use a lista ou a câmera.',
        },
      ],
    },
    {
      id: 'catalogo',
      title: 'Catálogo: Cases, Equipamentos e Categorias',
      lead:
        'As abas Cases, Equipamentos e Categorias formam o catálogo do Armazém. Cada modelo pode ser criado, editado, arquivado ou reativado e excluído por quem tem permissão de exclusão permanente, e os modelos de Equipamento podem ser selecionados e editados em lote. Modelos arquivados continuam visíveis com o filtro “Exibir modelos arquivados” ou “Exibir categorias arquivadas”.',
      paragraphs: [
        'As Categorias organizam o catálogo com nome, prefixo visual de 2 a 8 caracteres (A-Z e 0-9), cor e descrição. O prefixo aparece nas etiquetas de categoria; os códigos numéricos do Armazém continuam sendo uma sequência única geral (00001 em diante).',
        'Os Equipamentos são controlados de duas formas: por código individual (cada unidade tem código único e QR Code e pode ficar avulsa ou vinculada a um Case físico) ou por quantidade (o estoque é controlado por Nome × Quantidade, com um único código e QR Code, e pode ser vinculado a Cases físicos por quantidade). Unidades ou quantidades vinculadas a Cases saem automaticamente da disponibilidade avulsa. Modelos de Case combinam equipamentos dos dois tipos em uma receita esperada, e a integridade do Case físico é calculada em relação a essa receita.',
        'Modelos de Equipamento e modelos de Case pertencem à unidade ativa do Armazém. As abas Cases e Equipamentos mostram apenas os modelos da unidade escolhida, e todo modelo criado é gravado nessa unidade. As janelas de cadastro e edição mostram a Unidade ativa em um quadro somente para consulta, sem seletor de armazém. Na receita de um modelo de Case só entram modelos de Equipamento da mesma unidade ativa.',
        'Nas abas Cases e Equipamentos, os botões “Cartões” e “Tabela” aparecem na barra de filtros e alternam a forma de exibir os modelos. A visualização em Cartões é a inicial e mantém a ficha com foto e resumo. A visualização em Tabela ajuda a consultar muitos itens rapidamente e a fazer edições em lote, mostrando os modelos em linhas organizadas. A escolha fica salva automaticamente no aparelho e continua valendo ao abrir um modelo e voltar, ao trocar de unidade ou ao abrir a página novamente. Ao alternar entre Cartões e Tabela, a busca digitada, o filtro de categoria e os modelos já selecionados para edição em lote continuam intactos.',
        'Na visualização em Tabela da aba Equipamentos, cada linha mostra a caixa de seleção para edição em lote, a miniatura da foto, o nome do modelo, a marca e o código comercial, o selo Arquivado quando for o caso, a categoria, a indicação de controle por código individual ou por quantidade com o código e o botão QR Code, o saldo disponível para reserva, o total de unidades, as unidades em Cases, a manutenção quando houver e as ações Gerenciar, Editar, Arquivar ou Reativar e Excluir. No cabeçalho da primeira coluna, a caixa de seleção seleciona todos os modelos visíveis e desmarca todos de uma vez, acompanhando o botão “Selecionar todos visíveis” e “Desmarcar visíveis”. As linhas marcadas recebem um destaque suave.',
        'Na visualização em Tabela da aba Cases, cada linha mostra a miniatura da foto, o nome do modelo de Case com o selo Arquivado quando for o caso, a categoria, o resumo de disponibilidade com total de Cases físicos, disponíveis para reserva, em campo e em manutenção, a quantidade de completos e incompletos, a quantidade máxima de novos Cases, os itens da receita com suas quantidades e as ações Gerenciar cases, Editar, Arquivar ou Reativar e Excluir. No celular, a visualização em Tabela se adapta em linhas compactas, mantendo as informações e ações principais sem alargar a tela para os lados.',
        'Na aba Equipamentos, quem tem permissão de gerenciamento do Armazém pode marcar vários modelos e alterar os dados deles de uma só vez. Cada cartão de Equipamento tem uma caixa de seleção no canto e, na visualização em Tabela, cada linha tem a caixa de seleção na primeira coluna; ao marcar, o cartão ou a linha recebe um destaque suave e o modelo entra na seleção. A seleção é limpa ao trocar de unidade, ao sair da aba Equipamentos e depois de aplicar as alterações, mas não ao alternar entre Cartões e Tabela.',
        'Acima dos cartões ou da tabela aparece uma barra compacta com o botão “Selecionar todos visíveis”, o botão “Limpar seleção”, o contador de modelos selecionados e o botão “Editar em lote”. “Selecionar todos visíveis” marca somente os modelos que estão aparecendo na tela depois da busca e do filtro de categoria; se todos os visíveis já estiverem marcados, o botão passa a mostrar “Desmarcar visíveis”. Quando a seleção tem modelos escondidos pela busca ou pelo filtro, o contador mostra o total selecionado e quantos estão visíveis, por exemplo “5 selecionado(s) · 3 visíveis”. O botão “Editar em lote (X)” mostra a quantidade de modelos selecionados.',
        'O botão “Editar em lote (X)” abre a janela “Editar modelos em lote” com a lista compacta dos modelos selecionados. Nenhum campo é alterado sem querer: cada campo tem a chave “Alterar” desmarcada por padrão. Marque apenas os campos que devem mudar: categoria, marca, código comercial, descrição, peso, potência, altura, comprimento, largura e controle do equipamento (código individual ou por quantidade). Campos não marcados continuam exatamente como estavam. Deixar marca, código comercial, descrição, peso, potência ou dimensão em branco limpa aquele campo nos modelos selecionados. O botão “Aplicar alterações (X)” fica desativado enquanto nenhum campo estiver marcado.',
        'No controle do equipamento, ao escolher “Por quantidade”, escolha como o estoque será definido: “Manter a quantidade atual de equipamentos ativos de cada modelo” (recomendado), que usa a contagem de equipamentos ativos de cada modelo, ou “Definir quantidade fixa em estoque para todos”, que informa um mesmo saldo para todos os modelos selecionados que ficarem por quantidade. Modelos que já são controlados por quantidade só têm o estoque alterado quando você escolhe a quantidade fixa.',
        'Antes de converter modelos com equipamentos individuais ou quando algum modelo selecionado tem impedimento, o sistema abre a janela de confirmação e não altera nada ainda. Ela lista os modelos que serão convertidos no formato “3 individuais → estoque 3 + 1 código/QR único”, informa quando há unidades em Cases que serão convertidas automaticamente para quantidade nos mesmos Cases e mostra os modelos bloqueados com o motivo. Sem bloqueios, clique em “Excluir individuais e converter (X)” para excluir os equipamentos individuais, gerar um único código e QR Code para todo o estoque de cada modelo convertido e manter o histórico de conferências e ordens de serviço já concluídas. Com bloqueios, clique em “Ignorar bloqueados e aplicar nos X elegíveis” para atualizar somente os modelos sem impedimento, deixando os bloqueados intactos; se todos estiverem bloqueados, a janela mostra apenas o aviso e o botão “Fechar”. O botão “Cancelar” fecha a confirmação sem alterar nada e mantém a janela de edição aberta para ajuste.',
        'As mesmas regras da conversão de um único modelo valem para a edição em lote: não é possível converter modelos que têm unidades alocadas, em campo ou em separação em andamento em um evento, ou que possuem ordem de serviço de manutenção em aberto em uma unidade ou Case, com o código da ordem aparecendo no motivo. Unidades que estiverem em Cases são convertidas automaticamente para quantidade e continuam nos mesmos Cases, sem bloquear a conversão. Também ficam bloqueados os modelos por quantidade que têm quantidade vinculada a Cases, saída ou manutenção por quantidade em andamento ao tentar voltar para código individual. Depois de aplicar, as listas e os cartões são atualizados, o aviso de conclusão resume quantos modelos foram atualizados, convertidos e quantos equipamentos individuais foram removidos, e as outras telas abertas recebem a atualização automaticamente sem precisar recarregar a página.',
      ],
      images: [
        {
          id: 'armazem-equipamentos',
          file: 'armazem-equipamentos.png',
          alt: 'Aba Equipamentos do Armazém com botões Cartões e Tabela, caixas de seleção nos cartões, barra de edição em lote, filtros e ações.',
          caption:
            'Aba Equipamentos: busca por nome, marca, código ou categoria, filtro de categoria, caixa de seleção “Exibir modelos arquivados”, botões “Cartões” e “Tabela”, caixas de seleção nos cartões, barra com “Selecionar todos visíveis”, “Limpar seleção”, contador e “Editar em lote”, além dos cartões com categoria, tipo (Código individual ou Quantidade · Cód. 00412), saldo disponível para reserva, selo de unidades em Cases, total de unidades e ações Editar, Arquivar ou Reativar e Excluir.',
          viewport: 'computador',
        },
      ],
      bullets: [
        'Abas: Expedição (fila e conferência de retorno), Cases (modelos de Case), Equipamentos (modelos de item) e Categorias.',
        'Modelos por unidade: as abas Cases e Equipamentos listam somente os modelos da unidade ativa; os contadores de cada aba também consideram apenas essa unidade.',
        'Filtros das abas de catálogo: busca por nome, marca, código ou categoria, filtro de categoria, caixa de seleção de arquivados e botões “Cartões” e “Tabela”.',
        'Alternância de visualização: os botões “Cartões” e “Tabela” ficam na barra de filtros das abas Cases e Equipamentos. A escolha fica salva no aparelho e é mantida ao abrir um modelo, voltar, trocar de unidade ou reabrir a página; a busca, o filtro de categoria e a seleção em lote continuam iguais ao alternar.',
        'Tabela de Equipamentos: seleção em lote na primeira coluna com caixa de seleção no cabeçalho para selecionar ou desmarcar todos os visíveis, foto, nome, marca e código comercial, selo Arquivado, categoria, controle por código individual ou por quantidade com código único e botão QR Code, saldo disponível para reserva, total de unidades, unidades em Cases, manutenção e ações Gerenciar, Editar, Arquivar ou Reativar e Excluir.',
        'Tabela de Cases: foto, nome e selo Arquivado, categoria, disponibilidade com total de Cases físicos, disponíveis, em campo e em manutenção, completos e incompletos, quantidade máxima de novos Cases, itens da receita e ações Gerenciar cases, Editar, Arquivar ou Reativar e Excluir.',
        'Cartões de Case: categoria, etiquetas de arquivado e disponibilidade (disponíveis em relação ao total), dimensões, Receita do Case com itens, quantidade máxima de novos Cases, quantidade de completos e incompletos e o botão Gerenciar cases.',
        'Cartões de Equipamento: categoria, tipo (Código individual ou Quantidade · Cód. 00412), saldo no formato “4 disp. p/ reserva”, selo discreto “2 em Cases” quando houver unidades ou quantidades em Cases, total “6 un.”, marca, código comercial, dimensões e o botão Gerenciar equipamentos. Nos modelos por quantidade, o cartão também mostra o código único do estoque e um QR Code reduzido.',
        'Seleção em lote: caixa de seleção em cada cartão de Equipamento e em cada linha da tabela de Equipamentos, contador de selecionados, “Selecionar todos visíveis” / “Desmarcar visíveis”, “Limpar seleção” e “Editar em lote (X)”. A seleção permanece ao alternar entre Cartões e Tabela.',
        'Editar modelos em lote: cada campo tem a chave “Alterar” desmarcada por padrão; só os campos marcados são gravados nos modelos selecionados. Categoria, marca, código comercial, descrição, peso, potência, dimensões e controle do equipamento podem ser alterados juntos.',
        'Estoque na edição em lote: “Manter a quantidade atual de equipamentos ativos de cada modelo” (recomendado) ou “Definir quantidade fixa em estoque para todos”.',
        'Confirmação da edição em lote: lista os modelos que serão convertidos com a quantidade de individuais e o estoque sugerido, mostra os bloqueados com o motivo e permite “Excluir individuais e converter (X)”, “Ignorar bloqueados e aplicar nos X elegíveis” ou apenas “Fechar” quando todos estão bloqueados.',
        'Conversão em lote: cada modelo convertido recebe um único código e QR Code para todo o estoque, os equipamentos individuais são excluídos e o histórico de conferências e ordens de serviço concluídas é preservado.',
        'Ações nos cartões e na tabela: Gerenciar ou Gerenciar cases, Editar, Arquivar ou Reativar e Excluir. Editar e Arquivar ou Reativar aparecem para quem tem permissão de gerenciamento do Armazém; Excluir aparece somente para quem tem a permissão de exclusão permanente. A exclusão pede confirmação e fica registrada na Auditoria.',
        'Avisos de sucesso ao arquivar ou reativar: “Modelo de case arquivado ou reativado.”, “Modelo arquivado ou reativado.” e “Categoria arquivada ou reativada.”.',
      ],
      steps: [
        {
          title: 'Marque os modelos',
          description:
            'Na aba Equipamentos, marque a caixa de seleção dos modelos que deseja alterar. Use a busca e o filtro de categoria e depois clique em “Selecionar todos visíveis” para marcar todos os modelos que estão aparecendo. O contador mostra quantos estão selecionados.',
        },
        {
          title: 'Abra a edição em lote',
          description:
            'Clique em “Editar em lote (X)”. A janela Editar modelos em lote mostra a lista compacta dos modelos selecionados.',
        },
        {
          title: 'Marque somente o que deve mudar',
          description:
            'Ative a chave “Alterar” de cada campo que precisa mudar e preencha o novo valor. Os campos com a chave desmarcada continuam como estavam. Para limpar um texto, número ou dimensão, deixe o campo em branco.',
        },
        {
          title: 'Escolha como tratar o estoque',
          description:
            'Se marcar o controle “Por quantidade”, escolha “Manter a quantidade atual de equipamentos ativos de cada modelo” ou “Definir quantidade fixa em estoque para todos”.',
        },
        {
          title: 'Revise e confirme',
          description:
            'Clique em “Aplicar alterações (X)”. Se houver conversão ou impedimentos, a janela de confirmação lista os modelos que serão convertidos e os bloqueados com o motivo. Clique em “Excluir individuais e converter (X)”, em “Ignorar bloqueados e aplicar nos X elegíveis” ou em “Fechar” quando todos estiverem bloqueados.',
        },
        {
          title: 'Confira o resultado',
          description:
            'Depois de aplicar, a seleção é limpa, as listas e os cartões são atualizados e o aviso de conclusão resume quantos modelos foram atualizados, convertidos e quantos equipamentos individuais foram removidos.',
        },
      ],
      fields: [
        {
          name: 'Botões Cartões / Tabela',
          type: 'Botões de escolha de visualização',
          required: 'Não',
          rules:
            'Ficam na barra de filtros das abas Cases e Equipamentos. Cartões é a visualização inicial, com ficha e foto; Tabela organiza os modelos em linhas para consulta rápida e edição em lote. A escolha fica salva automaticamente no aparelho e é mantida ao abrir um modelo, voltar, trocar de unidade ou reabrir a página. Alternar entre Cartões e Tabela não apaga a busca, o filtro de categoria nem a seleção em lote.',
        },
        {
          name: 'Caixa de seleção do modelo de Equipamento (cartões e tabela)',
          type: 'Caixa de seleção',
          required: 'Não',
          rules:
            'Aparece somente para quem tem permissão de gerenciamento do Armazém. No cartão fica no canto e na tabela fica na primeira coluna. Ao marcar, o cartão ou a linha fica destacado e o modelo entra na edição em lote. A caixa de seleção do cabeçalho da tabela seleciona ou desmarca todos os modelos visíveis. A seleção é limpa ao trocar de unidade, ao sair da aba Equipamentos e depois de aplicar as alterações, mas permanece ao alternar entre Cartões e Tabela.',
        },
        {
          name: 'Selecionar todos visíveis / Desmarcar visíveis (X)',
          type: 'Botão na barra de edição em lote',
          required: 'Não',
          rules:
            'Marca ou desmarca somente os modelos que estão aparecendo na tela depois da busca e do filtro de categoria. O número entre parênteses é a quantidade de modelos visíveis.',
        },
        {
          name: 'Contador de seleção',
          type: 'Texto na barra de edição em lote',
          required: 'Sempre exibido',
          rules:
            'Mostra “X modelo(s) selecionado(s)”. Quando há modelos selecionados escondidos pela busca ou pelo filtro, mostra “X selecionado(s) · Y visíveis”.',
        },
        {
          name: 'Chave Alterar',
          type: 'Caixa de seleção em cada campo da janela Editar modelos em lote',
          required: 'Não',
          rules:
            'Começa desmarcada em todos os campos. Só os campos com a chave Alterar marcada são aplicados aos modelos selecionados; os demais continuam como estavam.',
        },
        {
          name: 'Categoria (em lote)',
          type: 'Campo de escolha',
          required: 'Sim quando a chave Alterar da categoria está marcada',
          rules:
            'Lista as categorias ativas. Se a chave Alterar estiver marcada e nenhuma categoria for escolhida, o sistema pede para selecionar uma categoria.',
        },
        {
          name: 'Marca, código comercial e descrição (em lote)',
          type: 'Campos de texto',
          required: 'Não',
          rules:
            'Marca e código comercial aceitam até 120 caracteres; descrição aceita até 3000 caracteres. Deixar em branco limpa o campo nos modelos selecionados. O aviso do código comercial lembra que o campo vazio limpa o código.',
        },
        {
          name: 'Peso, potência e dimensões (em lote)',
          type: 'Campos numéricos e decimais',
          required: 'Não',
          rules:
            'Peso em kg maior ou igual a zero e até 999999; potência em watts como número inteiro maior ou igual a zero e até 10000000; altura, comprimento e largura positivos em centímetros até 999999,99, aceitando vírgula. Deixar em branco limpa o campo.',
        },
        {
          name: 'Controle do equipamento (em lote)',
          type: 'Dois cartões de escolha (Código individual ou Por quantidade)',
          required: 'Não',
          rules:
            'Código individual gera código e QR Code por unidade; Por quantidade usa um único código e QR Code para todo o estoque. Só é aplicado quando a chave Alterar do controle está marcada.',
        },
        {
          name: 'Manter a quantidade atual de equipamentos ativos de cada modelo',
          type: 'Opção de estoque na edição em lote',
          required: 'Recomendada',
          rules:
            'Cada modelo convertido usa a própria quantidade de equipamentos ativos como estoque. Modelos que já são por quantidade mantêm o saldo atual.',
        },
        {
          name: 'Definir quantidade fixa em estoque para todos',
          type: 'Opção de estoque com campo numérico',
          required: 'Sim quando escolhida',
          rules:
            'Informe um número inteiro maior ou igual a zero e até 1000000. Todos os modelos selecionados que ficarem por quantidade recebem esse mesmo saldo em estoque.',
        },
      ],
      actions: [
        {
          label: 'Cartões / Tabela',
          location: 'Barra de filtros das abas Cases e Equipamentos',
          behavior:
            'Alterna entre a lista de cartões com foto e resumo e a tabela em linhas. Na aba Equipamentos, a tabela mostra a seleção em lote, a foto, o nome, a categoria, o controle e código com o botão QR Code dos modelos por quantidade, o estoque e as ações. Na aba Cases, a tabela mostra a foto, o nome, a categoria, a composição, a disponibilidade e as ações. A busca, o filtro de categoria, a seleção em lote e todas as ações continuam iguais nas duas formas, e a preferência fica salva no aparelho.',
          conditions: 'Disponível para qualquer usuário com acesso ao Armazém.',
        },
        {
          label: 'Selecionar todos visíveis (X) / Desmarcar visíveis (X)',
          location: 'Barra acima dos cartões ou da tabela da aba Equipamentos',
          behavior:
            'Marca ou desmarca somente os modelos que estão aparecendo depois da busca e dos filtros. Se todos os visíveis já estiverem marcados, o botão vira Desmarcar visíveis (X).',
          conditions:
            'Exige permissão de gerenciamento do Armazém e modelos visíveis na tela.',
        },
        {
          label: 'Limpar seleção',
          location: 'Barra acima dos cartões ou da tabela da aba Equipamentos',
          behavior:
            'Desmarca todos os modelos selecionados, inclusive os que estão escondidos pela busca ou pelo filtro.',
          conditions:
            'Exige permissão de gerenciamento do Armazém e ao menos um modelo selecionado.',
        },
        {
          label: 'Editar em lote (X)',
          location: 'Barra acima dos cartões ou da tabela da aba Equipamentos',
          behavior:
            'Abre a janela Editar modelos em lote com a lista compacta dos modelos selecionados. O número entre parênteses é a quantidade de modelos selecionados.',
          conditions:
            'Exige permissão de gerenciamento do Armazém e ao menos um modelo selecionado.',
        },
        {
          label: 'Aplicar alterações (X)',
          location: 'Rodapé da janela Editar modelos em lote',
          behavior:
            'Envia somente os campos com a chave Alterar marcada. Quando há conversão de modelos com equipamentos individuais ou algum modelo bloqueado, abre a janela de confirmação antes de alterar qualquer coisa. O botão fica desativado enquanto nenhum campo estiver marcado.',
          conditions:
            'Exige permissão de gerenciamento do Armazém, ao menos um campo marcado e os valores preenchidos corretamente.',
        },
        {
          label: 'Excluir individuais e converter (X)',
          location:
            'Janela de confirmação da edição em lote, quando não há modelos bloqueados',
          behavior:
            'Exclui os equipamentos individuais dos modelos listados, converte cada um para controle por quantidade, mantém unidades em Cases automaticamente nos mesmos Cases como quantidade, gera um único código e QR Code para todo o estoque e preserva o histórico de conferências e ordens de serviço concluídas. O número entre parênteses é a quantidade de modelos que serão convertidos.',
          conditions:
            'Aparece quando há modelos para converter com equipamentos individuais e nenhum bloqueio.',
        },
        {
          label: 'Ignorar bloqueados e aplicar nos X elegíveis',
          location:
            'Janela de confirmação da edição em lote, quando há modelos bloqueados e outros sem impedimento',
          behavior:
            'Aplica as alterações somente nos modelos sem impedimento e deixa os bloqueados exatamente como estavam. O número entre parênteses é a quantidade de modelos que serão atualizados.',
          conditions:
            'Aparece quando há pelo menos um modelo bloqueado e pelo menos um modelo sem impedimento.',
        },
        {
          label: 'Fechar',
          location:
            'Janela de confirmação da edição em lote, quando todos os modelos estão bloqueados',
          behavior: 'Fecha o aviso sem alterar nenhum modelo.',
          conditions:
            'Aparece somente quando todos os modelos selecionados têm impedimento.',
        },
        {
          label: 'Cancelar',
          location:
            'Rodapé da janela Editar modelos em lote e da janela de confirmação',
          behavior:
            'Na janela Editar modelos em lote, fecha a janela sem salvar. Na janela de confirmação, fecha somente a confirmação sem alterar nada e mantém a janela de edição aberta para ajuste.',
          conditions: 'Disponível enquanto nenhuma operação está sendo enviada.',
        },
      ],
      statuses: [
        {
          label: 'Ativo / Arquivado',
          kind: 'Status do modelo ou categoria',
          meaning:
            'Modelos e categorias arquivados não entram em novos cadastros ou reservas, mas permanecem no histórico e podem ser reativados.',
          tone: 'zinc',
        },
        {
          label: 'Código individual',
          kind: 'Forma de controle do equipamento',
          meaning:
            'Cada unidade física tem código único e QR Code. Pode ser reservada avulsa ou vinculada a um Case físico; quando está em um Case, sai da disponibilidade avulsa.',
          tone: 'sky',
        },
        {
          label: 'Quantidade · Cód. 00412',
          kind: 'Forma de controle do equipamento',
          meaning:
            'O estoque é controlado por Nome × Quantidade e usa um único código e QR Code. Quantidades vinculadas a Cases físicos saem da disponibilidade avulsa; a conferência é feita em lote por quantidade na separação e no retorno.',
          tone: 'zinc',
        },
      ],
      tips: [
        {
          title: 'Categoria como filtro visual',
          body:
            'Escolha uma cor e um prefixo curtos (por exemplo, LED, AUD, ESTR). A cor ajuda a localizar itens rapidamente nas telas de expedição, separação e conferência.',
        },
        {
          title: 'Use a busca antes de Selecionar todos visíveis',
          body:
            'A busca e o filtro de categoria definem quais modelos estão visíveis. Por isso, “Selecionar todos visíveis” marca apenas o resultado atual da tela; se mudar a busca depois, os modelos já marcados continuam selecionados e o contador mostra quantos estão escondidos.',
        },
        {
          title: 'Nada muda antes da confirmação',
          body:
            'Ao clicar em Aplicar alterações, o sistema primeiro mostra o que será convertido e quais modelos têm impedimento. Só depois de confirmar os equipamentos individuais são excluídos e os modelos são alterados.',
        },
      ],
      commonErrors: [
        {
          question: '“Marque ao menos um campo para alterar.” / botão Aplicar alterações desativado',
          answer:
            'Ative a chave Alterar de pelo menos um campo. Sem nenhum campo marcado, o botão Aplicar alterações fica desativado para evitar alterações sem querer.',
        },
        {
          question: '“Selecione a categoria que será aplicada aos modelos selecionados.”',
          answer:
            'A chave Alterar da categoria está marcada, mas nenhuma categoria foi escolhida. Escolha uma categoria na lista ou desmarque a chave Alterar da categoria.',
        },
        {
          question: '“Informe a quantidade fixa em estoque como número inteiro maior ou igual a zero.”',
          answer:
            'Ao escolher Definir quantidade fixa em estoque para todos, informe um número inteiro maior ou igual a zero. Se preferir manter a quantidade de ativos de cada modelo, escolha Manter a quantidade atual de equipamentos ativos de cada modelo.',
        },
        {
          question: '“Nenhum modelo selecionado pode ser alterado nesta operação porque todos possuem impedimentos.”',
          answer:
            'Todos os modelos marcados têm algum impedimento, como Case, evento ou manutenção em aberto, ou saída/manutenção por quantidade. Clique em Fechar, ajuste a seleção ou resolva os impedimentos antes de tentar novamente.',
        },
        {
          question: '“Um ou mais modelos de equipamento não existem ou não pertencem à unidade ativa do Armazém.”',
          answer:
            'A seleção contém um modelo que foi excluído ou é de outra unidade. Clique em Limpar seleção, confira o selo Unidade ativa no alto da tela e marque novamente os modelos.',
        },
        {
          question: '“Use de 2 a 8 caracteres alfanuméricos no prefixo (A-Z e 0-9).”',
          answer: 'O prefixo da categoria aceita apenas letras maiúsculas e números, sem espaços.',
        },
        {
          question: '“Informe uma cor hexadecimal válida (#RRGGBB).”',
          answer: 'Use o seletor de cor ou digite uma cor no formato #RRGGBB.',
        },
        {
          question: '“Não é possível criar um modelo de equipamento em outra unidade.” / “Não é possível mover um modelo de equipamento para outra unidade.”',
          answer:
            'Modelos pertencem à unidade ativa. Confira o selo “Unidade ativa” no alto da tela e troque de unidade antes de cadastrar ou editar o modelo.',
        },
        {
          question: '“A composição do modelo de case contém equipamentos de outra unidade. Selecione apenas modelos da unidade ativa.”',
          answer:
            'Na receita do modelo de Case, escolha somente modelos de Equipamento que aparecem na lista da unidade ativa. Modelos de outra unidade não podem ser combinados.',
        },
      ],
    },
    {
      id: 'modelos-detalhe',
      title: 'Detalhe do modelo: Cases e Equipamentos físicos',
      lead:
        'Cada modelo tem uma página de detalhe com indicadores, composição ou receita, filtros de unidades físicas e ações para adicionar lotes, gerenciar cada unidade, gerar QR Code e excluir com a permissão de exclusão permanente. A página e os cadastros respeitam sempre a unidade ativa do Armazém.',
      paragraphs: [
        'No modelo de Case, a seção Composição do modelo de case exibe a receita de equipamentos controlados por código individual e por quantidade e a capacidade “Máx. novos cases agora”. Cada Case físico pode ser criado em lote (até 50 por operação) e recebe automaticamente as unidades individuais e as quantidades da receita que estiverem livres na mesma unidade ativa. O sistema nunca cria unidades extras além do estoque real.',
        'No modelo de Equipamento, os indicadores mostram Total no modelo, Disponíveis para reserva, Vinculados a Cases e, quando houver, Em manutenção e Alocados fora de Cases. Para modelos controlados por código individual, a seção Gerenciar equipamentos permite criar lotes de até 200 unidades, buscar, filtrar e gerenciar cada unidade, alternar entre as abas Todos (4), Disponíveis / Avulsos (2) e Vinculados a Cases (2), clicar no selo do Case vinculado para abri-lo e consultar o bloco Cases com este equipamento. Para modelos controlados por quantidade, a página mostra o saldo em estoque, o código único do estoque, o QR Code para baixar em PNG ou imprimir etiqueta, o botão Ajustar quantidade / modelo e a seção Vinculados a Cases (2 un.) com Código, Nome, Quantidade, Status e o botão Abrir Case.',
        'É possível converter um modelo de código individual para controle por quantidade pela janela Editar modelo. Ao desmarcar a opção de controle por código individual, o campo Quantidade total em estoque aparece com a sugestão da quantidade atual de equipamentos cadastrados, que pode ser alterada pelo usuário. Ao clicar em Salvar modelo, o sistema abre a janela de confirmação “Converter para controle por quantidade?” com a quantidade de equipamentos individuais que será excluída, junto com seus códigos e QR Codes, o resumo das unidades que estão em Cases e o campo Quantidade total em estoque após a conversão já preenchido para ajuste antes de confirmar.',
        'Ao clicar em Excluir individuais e converter, os equipamentos individuais daquele modelo são excluídos, o modelo passa a ser controlado por quantidade única em estoque (Nome × Quantidade), recebe um único código e QR Code para todo o estoque e o saldo informado passa a valer imediatamente na Logística, nos Kits de equipamentos e nas telas abertas. As unidades que estavam em Cases físicos são convertidas automaticamente para quantidade e continuam nos mesmos Cases, mantendo a receita e a integridade. O aviso de confirmação mostra o código único gerado. O histórico de conferências e ordens de serviço já concluídas é preservado.',
        'A conversão de código individual para quantidade não é permitida quando há impedimento em andamento. O sistema mostra um aviso claro quando alguma unidade está alocada, em campo ou em separação em andamento em um evento; e quando alguma unidade ou Case vinculado possui uma ordem de serviço de manutenção em aberto, informando o código da ordem. Nesses casos, finalize a devolução ou a separação, ou conclua a manutenção antes de tentar novamente. O estoque de um modelo por quantidade também não pode ser reduzido abaixo da soma das unidades vinculadas a Cases, em manutenção e em campo; o sistema explica essa soma na mensagem de bloqueio.',
        'No detalhe do Case físico, o bloco de equipamentos controlados por quantidade permite adicionar quantidade de um modelo por quantidade, ajustar a quantidade de um vínculo existente e remover o vínculo; o saldo avulso disponível é limitado ao estoque fora de Cases, manutenção e saídas. O bloco de equipamentos com código individual permite vincular qualquer unidade individual livre da mesma unidade ativa e desvincular unidades. As alterações refletem imediatamente nas outras telas abertas, sem recarregar a página.',
        'As janelas de detalhe de Equipamento e de Case mostram a Unidade ativa em um quadro somente para consulta; o registro permanece na unidade ativa e não há escolha de outro armazém. As janelas de cadastro de Equipamento e de Case também exibem a Unidade ativa e só aceitam modelos da mesma unidade.',
      ],
      bullets: [
        'Indicadores de Case: Total de Cases, Disponíveis, Alocados ou Em campo, Incompletos ou Avariados e Em manutenção, além de avisos de modelo arquivado.',
        'Indicadores de Equipamento: Total no modelo, Disponíveis para reserva, Vinculados a Cases e, quando houver, Em manutenção e Alocados fora de Cases.',
        'Contadores por unidade: os indicadores do modelo e as listas de Cases e Equipamentos consideram somente os registros da unidade ativa.',
        'Filtros de Cases físicos: busca por código (1 ou 00001), apelido ou localização; status (Todos, Disponível, Manutenção, Avariado e Baixados); integridade (Todos, Completo, Incompleto e Avariado).',
        'Filtros de Equipamentos (código individual): abas Todos (4), Disponíveis / Avulsos (2) e Vinculados a Cases (2), busca por código, série, localização ou Case e filtros de status (Todos, Disponível, Alocado, Em campo, Manutenção, Avariado e Baixados). Cada unidade em Case mostra um selo de Case clicável.',
        'Ações do cabeçalho: Atualizar, Editar modelo, Arquivar ou Reativar, Excluir modelo (para quem tem permissão de exclusão permanente) e Adicionar Case / Lote ou Adicionar Equipamento / Lote.',
        'Conversão para controle por quantidade: na janela Editar modelo de um equipamento controlado por código individual com unidades cadastradas, desmarque a opção de controle por código individual e clique em Salvar modelo. A janela de confirmação mostra quantos equipamentos individuais serão excluídos, informa quantas unidades em Cases serão convertidas automaticamente para quantidade nos mesmos Cases, explica que o modelo receberá um único código e QR Code para todo o estoque e permite ajustar o estoque final antes de clicar em Excluir individuais e converter. Depois de convertido, o código único aparece no aviso de confirmação, nos cartões e no detalhe do modelo, junto com o QR Code para baixar ou imprimir.',
        'A edição em lote da aba Equipamentos usa as mesmas regras de conversão e de bloqueio descritas aqui para cada modelo selecionado, inclusive o código da ordem de serviço em aberto.',
        'Separação e retorno em lote: com o código único ou o QR Code do modelo por quantidade, a equipe do Armazém informa de 1 até a quantidade restante na separação e de 1 até a quantidade pendente na conferência de retorno. Na manutenção, a ordem de serviço mostra a quantidade enviada, por exemplo 3 un.',
        'Ações por unidade: Gerenciar (abre a janela de detalhe), QR Code (gera, baixa ou imprime) e Excluir Case ou Equipamento (para quem tem permissão de exclusão permanente).',
        'Alertas de integridade do Case: “Falta 2x Cabo de força (atual/esperado)”, itens acima da receita ou itens fora da receita.',
      ],
      fields: [
        {
          name: 'Unidade ativa',
          type: 'Quadro somente para consulta',
          required: 'Sempre exibido',
          rules:
            'Mostra a unidade ativa do Armazém nas janelas de cadastro e edição de modelo de Equipamento, modelo de Case, Equipamento e Case. O registro é gravado nessa unidade; não há seletor para escolher outra unidade.',
        },
        {
          name: 'Nome do modelo de Case *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Mínimo de 2 e máximo de 160 caracteres.',
        },
        {
          name: 'Nome do modelo *',
          type: 'Texto (modelo de item)',
          required: 'Sim',
          rules:
            'Mínimo de 2 e máximo de 160 caracteres. O texto de exemplo é “Ex.: Painel LED P2.6 Indoor / Moving Beam 380W”.',
        },
        {
          name: 'Controle por código individual',
          type: 'Caixa de seleção',
          required: 'Não',
          rules:
            'Marcada: cada unidade recebe código único e QR Code e pode ser vinculada a Cases físicos. Desmarcada: o modelo é controlado pela quantidade total em estoque (Nome × Quantidade) e o campo Quantidade total em estoque fica disponível. Ao desmarcar em um modelo com equipamentos cadastrados, o campo sugere a quantidade atual de equipamentos ativos e pode ser editado antes de salvar; unidades em Cases são convertidas automaticamente para quantidade nos mesmos Cases.',
        },
        {
          name: 'Categoria *',
          type: 'Campo de escolha com busca',
          required: 'Sim',
          rules: 'Somente categorias ativas, ou a categoria atual. Erro “Selecione a categoria do modelo.”.',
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
          rules: 'Maior ou igual a 0. Para Cases, é o peso de tara.',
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
          rules: 'Número inteiro maior ou igual a 0, em watts.',
        },
        {
          name: 'Quantidade total em estoque *',
          type: 'Campo numérico (Individual por quantidade)',
          required: 'Sim quando não é controlado por código',
          rules:
            'Número inteiro maior ou igual a 0. Define o saldo em estoque do item controlado por nome e quantidade. O estoque inteiro usa um único código e QR Code, gerados ao criar o modelo e preservados nas edições. Ao converter um modelo com equipamentos cadastrados, o campo aparece com a sugestão da quantidade atual de equipamentos ativos e pode ser ajustado antes de salvar.',
        },
        {
          name: 'Código único do estoque',
          type: 'Texto e QR Code no cartão e no detalhe do modelo',
          required: 'Gerado automaticamente',
          rules:
            'Código numérico único do Armazém, no mesmo formato dos demais códigos (por exemplo 00412). Representa todo o estoque do equipamento controlado por quantidade. Pode ser lido como número seco (por exemplo 412) ou pelo QR Code na separação em lote, na conferência de retorno e na abertura de manutenção.',
        },
        {
          name: 'Quantidade total em estoque após a conversão *',
          type: 'Campo numérico na janela de confirmação',
          required: 'Sim na conversão para controle por quantidade',
          rules:
            'Abre na janela “Converter para controle por quantidade?” já preenchido com a quantidade escolhida pelo usuário ou com a quantidade sugerida de equipamentos ativos. Aceita número inteiro maior ou igual a zero e pode ser ajustado antes de clicar em Excluir individuais e converter.',
        },
        {
          name: 'Descrição',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 3000 caracteres.',
        },
        {
          name: 'Foto do modelo / Foto do modelo de Case',
          type: 'Campo de arquivo de imagem',
          required: 'Não',
          rules:
            'Aceita PNG, JPG ou WebP até 5 MB, convertida automaticamente para WebP com miniatura. Tem o botão Remover foto. Quando vazio, mostra “Sem foto cadastrada”.',
        },
        {
          name: 'Receita esperada do Case',
          type: 'Linhas de item com escolha de modelo e quantidade',
          required: 'Sim para o Case nascer completo',
          rules:
            'Aceita qualquer modelo de equipamento ativo da mesma unidade ativa do Armazém, controlado por código individual ou por quantidade. Exige ao menos um item com quantidade inteira maior que zero e sem repetição. Alterar a receita avisa quantos Cases físicos ficaram com pendência.',
        },
        {
          name: 'Quantidade / Apelido operacional / Localização interna / Observações',
          type: 'Campos do lote físico',
          required: 'Quantidade obrigatória',
          rules:
            'Case: quantidade de 1 a 50; Equipamento: quantidade de 1 a 200. Apelido até 160; localização até 200; observações até 3000. Código manual opcional só quando a quantidade é 1 (somente números; em branco gera automático). O lote é gravado na unidade ativa exibida no quadro “Unidade ativa”.',
        },
      ],
      actions: [
        {
          label: 'Novo Case / Novo Equipamento / Nova Categoria',
          location: 'Cabeçalho da aba correspondente',
          behavior: 'Abre a janela de cadastro do catálogo.',
          conditions: 'Exige permissão de gerenciamento do Armazém.',
        },
        {
          label: 'Adicionar Case / Lote',
          location: 'Página do modelo de Case (ativo)',
          behavior:
            'Abre a janela Novo Case físico / lote com a receita do modelo e a capacidade máxima de criação.',
          conditions: 'Exige permissão de gerenciamento do Armazém e modelo ativo.',
        },
        {
          label: 'Adicionar Equipamento / Lote',
          location: 'Página do modelo de Equipamento controlado por unidade',
          behavior: 'Abre a janela Novo Equipamento / lote com numeração automática 00001 em diante.',
          conditions:
            'Exige permissão de gerenciamento do Armazém e modelo controlado por código individual ativo.',
        },
        {
          label: 'Gerenciar',
          location: 'Linha ou cartão da unidade física',
          behavior:
            'Abre a janela de detalhe com QR Code, dados cadastrais, alteração de status operacional (Disponível, Manutenção, Avariado e Baixado), histórico imutável e exclusão para quem tem permissão de exclusão permanente.',
        },
        {
          label: 'QR Code',
          location: 'Linha ou cartão da unidade física',
          behavior: 'Abre a janela QR Code com Baixar QR (PNG) e Imprimir etiqueta.',
        },
        {
          label: 'Vincular / Desvincular equipamento',
          location: 'Detalhe do Case físico',
          behavior:
            'Vincula uma unidade individual livre da mesma unidade ativa ou adiciona e ajusta a quantidade de um modelo controlado por quantidade; também permite remover vínculos de quantidade e desvincular unidades individuais. O Case exibe pendências de integridade quando a receita não confere e o saldo avulso é limitado ao estoque fora de Cases, manutenção e saídas.',
        },
        {
          label: 'Aplicar status',
          location: 'Alterar status operacional (Equipamento ou Case)',
          behavior:
            'Muda o status físico para Disponível, Manutenção, Avariado ou Baixado. Para Manutenção, Avariado e Baixado, exige Motivo *. Baixado é definitivo e mantém o histórico imutável.',
        },
        {
          label: 'Baixar QR (PNG) / Imprimir etiqueta',
          location: 'Janela QR Code',
          behavior:
            'Baixa o PNG do QR Code ou abre a janela de impressão com a etiqueta (QR Code, código e nome do modelo).',
        },
        {
          label: 'Excluir individuais e converter',
          location: 'Janela Converter para controle por quantidade?',
          behavior:
            'Confirma a conversão do modelo de código individual para controle por quantidade: exclui os equipamentos individuais cadastrados, mantém o histórico de conferências e ordens de serviço concluídas, converte automaticamente unidades em Cases para quantidade nos mesmos Cases, gera um único código e QR Code para todo o estoque e grava o saldo informado no campo Quantidade total em estoque após a conversão. O aviso de conclusão mostra o código único gerado. O botão Cancelar fecha a confirmação sem excluir nem salvar.',
          conditions:
            'Aparece ao salvar um modelo controlado por código individual com unidades cadastradas e sem impedimento por evento, alocação, separação ou manutenção em aberto. Exige permissão de gerenciamento do Armazém.',
        },
      ],
      statuses: [
        {
          label: 'Disponível / Manutenção / Avariado / Baixado',
          kind: 'Status físico da unidade',
          meaning:
            'Disponível é livre para reserva; Manutenção está em revisão técnica e indisponível; Avariado tem dano registrado; Baixado foi retirado definitivamente do estoque, com histórico preservado.',
          tone: 'sky',
        },
        {
          label: 'Completo / Incompleto / Avariado',
          kind: 'Integridade do Case',
          meaning:
            'Completo quando o conteúdo atual confere com a receita do modelo; Incompleto quando faltam itens ou há excesso ou itens fora da receita; Avariado quando o Case está marcado como avariado.',
          tone: 'amber',
        },
        {
          label: 'Alocado / Em campo / Avariado / Cancelado',
          kind: 'Status operacional',
          meaning:
            'Reflete a alocação do item em evento: Alocado está separado e aguardando saída; Em campo está depois da saída; Cancelado quando desalocado. Na página do modelo e no detalhe aparece junto ao status físico.',
          tone: 'violet',
        },
      ],
      commonErrors: [
        {
          question: '“Capacidade insuficiente para criar Case(s)”',
          answer:
            'Não há unidades individuais livres ou saldo avulso suficiente para a receita do modelo. Cadastre mais unidades, ajuste o estoque ou desaloque itens em eventos.',
        },
        {
          question: '“Nenhum equipamento livre compatível disponível.”',
          answer:
            'Todos os equipamentos compatíveis com a receita do Case estão alocados, em manutenção, avariados ou já vinculados a outro Case.',
        },
        {
          question: 'Não consigo criar novos Cases ou unidades no modelo arquivado',
          answer:
            'Reative o modelo no botão Reativar antes de criar novas unidades físicas ou usá-lo em novas reservas.',
        },
        {
          question: '“O modelo de equipamento selecionado pertence a outra unidade de armazém.” / “O modelo de case selecionado pertence a outra unidade de armazém.”',
          answer:
            'O modelo escolhido foi cadastrado em outra unidade. Troque para a unidade correta no alto da tela ou selecione um modelo que apareça na unidade ativa.',
        },
        {
          question: '“O equipamento 00001 pertence a outra unidade de armazém e não pode entrar neste case.”',
          answer:
            'Cases e Equipamentos só podem ser vinculados quando pertencem à mesma unidade ativa. Confira o número do equipamento ou troque de unidade.',
        },
        {
          question: '“Este modelo possui 3 equipamento(s) individual(is) cadastrado(s). Sendo 1 equipamento(s) vinculado(s) a 1 Case(s) físico(s), os vínculos desses Cases serão convertidos automaticamente para controle por quantidade...”',
          answer:
            'É o aviso da janela de confirmação da conversão para controle por quantidade. Confira o saldo final sugerido e o resumo das unidades em Cases, ajuste se precisar e clique em Excluir individuais e converter. Depois da conversão, o modelo recebe um único código e QR Code para todo o estoque e as unidades em Cases continuam nos mesmos Cases como quantidade. Se não quiser converter, clique em Cancelar.',
        },
        {
          question: '“Este modelo não pode ser convertido para controle por quantidade porque possui ordem(ns) de serviço em aberto: OS00001...”',
          answer:
            'Existe uma ordem de serviço de manutenção em aberto para uma unidade ou Case deste modelo. Finalize ou cancele a manutenção antes de converter o modelo para controle por quantidade.',
        },
        {
          question: '“Este modelo não pode ser convertido para controle por quantidade porque possui unidade(s) alocada(s) ou em campo em evento ainda não devolvida(s)...”',
          answer:
            'Alguma unidade deste modelo está separada, alocada ou em campo em um evento. Finalize a devolução ou a separação em andamento antes de converter o modelo.',
        },
        {
          question: '“Não é possível reduzir o estoque para 4 un.: 5 unidade(s) estão vinculadas a Cases, 0 em manutenção e 0 em campo.”',
          answer:
            'O estoque do modelo por quantidade precisa ser no mínimo a soma das unidades vinculadas a Cases, em manutenção e em campo. Remova quantidades de Cases, conclua a manutenção ou aguarde o retorno antes de reduzir o estoque.',
        },
        {
          question: '“Não é possível converter modelos para código individual porque há quantidade vinculada a Cases.”',
          answer:
            'Modelos controlados por quantidade só voltam a ser controlados por código individual quando não há quantidade vinculada a Cases, saída ou manutenção por quantidade em andamento. Remova as quantidades dos Cases e conclua as saídas ou manutenções antes de converter.',
        },
      ],
    },
  ],
};
