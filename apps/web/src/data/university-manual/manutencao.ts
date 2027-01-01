import type { ManualModule } from './types';

export const moduleManutencao: ManualModule = {
  slug: 'manutencao',
  order: 9,
  group: 'Operação',
  title: 'Manutenção',
  shortTitle: 'Manutenção',
  description:
    'Ordens de serviço de manutenção abertas pela Conferência de retorno do Armazém ou manualmente, com manutenção interna ou assistência externa, controle de custos por central de custos, histórico, quantidade para equipamentos controlados por quantidade e encerramento com conclusão ou baixa.',
  icon: 'wrench',
  accent: 'amber',
  estimatedMinutes: 17,
  lastUpdated: '2027-01-01',
  whereToFind: [
    'Menu lateral → Operação → Manutenção',
    'Armazém → Expedição → Conferência de retorno (origem automática das ordens)',
    'Configurações → Unidades, Matriz e Filiais (cadastro das Centrais de Custos)',
    'Pessoas (cadastro das assistências externas e prestadores PF ou PJ)',
  ],
  whoCanAccess: [
    'Equipe do Armazém, Manutenção, Logística e gestores com acesso ao módulo Manutenção',
    'Consultar a lista, o detalhe, os custos e o histórico exige acesso de leitura ao módulo Manutenção',
    'Abrir ordem manual, alterar atendimento, lançar ou remover custos, concluir e baixar exigem permissão de gerenciamento do módulo Manutenção',
  ],
  audiences: ['Equipe do Armazém', 'Manutenção', 'Logística', 'Gestores'],
  overviewKeywords: [
    'manutenção',
    'manutencao',
    'ordem de serviço',
    'os',
    'assistência externa',
    'assistencia externa',
    'manutenção interna',
    'custos',
    'central de custos',
    'baixa',
    'descartar',
    'concluir manutenção',
    'peça',
    'mão de obra',
    'frete',
    'diagnóstico',
    'qr code',
    'por quantidade',
    'quantidade',
    'código único',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral da Manutenção',
      lead:
        'A tela Manutenção mostra todas as ordens de serviço de manutenção em um só lugar. Cada ordem tem um código no formato OS00001 e pode ter sido aberta automaticamente pela Conferência de retorno do Armazém ou manualmente nesta tela.',
      paragraphs: [
        'No topo ficam quatro indicadores: Aguardando avaliação, Em manutenção, Em assistência externa (com aviso quando há previsão de retorno vencida) e Custo total das O.S., que mostra o custo das ordens abertas e o total dos últimos 30 dias.',
        'A lista tem busca por código da O.S. (o número 1 encontra a OS00001), código do equipamento, case ou modelo por quantidade (o número 1 encontra o 00001), nome, assistência externa ou evento de origem. Também tem filtros por situação (Todas, Aguardando avaliação, Em manutenção, Concluídas e Baixadas), tipo de atendimento (Todos os tipos, Manutenção interna e Assistência externa), origem, unidade e central de custos.',
        'No computador a lista é uma tabela com as colunas O.S., Equipamento, Origem, Atendimento, Custos, Situação e Ação. No celular cada ordem vira um cartão. A origem aparece como “Retorno · E00001” quando veio da Conferência de retorno ou “Manual” quando foi aberta na tela de Manutenção. Nas ordens de equipamentos controlados por quantidade, a quantidade aparece ao lado do item, por exemplo 3 un., tanto na lista quanto no detalhe.',
        'As ordens abertas e em andamento aparecem primeiro, seguidas das mais recentes. As telas se atualizam sozinhas quando uma ordem é aberta, alterada, recebe custo ou é encerrada, sem precisar recarregar a página.',
      ],
      images: [
        {
          id: 'manutencao',
          file: 'manutencao.png',
          alt: 'Tela Manutenção com indicadores de custos, filtros e tabela de ordens de serviço internas e de assistência externa.',
          caption:
            'Manutenção: indicadores Aguardando avaliação, Em manutenção, Em assistência externa e Custo total das O.S., busca por O.S. ou item, filtros de situação, tipo e unidade, e lista com origem, atendimento, custos e situação.',
          viewport: 'computador',
        },
        {
          id: 'manutencao-celular',
          file: 'manutencao-mobile.png',
          alt: 'Tela Manutenção no celular com indicadores e ordens de serviço em cartões.',
          caption:
            'Manutenção no celular: os indicadores ficam empilhados e cada ordem de serviço vira um cartão com código, item, origem, atendimento, custo total e botão Abrir O.S.',
          viewport: 'celular',
        },
      ],
      callout: {
        title: 'De onde vêm as ordens de serviço',
        body:
          'Quando a Conferência de retorno do Armazém registra um item com problema, o sistema muda o item para Manutenção e abre sozinho uma ordem de serviço com origem Conferência de retorno. A abertura manual serve para itens que já estão no Armazém e precisam de reparo.',
        tone: 'amber',
      },
    },
    {
      id: 'abrir-manual',
      title: 'Abrir uma O.S. manual',
      lead:
        'Use o botão “Nova O.S. manual” para abrir uma ordem de serviço para um Equipamento, Case ou Equipamento por quantidade que está no Armazém. O item precisa estar disponível, sem outra ordem em aberto e sem estar em campo em um evento.',
      steps: [
        {
          title: '1. Localize o item',
          description:
            'Digite o código seco (o número 1 vira 00001) ou leia o QR Code pelo botão “QR Code”. Também é possível pesquisar pelo nome ou código do equipamento, case ou equipamento por quantidade e clicar no item desejado. Nos equipamentos controlados por quantidade, vale o código único e o QR Code de todo o estoque.',
        },
        {
          title: '2. Informe a quantidade dos equipamentos por quantidade',
          description:
            'Ao escolher um equipamento controlado por quantidade, o campo Quantidade para manutenção aparece com o máximo permitido igual ao saldo disponível. Informe um número inteiro de 1 até esse saldo, por exemplo 3.',
        },
        {
          title: '3. Escolha o tipo de atendimento',
          description:
            'Selecione “Manutenção interna” para reparos feitos pela nossa equipe ou “Assistência externa” para enviar o item a uma pessoa PF ou PJ cadastrada em Pessoas.',
        },
        {
          title: '4. Preencha os dados da assistência externa',
          description:
            'Na assistência externa, escolha a pessoa PF ou PJ na busca (nome, CPF ou CNPJ), informe a Data de envio e a Previsão de retorno. Se a assistência ainda não existir, use a opção “Cadastrar em Pessoas”. Na manutenção interna, informe o Responsável técnico se quiser.',
        },
        {
          title: '5. Defina a Central de Custos e a observação',
          description:
            'Escolha opcionalmente uma Central de Custos das unidades marcadas como Central de Custos em Configurações → Unidades, Matriz e Filiais e descreva o defeito ou a observação da abertura.',
        },
        {
          title: '6. Abra a O.S.',
          description:
            'Clique em “Abrir O.S.”. O sistema gera o próximo código OS0000x, muda o item para Manutenção, bloqueia o item na Logística e na separação do Armazém, desconta a quantidade informada da disponibilidade do modelo por quantidade e registra a abertura no histórico.',
        },
      ],
      paragraphs: [
        'Se o item já tiver uma ordem em aberto, a tela avisa com o código da ordem existente. Se o item estiver em campo em um evento, a abertura é bloqueada e a orientação é usar a Conferência de retorno no Armazém. Itens já baixados ou descartados não aceitam nova ordem.',
        'Ao escolher Assistência externa sem selecionar a pessoa PF ou PJ, o sistema impede a gravação e pede a assistência responsável.',
        'Nos equipamentos controlados por quantidade, a quantidade informada precisa caber no saldo disponível do momento, que já desconta as unidades em campo e em manutenção. A ordem mostra a quantidade, por exemplo 3 un., na lista e no detalhe.',
      ],
      fields: [
        {
          name: 'Código seco ou QR Code',
          type: 'Campo de texto e leitura de câmera',
          required: 'Sim para localizar por código',
          rules:
            'Aceita o número seco (1 vira 00001) ou o código completo (00001) e a leitura do QR Code do item, incluindo o código único dos equipamentos controlados por quantidade. Também aceita o nome do equipamento por quantidade.',
        },
        {
          name: 'Tipo de item',
          type: 'Lista de escolha',
          required: 'Não',
          rules:
            'Opções Equipamentos e Cases, Somente equipamentos, Somente cases e Equipamentos por quantidade. Ajuda a filtrar a pesquisa de itens disponíveis.',
        },
        {
          name: 'Pesquisar por nome ou código',
          type: 'Campo de busca',
          required: 'Alternativa ao código',
          rules:
            'Mostra itens disponíveis para abertura manual com foto, código, nome, tipo, unidade e situação. Nos equipamentos por quantidade, mostra o saldo disponível em unidades.',
        },
        {
          name: 'Quantidade para manutenção *',
          type: 'Campo numérico na janela Nova O.S. manual',
          required: 'Sim para equipamento controlado por quantidade',
          rules:
            'Aceita número inteiro de 1 até o saldo disponível, por exemplo 3. O campo mostra o máximo permitido. Se a quantidade ultrapassar o saldo disponível, o sistema avisa e não grava a ordem.',
        },
        {
          name: 'Tipo de atendimento',
          type: 'Lista de escolha',
          required: 'Sim',
          rules:
            'Manutenção interna ou Assistência externa. A assistência externa exige uma pessoa PF ou PJ cadastrada em Pessoas.',
        },
        {
          name: 'Assistência externa (Pessoa PF ou PJ) *',
          type: 'Busca de pessoas',
          required: 'Sim na assistência externa',
          rules:
            'Busca por nome, CPF, CNPJ ou e-mail. Mostra a etiqueta PF ou PJ. A pessoa precisa estar ativa em Pessoas.',
        },
        {
          name: 'Data de envio',
          type: 'Seletor de data',
          required: 'Não',
          rules: 'Data em que o item foi enviado para a assistência externa.',
        },
        {
          name: 'Previsão de retorno',
          type: 'Seletor de data',
          required: 'Não',
          rules:
            'Data prevista para o item voltar. Quando vencida em uma ordem ainda aberta, a lista e os indicadores mostram alerta de atraso.',
        },
        {
          name: 'Responsável técnico',
          type: 'Campo de texto',
          required: 'Não',
          rules: 'Nome do técnico responsável na manutenção interna.',
        },
        {
          name: 'Central de Custos',
          type: 'Lista de escolha',
          required: 'Não',
          rules:
            'Mostra apenas unidades ativas marcadas como Central de Custos em Configurações → Unidades, Matriz e Filiais.',
        },
        {
          name: 'Descrição do defeito / observação',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 2.000 caracteres. Ajuda a equipe a entender o problema relatado.',
        },
      ],
      actions: [
        {
          label: 'Nova O.S. manual',
          location: 'Cabeçalho da tela Manutenção',
          behavior: 'Abre a janela Nova O.S. manual.',
          conditions: 'Exige permissão de gerenciamento do módulo Manutenção.',
        },
        {
          label: 'Buscar / QR Code',
          location: 'Janela Nova O.S. manual',
          behavior:
            'Busca o item pelo código digitado, nome ou abre a leitura de QR Code pela câmera do aparelho, incluindo o código único dos equipamentos controlados por quantidade.',
        },
        {
          label: 'Abrir O.S.',
          location: 'Rodapé da janela Nova O.S. manual',
          behavior:
            'Cria a ordem de serviço, muda o item para Manutenção e bloqueia o item na Logística e na separação do Armazém. Nos equipamentos controlados por quantidade, grava a quantidade informada na ordem, por exemplo 3 un., e reserva essas unidades fora do saldo disponível.',
          conditions: 'Exige um item selecionado e permissão de gerenciamento.',
        },
      ],
      commonErrors: [
        {
          question: '“Este item já possui a ordem de serviço OS00001 em aberto.”',
          answer:
            'Abra a ordem existente pela lista de Manutenção para continuar o atendimento. Não é possível abrir outra ordem para o mesmo item enquanto a primeira estiver aberta ou em andamento.',
        },
        {
          question: '“Este item está alocado ou em campo no evento E00001.”',
          answer:
            'O item está reservado ou saiu para um evento. Use a Conferência de retorno no Armazém para registrar o retorno com problema e abrir a ordem automaticamente.',
        },
        {
          question: '“Este item já foi baixado/descartado e não pode receber nova ordem de serviço.”',
          answer:
            'Itens baixados saem de circulação definitivamente e não recebem novas ordens nem voltam a ficar disponíveis na Logística.',
        },
        {
          question: '“A quantidade informada (5) excede o saldo disponível (3).”',
          answer:
            'O saldo disponível do equipamento por quantidade já desconta as unidades em campo e em manutenção. Informe uma quantidade igual ou menor que o saldo mostrado no campo, ou aguarde o retorno das unidades.',
        },
        {
          question: '“Informe a quantidade inteira entre 1 e 3 unidade(s) disponível(is).”',
          answer:
            'No equipamento controlado por quantidade, o campo Quantidade para manutenção aceita apenas números inteiros de 1 até o saldo disponível apresentado no momento da abertura.',
        },
        {
          question: '“Selecione a pessoa PF ou PJ responsável pela assistência externa.”',
          answer:
            'Escolha uma pessoa cadastrada em Pessoas ou cadastre a assistência pela opção “Cadastrar em Pessoas” antes de salvar.',
        },
      ],
      tips: [
        {
          title: 'Leitura por QR Code',
          body:
            'O botão “QR Code” usa a câmera do aparelho. Se a câmera não estiver liberada, digite o código seco (por exemplo, 1) ou pesquise pelo nome.',
        },
      ],
    },
    {
      id: 'detalhe-atendimento',
      title: 'Detalhe da O.S. e dados do atendimento',
      lead:
        'A tela de detalhe da O.S. mostra o código, a situação, a foto e o nome do equipamento, case ou equipamento por quantidade, a quantidade quando aplicável, a unidade de origem e o evento quando a ordem veio da Conferência de retorno.',
      paragraphs: [
        'No bloco Dados do atendimento é possível alternar entre Manutenção interna e Assistência externa, trocar ou escolher a pessoa PF ou PJ, definir a Central de custos, preencher Data de envio, Previsão de retorno, Data de retorno e o Diagnóstico / Serviço executado. Clique em “Salvar atendimento” para gravar as mudanças.',
        'Nos equipamentos controlados por quantidade, o cabeçalho mostra a quantidade da ordem, por exemplo 3 un., ao lado do código e do nome. Essa quantidade é a mesma exibida na lista de Manutenção e no histórico de abertura.',
        'Quando a ordem está Aguardando avaliação, o botão “Iniciar manutenção” muda a situação para Em manutenção. Todas as alterações ficam registradas no histórico com o nome de quem alterou e a data/hora.',
        'Ordens concluídas ou baixadas ficam somente para consulta: os campos não podem mais ser editados e os botões de custo e encerramento somem.',
      ],
      images: [
        {
          id: 'manutencao-detalhe',
          file: 'manutencao-detalhe.png',
          alt: 'Detalhe da ordem de serviço com assistência externa PF ou PJ, dados de envio, previsão de retorno, custo total e tabela de custos.',
          caption:
            'Detalhe da O.S.: cabeçalho com código e situação, bloco Dados do atendimento com assistência externa PF ou PJ e datas, bloco Controle de custos da O.S. com total e lançamentos, e Histórico da O.S.',
          viewport: 'computador',
        },
        {
          id: 'manutencao-detalhe-celular',
          file: 'manutencao-detalhe-mobile.png',
          alt: 'Detalhe da ordem de serviço no celular com dados do atendimento, custo total e histórico.',
          caption:
            'Detalhe da O.S. no celular: os blocos de atendimento, custos e histórico ficam empilhados em cartões com os mesmos botões de ação.',
          viewport: 'celular',
        },
      ],
      fields: [
        {
          name: 'Tipo de atendimento',
          type: 'Lista de escolha',
          required: 'Sim',
          rules:
            'Alterna entre Manutenção interna e Assistência externa. Ao escolher Assistência externa, a pessoa PF ou PJ passa a ser obrigatória.',
        },
        {
          name: 'Assistência externa (Pessoa PF ou PJ) *',
          type: 'Busca de pessoas',
          required: 'Sim na assistência externa',
          rules:
            'Mostra nome, etiqueta PF ou PJ, CPF ou CNPJ, e-mail e telefone quando cadastrados em Pessoas.',
        },
        {
          name: 'Data de envio / Previsão de retorno / Data de retorno',
          type: 'Seletores de data',
          required: 'Não',
          rules:
            'Controlam o envio e o retorno da assistência externa. Ao concluir uma ordem externa sem data de retorno, o sistema preenche a data e hora da conclusão.',
        },
        {
          name: 'Central de custos',
          type: 'Lista de escolha',
          required: 'Não',
          rules:
            'Lista as unidades ativas marcadas como Central de Custos. Serve de padrão para os novos lançamentos de custo.',
        },
        {
          name: 'Diagnóstico / Serviço executado',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Até 4.000 caracteres. Registra o diagnóstico técnico e o serviço realizado.',
        },
      ],
      actions: [
        {
          label: 'Iniciar manutenção',
          location: 'Cabeçalho do detalhe da O.S.',
          behavior: 'Muda a ordem de Aguardando avaliação para Em manutenção.',
          conditions: 'Aparece quando a ordem está Aguardando avaliação e exige permissão de gerenciamento.',
        },
        {
          label: 'Salvar atendimento',
          location: 'Bloco Dados do atendimento',
          behavior:
            'Grava o tipo de atendimento, a assistência externa, as datas, a central de custos e o diagnóstico, registrando no histórico.',
          conditions: 'Disponível para ordens abertas ou em andamento e exige permissão de gerenciamento.',
        },
      ],
    },
    {
      id: 'custos',
      title: 'Controle de custos da O.S.',
      lead:
        'O bloco Controle de custos da O.S. destaca o Custo total da O.S. e permite adicionar, editar e excluir lançamentos de custo enquanto a ordem estiver aberta ou em andamento.',
      paragraphs: [
        'Use o botão “Adicionar custo” para lançar Peça, Mão de obra, Frete, Diagnóstico ou Outro, com descrição, valor em reais, data, fornecedor/prestador PF ou PJ (opcional), Central de custos (opcional) e número de nota ou recibo.',
        'Ao adicionar ou editar um custo em uma ordem de Assistência externa, o formulário já sugere a pessoa da assistência e a Central de custos padrão da O.S. para agilizar o lançamento.',
        'Cada lançamento mostra se o fornecedor é PF ou PJ e a central de custos usada. Ao salvar, editar ou excluir um custo, o Custo total da O.S. e o histórico são atualizados na hora.',
        'Ordens concluídas ou baixadas não aceitam novos lançamentos, edições nem exclusões de custo.',
      ],
      fields: [
        {
          name: 'Categoria',
          type: 'Lista de escolha',
          required: 'Sim',
          rules: 'Peça, Mão de obra, Frete, Diagnóstico ou Outro. O padrão é Peça.',
        },
        {
          name: 'Data do custo',
          type: 'Seletor de data',
          required: 'Sim',
          rules: 'Data em que o gasto aconteceu.',
        },
        {
          name: 'Descrição *',
          type: 'Campo de texto',
          required: 'Sim',
          rules: 'Mínimo de 2 e máximo de quinhentos caracteres. Exemplo: “Troca de fonte de alimentação”.',
        },
        {
          name: 'Valor (R$) *',
          type: 'Campo de valor em reais',
          required: 'Sim',
          rules: 'Precisa ser maior que zero. O valor é somado ao Custo total da O.S.',
        },
        {
          name: 'Número da nota / recibo',
          type: 'Campo de texto',
          required: 'Não',
          rules: 'Até 120 caracteres. Exemplo: “NF 12345”.',
        },
        {
          name: 'Fornecedor / prestador (opcional)',
          type: 'Busca de pessoas PF ou PJ',
          required: 'Não',
          rules: 'Pessoa cadastrada em Pessoas, com etiqueta PF ou PJ e CPF ou CNPJ.',
        },
        {
          name: 'Central de custos (opcional)',
          type: 'Lista de escolha',
          required: 'Não',
          rules: 'Unidade ativa marcada como Central de Custos em Configurações → Unidades, Matriz e Filiais.',
        },
      ],
      actions: [
        {
          label: 'Adicionar custo',
          location: 'Bloco Controle de custos da O.S.',
          behavior: 'Abre a janela para incluir um novo lançamento de custo na ordem.',
          conditions: 'Exige permissão de gerenciamento e ordem aberta ou em andamento.',
        },
        {
          label: 'Editar',
          location: 'Linha ou cartão do custo',
          behavior: 'Abre o lançamento para alteração e recalcula o total da O.S. ao salvar.',
        },
        {
          label: 'Excluir',
          location: 'Linha ou cartão do custo',
          behavior:
            'Abre uma janela de confirmação antes de remover o lançamento e recalcular o total da O.S.',
        },
        {
          label: 'Salvar custo / Adicionar custo',
          location: 'Rodapé da janela de custo',
          behavior: 'Valida os campos e grava o lançamento com atualização imediata do total e do histórico.',
        },
      ],
      commonErrors: [
        {
          question: 'O botão Adicionar custo não aparece',
          answer:
            'A ordem pode estar concluída ou baixada, ou o seu perfil pode não ter permissão de gerenciamento do módulo Manutenção. Ordens encerradas não aceitam custos.',
        },
        {
          question: '“Informe um valor maior que zero.”',
          answer: 'Digite um valor em reais maior que zero, usando vírgula para os centavos se preferir.',
        },
      ],
      tips: [
        {
          title: 'Total sempre atualizado',
          body:
            'O total da O.S. é recalculado a cada inclusão, alteração ou exclusão de custo. O indicador Custo total das O.S. na tela principal também é atualizado sem recarregar a página.',
        },
      ],
    },
    {
      id: 'encerramento',
      title: 'Concluir manutenção ou Baixar / Descartar',
      lead:
        'O encerramento da O.S. tem duas opções no cabeçalho do detalhe: “Concluir manutenção” devolve o item para uso e “Baixar / Descartar” tira o item de circulação definitivamente.',
      paragraphs: [
        'Ao clicar em “Concluir manutenção”, abre uma janela de confirmação com observação final opcional. Ao confirmar, a ordem fica Concluída, o item volta imediatamente para Disponível na Logística e no Armazém, e as telas abertas são atualizadas sozinhas. Nos equipamentos controlados por quantidade, a quantidade da ordem, por exemplo 3 un., volta imediatamente para o saldo disponível.',
        'Ao clicar em “Baixar / Descartar”, abre uma janela de confirmação que exige o motivo da baixa. Ao confirmar, a ordem fica Baixada, o item é marcado como Baixado e não volta a aparecer como disponível na Logística nem na separação do Armazém. Nos equipamentos controlados por quantidade, o saldo em estoque é reduzido na mesma quantidade da ordem, sem ficar negativo.',
        'As duas ações gravam o responsável, a data/hora, a observação final e uma linha no histórico da O.S. e na Auditoria. Depois de encerrada, a ordem não pode mais ser editada, nem receber custos.',
      ],
      actions: [
        {
          label: 'Concluir manutenção',
          location: 'Cabeçalho do detalhe da O.S.',
          behavior:
            'Abre uma janela de confirmação com observação final opcional. Ao confirmar, marca a ordem como Concluída e devolve o item para Disponível. Nos equipamentos controlados por quantidade, a quantidade da ordem volta a ficar disponível na Logística e no Armazém.',
          conditions: 'Exige permissão de gerenciamento e ordem aberta ou em andamento.',
        },
        {
          label: 'Baixar / Descartar',
          location: 'Cabeçalho do detalhe da O.S.',
          behavior:
            'Abre uma janela de confirmação que exige o motivo da baixa. Ao confirmar, marca a ordem como Baixada e baixa o item definitivamente. Nos equipamentos controlados por quantidade, o saldo em estoque é reduzido na quantidade da ordem.',
          conditions: 'Exige permissão de gerenciamento e ordem aberta ou em andamento.',
        },
        {
          label: 'Confirmar conclusão / Confirmar baixa',
          location: 'Janela de encerramento',
          behavior:
            'Grava o encerramento, atualiza o histórico e avisa as telas abertas da Logística e do Armazém sem recarregar a página.',
        },
      ],
      statuses: [
        {
          label: 'Aguardando avaliação',
          kind: 'Situação da O.S.',
          meaning:
            'Ordem recém-aberta. O item está em Manutenção e indisponível na Logística e na separação do Armazém. Nos equipamentos controlados por quantidade, a quantidade informada fica reservada na ordem e fora do saldo disponível.',
          tone: 'amber',
        },
        {
          label: 'Em manutenção',
          kind: 'Situação da O.S.',
          meaning:
            'Atendimento iniciado pelo botão Iniciar manutenção. Ainda permite editar dados e lançar custos.',
          tone: 'sky',
        },
        {
          label: 'Concluída',
          kind: 'Situação da O.S.',
          meaning:
            'Manutenção concluída. O item voltou imediatamente para Disponível na Logística e no Armazém e a ordem não pode mais ser editada. Nos equipamentos controlados por quantidade, a quantidade da ordem foi liberada para uso.',
          tone: 'emerald',
        },
        {
          label: 'Baixada',
          kind: 'Situação da O.S.',
          meaning:
            'Item descartado definitivamente. Não volta a ficar disponível na Logística nem na separação do Armazém. Nos equipamentos controlados por quantidade, o saldo em estoque foi reduzido na quantidade da ordem.',
          tone: 'rose',
        },
      ],
      commonErrors: [
        {
          question: '“Esta ordem de serviço já foi encerrada e não pode ser editada.”',
          answer:
            'Ordens concluídas ou baixadas ficam somente para consulta. Abra uma nova O.S. apenas se o item ainda puder receber manutenção.',
        },
        {
          question: '“Informe o motivo da baixa.”',
          answer:
            'Na janela de Baixar / Descartar, escreva o motivo antes de clicar em Confirmar baixa.',
        },
      ],
    },
    {
      id: 'integracao-retorno',
      title: 'Integração com a Conferência de retorno do Armazém',
      lead:
        'Quando a Conferência de retorno registra um item com desfecho Manutenção, o sistema abre automaticamente uma ordem de serviço com origem Conferência de retorno e código OS0000x.',
      paragraphs: [
        'Na Conferência de retorno do Armazém, escolha o desfecho Manutenção, informe a observação para a manutenção e confirme. O item passa para Manutenção, fica bloqueado na Logística e a nova O.S. aparece na tela Manutenção com o código do evento de origem (por exemplo, Retorno · E00001).',
        'Nos equipamentos controlados por quantidade, a Conferência de retorno informa a quantidade devolvida e a O.S. é aberta com essa mesma quantidade, por exemplo 10 un. Essas unidades continuam fora da disponibilidade até a conclusão da manutenção ou a baixa.',
        'A partir daí o atendimento segue no módulo Manutenção: a equipe pode iniciar a manutenção, trocar para Assistência externa, lançar custos e concluir ou baixar o item. Ao concluir, o item volta a ficar disponível na Logística e no Armazém sem recarregar a página; nos equipamentos por quantidade, a quantidade da ordem é liberada.',
      ],
      commonErrors: [
        {
          question: 'Abri a Conferência de retorno com desfecho Manutenção, mas não vejo a O.S.',
          answer:
            'Confirme se o seu perfil tem acesso ao módulo Manutenção e se a unidade ativa do Armazém é a mesma unidade do item. A ordem aparece na lista assim que a conferência é confirmada.',
        },
      ],
    },
  ],
};
