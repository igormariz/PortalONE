import type { ManualModule } from './types';

export const moduleAdmFinanceiro: ManualModule = {
  slug: 'adm-financeiro',
  order: 12,
  group: 'Gestão e Administração',
  title: 'Adm/Financeiro: Contratos, Modelos e NF-es',
  shortTitle: 'Adm/Financeiro',
  description:
    'Gestão de contratos e do financeiro: contratos com versões por lead e editor em folha A4, fotos e ficha técnica, biblioteca de modelos de contrato públicos e privados e conferência, aprovação ou recusa das NF-es enviadas pelos colaboradores.',
  icon: 'landmark',
  accent: 'violet',
  estimatedMinutes: 18,
  lastUpdated: '2026-12-29',
  whereToFind: [
    'Menu lateral → Adm/Financeiro',
    'Menu lateral → Adm/Financeiro → aba Contratos',
    'Menu lateral → Adm/Financeiro → aba Modelos de contrato',
    'Menu lateral → Adm/Financeiro → aba NF-es de Colaboradores',
    'No CRM / Pipeline, botão Ver em Adm/Financeiro no lead ganho',
  ],
  whoCanAccess: [
    'Equipe do Adm/Financeiro, Comercial, produção e gestores com acesso aos contratos, aos modelos ou às NF-es',
    'Cada aba aparece conforme a permissão: Contratos, Modelos de contrato e NF-es de Colaboradores',
    'Aprovar ou recusar NF-es e alterar contratos exige a permissão de gerenciamento da área correspondente',
    'A exclusão permanente de contratos ou modelos só aparece para quem recebeu essa permissão do administrador',
  ],
  audiences: ['Adm/Financeiro', 'Comercial', 'Produção', 'Gestores'],
  overviewKeywords: [
    'adm/financeiro',
    'contratos',
    'modelos de contrato',
    'nf-es',
    'nota fiscal',
    'conferência de nf-e',
    'aprovar nf-e',
    'recusar nf-e',
    'finalizar versão',
    'contrato atual',
    'editor de contrato',
    'fotos do projeto',
    'ficha técnica',
    'pdf assinado',
    'aprovar contrato',
    'cancelar contrato',
    'variáveis',
  ],
  sections: [
    {
      id: 'visao-geral',
      title: 'Visão geral do Adm/Financeiro',
      lead:
        'A tela Adm/Financeiro tem o aviso de topo GESTÃO CONTRATUAL & FINANCEIRA, o título “Adm/Financeiro” e a descrição “Contratos, modelos e NF-es enviadas pelos colaboradores para conferência e aprovação financeira.”.',
      paragraphs: [
        'As abas aparecem conforme a permissão do usuário: Contratos, Modelos de contrato e NF-es de Colaboradores. A aba inicial é Contratos. Ao trocar de aba, o endereço da página guarda a aba escolhida e o sistema confere se o seu perfil pode abrir aquela aba.',
        'O botão Eventos do CRM e o detalhe do lead levam para a aba Contratos ou para a aba Modelos de contrato quando a pessoa não tem acesso ao CRM. As telas recebem as mudanças sozinhas quando contratos, NF-es ou os dados de Meus Eventos são alterados.',
      ],
      bullets: [
        'Aba Contratos: fila de leads ganhos aguardando contrato, busca e filtros, lista de contratos com status do ciclo de vida, versões, valor, produtor e ações.',
        'Aba Modelos de contrato: biblioteca de modelos públicos e privados, classificação por tipo de parte (pessoa física ou pessoa jurídica), linha do evento e tipo de evento, com editor em folha A4 e teste de PDF.',
        'Aba NF-es de Colaboradores: lista de NF-es enviadas pelos colaboradores com conferência automática, filtros por busca, status, mês e ano, aprovação e recusa com motivo.',
      ],
      callout: {
        title: 'Acesso a modelos privados',
        body:
          'Modelos privados de outras pessoas ficam invisíveis para quem não tem permissão de gerenciar as configurações do sistema; ao tentar abrir diretamente, a tela informa que o modelo não foi encontrado, sem revelar que ele existe. Ao duplicar um modelo de outra pessoa, a cópia é criada como privada.',
        tone: 'violet',
      },
    },
    {
      id: 'contratos-lista',
      title: 'Aba Contratos: fila e lista de contratos',
      lead:
        'A aba Contratos reúne a fila de leads ganhos aguardando contrato e a lista de contratos com versões por lead. Cada lead possui no máximo um contrato não cancelado.',
      paragraphs: [
        'No topo da página aparece a fila comercial “Leads ganhos aguardando contrato”, com os leads marcados como Ganho que ainda não têm contrato. O botão Criar contrato abre a escolha de modelo (janela “Escolher modelo de contrato”) e cria o contrato já com a primeira versão em rascunho a partir do modelo escolhido.',
        'A lista de contratos tem filtros de busca, status, tipo de cliente, produtor e paginação. O cartão ou linha mostra o número do contrato (por exemplo, ONE-2026-0001), o evento e o cliente, a etiqueta do ciclo de vida do contrato, as versões, o valor, o produtor e as ações Abrir, Baixar PDF e Excluir (somente para quem tem permissão de exclusão permanente).',
      ],
      images: [
        {
          id: 'adm-financeiro-contratos',
          file: 'adm-financeiro.png',
          alt: 'Aba Contratos do Adm/Financeiro com filtros, lista de contratos e fila de leads aguardando contrato.',
          caption:
            'Adm/Financeiro (aba Contratos): filtros de busca, status, tipo de cliente e produtor, fila de leads ganhos aguardando contrato e tabela com Contrato, Evento / Cliente, Status, Versões, Valor, Produtor e Ações.',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Buscar por código (ex.: L00001 ou 1), número, evento ou cliente...',
          type: 'Campo de texto',
          required: 'Não',
          rules: 'Busca pelo código completo ou apenas pelo número do lead, pelo número do contrato, pelo nome do evento ou pelo cliente.',
        },
        {
          name: 'Status',
          type: 'Campo de escolha',
          required: 'Não',
          rules:
            'Filtra pelo ciclo de vida: Rascunho, Aguardando aprovação para assinatura, Aprovado, aguardando assinatura, Assinado — a ser executado, Concluído — evento realizado, Cancelado e Todos os status.',
        },
        {
          name: 'Tipo de cliente',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções Todos, Pessoa física (PF) e Pessoa jurídica (PJ).',
        },
        {
          name: 'Produtor',
          type: 'Campo de escolha com busca',
          required: 'Não',
          rules: 'O texto de exemplo é “Todos os produtores” e a busca mostra “Buscar produtor...”.',
        },
      ],
      actions: [
        {
          label: 'Criar contrato',
          location: 'Fila Leads ganhos aguardando contrato',
          behavior:
            'Abre a janela Escolher modelo de contrato, com busca e filtros por visibilidade, linha e tipo de evento, e cria o contrato em rascunho a partir do modelo.',
          conditions:
            'Exige permissão de gerenciamento dos contratos e um produtor responsável definido no lead. Sem produtor, o botão fica desabilitado com a orientação “Atribua um produtor no CRM para liberar a criação do contrato.”.',
        },
        {
          label: 'Abrir contrato / Abrir',
          location: 'Lista de contratos',
          behavior: 'Abre o detalhe do contrato.',
        },
        {
          label: 'Baixar PDF',
          location: 'Lista de contratos',
          behavior: 'Baixa o PDF da versão atual ou da versão selecionada do contrato.',
        },
        {
          label: 'Excluir contrato',
          location: 'Lista de contratos (ícone de lixeira)',
          behavior:
            'Exclui o contrato permanentemente depois da confirmação e guarda uma cópia do registro excluído na Auditoria. Aparece apenas para quem tem permissão de exclusão permanente.',
        },
      ],
      statuses: [
        {
          label: 'Rascunho',
          kind: 'Ciclo de vida do contrato',
          meaning: 'Contrato em elaboração no Adm/Financeiro. A versão atual ainda é um rascunho editável.',
          tone: 'amber',
        },
        {
          label: 'Aguardando aprovação para assinatura',
          kind: 'Ciclo de vida do contrato',
          meaning: 'O contrato foi enviado para aprovação e aguarda a liberação para assinatura.',
          tone: 'sky',
        },
        {
          label: 'Aprovado, aguardando assinatura',
          kind: 'Ciclo de vida do contrato',
          meaning: 'Aprovado para assinatura. Aguarda o envio do PDF assinado para virar Assinado.',
          tone: 'violet',
        },
        {
          label: 'Assinado — a ser executado',
          kind: 'Ciclo de vida do contrato',
          meaning: 'Assinatura registrada com o PDF real. O evento ainda não foi marcado como realizado.',
          tone: 'emerald',
        },
        {
          label: 'Concluído — evento realizado',
          kind: 'Ciclo de vida do contrato',
          meaning: 'Contrato assinado e evento realizado ou concluído.',
          tone: 'emerald',
        },
        {
          label: 'Cancelado',
          kind: 'Ciclo de vida do contrato',
          meaning: 'Contrato cancelado. O histórico de versões permanece preservado para consulta.',
          tone: 'rose',
        },
      ],
    },
    {
      id: 'contrato-detalhe',
      title: 'Detalhe do contrato',
      lead:
        'O detalhe do contrato tem o aviso de topo CONTRATO VERSIONADO e o número do contrato como título. Ele mostra o ciclo de vida, a versão selecionada, as versões existentes e as abas Texto e Layout, Fotos e Ficha Técnica e Histórico de Versões.',
      paragraphs: [
        'O contrato tem versões: existe no máximo um contrato não cancelado por lead e cada versão fica como Rascunho até ser finalizada. O botão Salvar alterações salva apenas o rascunho e nunca altera o Contrato Atual. Somente Finalizar versão confere as fotos e a ficha técnica, trava a versão e a torna o Contrato Atual.',
        'Depois de finalizada, a versão mostra “Versão finalizada e travada para edição. Para alterar o contrato, crie uma nova versão.”. Alterações posteriores exigem Criar nova versão, que pode copiar o conteúdo da versão atual ou começar em branco.',
        'O número do contrato (por exemplo, ONE-2026-0001) é gerado automaticamente pelo sistema, sem risco de números repetidos. O PDF é montado em folha A4 com o texto protegido contra conteúdo inseguro, com substituição das variáveis e inclusão de imagens locais. Nenhuma conexão externa é feita durante a montagem do PDF.',
      ],
      images: [
        {
          id: 'adm-financeiro-contrato',
          file: 'adm-financeiro-contrato.png',
          alt: 'Detalhe do contrato com ciclo de vida, ações, versões e editor de texto em folha A4.',
          caption:
            'Detalhe do Contrato: cabeçalho CONTRATO VERSIONADO, etiqueta do ciclo de vida, ações (Visualizar PDF, Baixar PDF, Salvar alterações, Finalizar versão, Enviar para aprovação etc.), faixa de versões e abas Texto e Layout, Fotos e Ficha Técnica e Histórico de Versões.',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Notas desta versão',
          type: 'Área de texto',
          required: 'Não',
          rules: 'O texto de exemplo é “Resumo opcional do que mudou nesta versão.”. Aparece no histórico de versões.',
        },
        {
          name: 'Fotos do Projeto',
          type: 'Envio de imagens JPEG ou PNG',
          required: 'Ao menos 1 foto para finalizar a versão',
          rules:
            'As fotos são reduzidas no navegador antes do envio. Cada foto aceita uma Legenda e pode ser reordenada ou excluída. É preciso ter pelo menos 1 foto para finalizar.',
        },
        {
          name: 'Ficha Técnica',
          type: 'Editor de texto com formatação',
          required: 'Sim para finalizar a versão',
          rules:
            'Também pode ser usada no texto do contrato como variável e aparece abaixo das fotos no Anexo Técnico do PDF.',
        },
        {
          name: 'Anexar automaticamente Fotos do Projeto + Ficha Técnica ao final do PDF',
          type: 'Botão de ligar/desligar',
          required: 'Não',
          rules:
            'Vem ligado por padrão. Desligue quando todo o conteúdo já tiver sido inserido manualmente no corpo do contrato.',
        },
        {
          name: 'Página / Editor A4',
          type: 'Editor de texto com barra de ferramentas',
          required: 'Corpo obrigatório',
          rules:
            'Aceita títulos de nível 1 a 3, fontes (Arial, Times, Georgia, Courier, Inter), tamanho, negrito, itálico, sublinhado, tachado, cor, alinhamento, listas, endereços, imagens, QR Code e variáveis. O corpo do contrato é obrigatório.',
        },
        {
          name: 'Cabeçalho / Rodapé',
          type: 'Editores próprios com variáveis',
          required: 'Não',
          rules:
            'Aceitam texto, negrito, itálico, sublinhado, alinhamento, imagens, variáveis e QR Code. As margens da folha A4 são ajustáveis de 5 a 50 mm (Topo, Direita, Base e Esquerda).',
        },
        {
          name: 'Imagem de fundo / Ajuste / Opacidade',
          type: 'Envio de imagem e configurações de página',
          required: 'Não',
          rules:
            'A imagem de fundo aceita as opções Preencher página, Conter na página ou Esticar, além da opacidade e do botão para remover. Também define a fonte padrão, o tamanho e a numeração de páginas.',
        },
        {
          name: 'QR Code',
          type: 'Janela de inserção (Conteúdo *, Legenda, Tamanho em px e Alinhamento)',
          required: 'Conteúdo obrigatório',
          rules:
            'Aceita endereço, chave PIX, texto ou variável dinâmica. O conteúdo é tratado com segurança e não acessa a internet durante a geração do PDF.',
        },
      ],
      actions: [
        {
          label: 'Visualizar PDF',
          location: 'Barra de ações do contrato',
          behavior: 'Gera e abre o PDF da versão selecionada em uma nova aba para pré-visualização.',
        },
        {
          label: 'Baixar PDF',
          location: 'Barra de ações do contrato',
          behavior: 'Baixa o PDF da versão selecionada.',
        },
        {
          label: 'Salvar alterações',
          location: 'Barra de ações (versão em rascunho editável)',
          behavior:
            'Salva o rascunho da versão selecionada. Aviso: “Rascunho salvo. Esta versão continua como Rascunho e não substitui o Contrato Atual.”.',
          conditions: 'Disponível apenas para versões em rascunho de contrato não assinado nem cancelado.',
        },
        {
          label: 'Finalizar versão',
          location: 'Barra de ações (versão em rascunho)',
          behavior:
            'Confere as fotos e a ficha técnica e abre a janela Finalizar versão e definir como Contrato Atual. Ao confirmar, trava a versão, torna-a Contrato Atual e registra a definição.',
          conditions:
            'Exige ao menos 1 foto e a Ficha Técnica preenchida. As pendências são listadas no aviso “Pendências para finalizar a versão”.',
        },
        {
          label: 'Criar nova versão',
          location: 'Barra de ações',
          behavior:
            'Abre a janela Criar nova versão, permitindo copiar texto, aparência, fotos, ficha técnica e configurações da versão atual ou começar em branco. A nova versão nasce em rascunho sem alterar o Contrato Atual.',
          conditions: 'Disponível quando o contrato permite criar uma nova versão.',
        },
        {
          label: 'Enviar para aprovação',
          location: 'Barra de ações',
          behavior:
            'Envia o contrato finalizado para aprovação. Aviso: “Contrato enviado para aprovação. Aguardando aprovação para assinatura.”.',
        },
        {
          label: 'Aprovar contrato para assinatura',
          location: 'Barra de ações',
          behavior:
            'Aprova o contrato para assinatura. Aviso: “Contrato aprovado para assinatura. Aguardando o registro da assinatura com o PDF assinado.”.',
        },
        {
          label: 'Registrar assinatura',
          location: 'Cartão Registrar assinatura do contrato',
          behavior:
            'Abre a seleção do PDF assinado. O envio confere se o arquivo é um PDF, registra a assinatura, marca o contrato como Assinado e move o lead para Ganho. Mostra “Registrando...” durante o envio.',
          conditions: 'Disponível quando o contrato está aprovado para assinatura.',
        },
        {
          label: 'Baixar PDF Assinado',
          location: 'Barra de ações ou cartão Contrato assinado',
          behavior: 'Baixa o PDF assinado real, guardado em pasta privada.',
        },
        {
          label: 'Cancelar contrato',
          location: 'Barra de ações (canto direito)',
          behavior:
            'Abre a janela Cancelar contrato, exige o motivo e cancela o contrato preservando o histórico de versões.',
        },
        {
          label: 'Anexar fotos',
          location: 'Aba Fotos e Ficha Técnica',
          behavior: 'Envia as fotos selecionadas (JPEG ou PNG), já reduzidas no navegador.',
        },
        {
          label: 'Salvar fotos e ficha técnica',
          location: 'Aba Fotos e Ficha Técnica',
          behavior: 'Salva fotos, legendas, ordem, ficha técnica e a opção de anexo técnico.',
        },
        {
          label: 'Abrir versão',
          location: 'Aba Histórico de Versões',
          behavior:
            'Seleciona a versão no seletor de versões do contrato para visualizar ou editar, quando ainda é rascunho.',
        },
        {
          label: 'Baixar PDF da versão',
          location: 'Aba Histórico de Versões',
          behavior: 'Baixa o PDF de qualquer versão do histórico.',
        },
      ],
      statuses: [
        {
          label: 'Contrato Atual',
          kind: 'Status da versão',
          meaning: 'Versão finalizada marcada como a versão atual. É a versão oficial do contrato.',
          tone: 'emerald',
        },
        {
          label: 'Rascunho',
          kind: 'Status da versão',
          meaning: 'Versão em edição. Não substitui o Contrato Atual até ser finalizada.',
          tone: 'amber',
        },
        {
          label: 'Histórico / Substituída',
          kind: 'Status da versão',
          meaning:
            'Versão finalizada que foi substituída por uma versão mais nova. Permanece disponível para consulta e para baixar.',
          tone: 'zinc',
        },
        {
          label: 'Contrato assinado',
          kind: 'Aviso do contrato',
          meaning: 'Cartão verde informando a data, quem registrou a assinatura e o PDF recebido.',
          tone: 'emerald',
        },
        {
          label: 'Contrato cancelado — histórico preservado para consulta',
          kind: 'Aviso do contrato',
          meaning: 'O contrato foi cancelado e permanece somente para consulta e para baixar.',
          tone: 'rose',
        },
      ],
      commonErrors: [
        {
          question: '“Anexe pelo menos uma foto do projeto antes de finalizar.” / “Preencha a Ficha Técnica antes de finalizar.”',
          answer:
            'Finalizar uma versão exige fotos e ficha técnica. Anexe ao menos uma foto JPEG ou PNG e preencha a Ficha Técnica na aba Fotos e Ficha Técnica.',
        },
        {
          question: 'A versão está bloqueada para edição',
          answer:
            'Versões finalizadas não aceitam alterações. Use Criar nova versão para gerar um novo rascunho.',
        },
        {
          question: '“Selecione um arquivo PDF válido do contrato assinado.”',
          answer: 'O registro de assinatura aceita apenas PDF. Exporte o contrato assinado em PDF e envie novamente.',
        },
        {
          question: 'O contrato sumiu da fila de leads',
          answer:
            'A fila mostra apenas leads ganhos que ainda não têm contrato não cancelado. Se o contrato está como Rascunho, abra-o na lista de contratos.',
        },
      ],
    },
    {
      id: 'modelos-contrato',
      title: 'Aba Modelos de contrato e editor A4',
      lead:
        'A aba Modelos de contrato é a biblioteca de modelos públicos e privados. Cada modelo é classificado por visibilidade, tipo de parte (pessoa física ou pessoa jurídica), linhas do evento e tipos de evento.',
      paragraphs: [
        'A lista de modelos tem busca, filtros por visibilidade (Públicos ou Privados), tipo de parte, linha do evento, tipo de evento e status (Somente ativos ou Somente inativos), além das ações Editar, Duplicar, Testar PDF e Excluir. Modelos padrão exibem a etiqueta Padrão; modelos inativos exibem Inativo.',
        'Duplicar cria uma cópia privada do modelo e mostra “Modelo duplicado como privado. Ajuste e salve sua versão.”. Testar PDF gera um PDF de amostra em folha A4 sem precisar vincular o modelo a um contrato. Se houver erros de validação, o próprio editor avisa para salvar antes de testar.',
        'O editor de modelo usa o mesmo editor em folha A4 dos contratos: dados do modelo, visibilidade, descrição, modelo ativo, linhas e tipos de evento, cabeçalho, corpo, rodapé, variáveis, imagens, QR Code e configurações de página (fontes, margens de 5 a 50 mm e fundo). Todo o texto passa por proteção contra conteúdo inseguro, e trechos e marcações perigosas são descartados.',
        'Ao excluir um modelo usado por versões de contrato, o sistema impede a exclusão para preservar o histórico: a versão mantém o registro do conteúdo. Modelos públicos ficam visíveis para todos; modelos privados de outras pessoas só são visíveis para quem tem permissão de gerenciar as configurações do sistema.',
      ],
      images: [
        {
          id: 'modelos-contrato',
          file: 'modelos-contrato.png',
          alt: 'Aba Modelos de contrato com filtros e lista de modelos públicos e privados.',
          caption:
            'Modelos de Contrato: biblioteca com filtros de busca, visibilidade, tipo de parte, linha e tipo de evento e tabela com Modelo, Classificação, Visibilidade, Propriedade, Atualização e Ações (Editar, Duplicar, Testar PDF e Excluir).',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Nome do modelo *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Nome exibido na biblioteca e na escolha de modelos.',
        },
        {
          name: 'Visibilidade',
          type: 'Campo de escolha',
          required: 'Sim',
          rules:
            'Público (visível para todos os usuários) ou Privado (visível apenas para quem criou o modelo e para quem tem permissão de gerenciar as configurações do sistema).',
        },
        {
          name: 'Tipo de parte',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Classificação Pessoa física ou Pessoa jurídica, quando aplicável, usada nos filtros da escolha de contrato.',
        },
        {
          name: 'Descrição',
          type: 'Texto ou área de texto',
          required: 'Não',
          rules: 'O texto de exemplo é “Para que tipo de evento este modelo é indicado?”.',
        },
        {
          name: 'Modelo ativo',
          type: 'Botão de ligar/desligar',
          required: 'Não',
          rules: '“Disponível na biblioteca”. Modelos inativos não aparecem para novos contratos.',
        },
        {
          name: 'Linhas do evento',
          type: 'Botões de seleção múltipla',
          required: 'Não',
          rules: 'Marca as linhas do evento às quais o modelo se aplica.',
        },
        {
          name: 'Tipos de evento',
          type: 'Botões de seleção múltipla',
          required: 'Não',
          rules: 'Marca os tipos de evento compatíveis com o modelo.',
        },
        {
          name: 'Corpo do contrato',
          type: 'Editor de texto em folha A4',
          required: 'Sim',
          rules:
            'O corpo do contrato é obrigatório. Aceita variáveis dinâmicas, imagens, QR Code e formatação. As margens da folha A4 devem ficar entre 5 e 50 mm.',
        },
      ],
      actions: [
        {
          label: 'Novo Modelo',
          location: 'Cabeçalho da biblioteca de modelos',
          behavior: 'Abre o editor para criar um modelo de contrato.',
        },
        {
          label: 'Testar PDF A4',
          location: 'Editor do modelo',
          behavior: 'Gera um PDF de amostra em folha A4 do modelo. Exige salvar o modelo antes.',
        },
        {
          label: 'Salvar modelo',
          location: 'Editor do modelo',
          behavior: 'Confere os dados e o corpo do contrato e grava o modelo. Os erros aparecem em um aviso vermelho.',
        },
        {
          label: 'Duplicar / Duplicar modelo',
          location: 'Lista de modelos',
          behavior: 'Cria uma cópia privada do modelo com aviso para ajustar e salvar.',
        },
        {
          label: 'Excluir modelo',
          location: 'Lista ou editor de modelos',
          behavior:
            'Exclui o modelo depois da confirmação. A exclusão é bloqueada quando o modelo já foi usado por versões de contrato, para preservar o histórico.',
          conditions: 'Exige permissão de exclusão permanente.',
        },
      ],
      commonErrors: [
        {
          question: '“O corpo do contrato é obrigatório.”',
          answer: 'Preencha o corpo do contrato no editor antes de salvar o modelo.',
        },
        {
          question: 'Erro de margem “deve estar entre 5 e 50 mm”',
          answer:
            'Ajuste as margens (Topo, Direita, Base e Esquerda) para um valor entre 5 e 50 mm nas configurações de página.',
        },
        {
          question: 'Modelo não aparece na biblioteca',
          answer:
            'Modelos privados de outras pessoas são invisíveis sem a permissão de gerenciar as configurações do sistema. Modelos inativos só aparecem com o filtro “Somente inativos” ou “Ativos e inativos”. Confira também os filtros de linha, tipo de evento e tipo de parte.',
        },
      ],
    },
    {
      id: 'nf-es',
      title: 'Aba NF-es de Colaboradores',
      lead:
        'A aba NF-es de Colaboradores permite ao Adm/Financeiro consultar as NF-es enviadas pelos colaboradores, ver o resultado da conferência automática e aprovar ou recusar cada NF-e com motivo.',
      paragraphs: [
        'Cada NF-e é enviada pelo colaborador em Meus Eventos, no painel Envio de NF-e, com um ou mais eventos e um PDF de até 10 MB. O sistema confere automaticamente Nome do Emissor, CNPJ do Emissor, CNPJ do Tomador e Valor Total e classifica o resultado como conferida, divergente ou sem texto legível.',
        'A aprovação e a recusa exigem permissão de gerenciamento do financeiro. Ao recusar, o motivo é obrigatório (até 2000 caracteres) e o PDF é apagado do sistema; a NF-e fica com a etiqueta “PDF removido após recusa”. O colaborador é avisado na hora em Meus Eventos e pode enviar uma nova NF-e para os eventos liberados.',
      ],
      images: [
        {
          id: 'adm-financeiro-nfe',
          file: 'adm-financeiro-nfe.png',
          alt: 'Aba NF-es de Colaboradores com filtros e cartões de NF-e em revisão.',
          caption:
            'NF-es de Colaboradores: busca por colaborador, CNPJ, e-mail ou código do evento; filtros de Status, Mês e Ano; cartões de NF-e com valor esperado e valor lido, faixa de conferência automática, eventos cobertos, lista de verificações e ações Abrir PDF, Aprovar e Recusar.',
          viewport: 'computador',
        },
      ],
      fields: [
        {
          name: 'Buscar NF-es por colaborador, CNPJ, e-mail ou código do evento',
          type: 'Campo de texto',
          required: 'Não',
          rules:
            'O texto de exemplo é “Buscar colaborador, CNPJ, e-mail ou código do evento (ex.: E00001 ou 1)...”. Aceita apenas o número do código do evento.',
        },
        {
          name: 'Status',
          type: 'Campo de escolha',
          required: 'Não',
          rules: 'Opções “Todos os status”, “Em revisão”, “Aprovada” e “Recusada”.',
        },
        {
          name: 'Mês / Ano',
          type: 'Campos de escolha',
          required: 'Não',
          rules:
            'Mês: Todos os meses e Janeiro a Dezembro. Ano: Todos os anos e os anos próximos do ano atual, do mais recente para o mais antigo.',
        },
        {
          name: 'Motivo da recusa *',
          type: 'Área de texto na janela Recusar NF-e',
          required: 'Sim',
          rules:
            'Até 2000 caracteres. O texto de exemplo é “Descreva o motivo da recusa para o colaborador...”. Sem motivo, aparece o erro “Informe o motivo da recusa da NF-e.”.',
        },
      ],
      actions: [
        {
          label: 'Atualizar',
          location: 'Barra de filtros',
          behavior: 'Busca novamente a lista de NF-es. Fica desabilitado com o ícone de carregamento enquanto carrega.',
        },
        {
          label: 'Tentar novamente',
          location: 'Aviso de erro',
          behavior: 'Tenta carregar a lista novamente.',
        },
        {
          label: 'Abrir PDF',
          location: 'Cartão da NF-e',
          behavior:
            'Abre o PDF em uma nova aba ou para baixar. O arquivo é privado, entregue somente a pessoas autenticadas e não fica guardado em memória pública.',
          conditions:
            'Aparece apenas quando o arquivo ainda existe e é substituído pela etiqueta “PDF removido após recusa” quando não há arquivo.',
        },
        {
          label: 'Aprovar',
          location: 'Cartão da NF-e em revisão',
          behavior:
            'Aprova a NF-e. A etiqueta passa a Aprovada e o aviso mostra “NF-e de [nome] aprovada.”. Os eventos permanecem vinculados à NF-e.',
          conditions: 'Exige permissão de gerenciamento do financeiro e status Em revisão.',
        },
        {
          label: 'Recusar',
          location: 'Cartão da NF-e em revisão',
          behavior: 'Abre a janela Recusar NF-e com o campo Motivo da recusa *.',
          conditions: 'Exige permissão de gerenciamento do financeiro e status Em revisão.',
        },
        {
          label: 'Confirmar recusa',
          location: 'Rodapé da janela Recusar NF-e',
          behavior:
            'Registra a recusa com o motivo informado, apaga o PDF, grava a ação na Auditoria e libera os eventos do colaborador para um novo envio.',
        },
      ],
      statuses: [
        {
          label: 'Em revisão',
          kind: 'Status da NF-e',
          meaning: 'NF-e aguardando decisão do Adm/Financeiro (etiqueta azul).',
          tone: 'sky',
        },
        {
          label: 'Aprovada',
          kind: 'Status da NF-e',
          meaning: 'NF-e aprovada (etiqueta verde). Os eventos seguem vinculados.',
          tone: 'emerald',
        },
        {
          label: 'Recusada',
          kind: 'Status da NF-e',
          meaning:
            'NF-e recusada com motivo obrigatório (etiqueta vermelha). O PDF é removido e os eventos ficam liberados para um novo envio.',
          tone: 'rose',
        },
        {
          label: 'Conferida automaticamente — aguardando aprovação do Financeiro',
          kind: 'Faixa de conferência automática',
          meaning: 'As quatro verificações passaram e a NF-e aguarda a aprovação manual.',
          tone: 'emerald',
        },
        {
          label: 'Divergência na conferência automática',
          kind: 'Faixa de conferência automática',
          meaning:
            'Pelo menos uma das quatro verificações não passou. O Financeiro deve conferir o PDF e decidir.',
          tone: 'rose',
        },
        {
          label: 'PDF escaneado / sem texto legível',
          kind: 'Faixa de conferência automática',
          meaning: 'Não foi possível ler o texto do PDF. A conferência manual é obrigatória.',
          tone: 'amber',
        },
        {
          label: 'PDF removido após recusa',
          kind: 'Etiqueta de arquivo',
          meaning: 'O PDF foi apagado do sistema depois da recusa. A NF-e permanece no histórico sem arquivo.',
          tone: 'zinc',
        },
      ],
      bullets: [
        'Cada cartão mostra o nome do colaborador, a etiqueta de status, o CNPJ, “Enviada em” com data, hora e nome do arquivo, o valor Esperado, “Lido no PDF:” com o valor ou “não identificado”, a faixa de conferência automática, “Eventos cobertos” com código, nome, data e valor ganho e a lista de verificações (Nome do Emissor, CNPJ do Emissor, CNPJ do Tomador e Valor Total).',
        'Revisões anteriores mostram “Revisada em” com data e nome de quem revisou, o motivo da recusa em destaque vermelho e a observação.',
        'A lista é ordenada pelo envio mais recente e é atualizada sozinha quando há novas NF-es.',
        'A recusa e a aprovação ficam registradas na Auditoria com o resultado, as observações da revisão e quem revisou.',
      ],
      commonErrors: [
        {
          question: '“Informe o motivo da recusa da NF-e.”',
          answer: 'Preencha o campo Motivo da recusa * antes de confirmar. Não é possível recusar uma NF-e sem motivo.',
        },
        {
          question: '“Não foi possível abrir o PDF” ou arquivo removido',
          answer:
            'NF-es recusadas têm o PDF apagado do sistema. Para uma NF-e recém-enviada, tente novamente; se o arquivo não existir mais, o sistema informa que o arquivo foi removido.',
        },
        {
          question: 'A NF-e não pode mais ser aprovada ou recusada',
          answer:
            'Somente NF-es Em revisão aceitam decisão. Depois de aprovada ou recusada, o cartão mostra o resultado e a revisão não pode ser repetida.',
        },
        {
          question: 'A conferência do Tomador falhou',
          answer:
            'Confirme o CNPJ da empresa em Configurações → Geral → CNPJ da empresa (Tomador NF-e). Se o CNPJ estiver vazio ou inválido, os envios dos colaboradores falham nessa verificação.',
        },
      ],
      tips: [
        {
          title: 'Divergência não impede aprovação',
          body:
            'A conferência automática é uma ajuda: cabe ao Financeiro decidir. Para recusar, informe o motivo; o colaborador verá o motivo em Meus Eventos e poderá enviar uma nova NF-e.',
        },
        {
          title: 'Contato com o colaborador',
          body:
            'O nome exibido é o nome da pessoa vinculada ao usuário e o CNPJ é o do cadastro dela. Se o CNPJ estiver ausente, a NF-e acusa divergência no Emissor.',
        },
      ],
    },
  ],
};
