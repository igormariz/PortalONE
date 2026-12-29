import type { ManualModule } from './types';

export const moduleAdmFinanceiro: ManualModule = {
  slug: 'adm-financeiro',
  order: 11,
  group: 'Gestão e Administração',
  title: 'Adm/Financeiro: Contratos, Modelos e NF-es',
  shortTitle: 'Adm/Financeiro',
  description:
    'Gestão contratual e financeira: contratos versionados por lead com editor A4, fotos e ficha técnica, biblioteca de modelos de contrato públicos/privados e conferência/aprovação/recusa de NF-es enviadas pelos colaboradores.',
  icon: 'landmark',
  accent: 'violet',
  estimatedMinutes: 18,
  lastUpdated: '2026-12-29',
  routes: [
    '/adm-financeiro',
    '/adm-financeiro?tab=contratos',
    '/adm-financeiro?tab=modelos',
    '/adm-financeiro?tab=nfs',
    '/contratos/:id',
  ],
  permissions: [
    'contracts:read',
    'contracts:manage',
    'contracts:view_all',
    'finance:read',
    'finance:manage',
    'settings:read / settings:manage (acesso aos modelos)',
    'records:delete (exclusões)',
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
        'A rota /adm-financeiro tem o eyebrow GESTÃO CONTRATUAL & FINANCEIRA, o título “Adm/Financeiro” e a descrição “Contratos, modelos e NF-es enviadas pelos colaboradores para conferência e aprovação financeira.”.',
      paragraphs: [
        'As abas aparecem conforme a permissão do usuário: Contratos (contracts:read/manage/view_all), Modelos de contrato (mesmas permissões de contratos + settings:read/settings:manage) e NF-es de Colaboradores (finance:read/finance:manage). A aba inicial é Contratos; a URL ?tab=contratos|modelos|nfs mantém a aba escolhida e é validada contra as permissões.',
        'O botão Eventos do CRM e o detalhe do lead redirecionam para /adm-financeiro?tab=contratos ou ?tab=modelos quando o usuário não tem permissão de CRM. As telas recebem atualizações em tempo real dos domínios contracts, finance e my_events.',
      ],
      bullets: [
        'Aba Contratos: fila de leads ganhos aguardando contrato, busca/filtros, lista de contratos com status do ciclo de vida, versões, valor, produtor e ações.',
        'Aba Modelos de contrato: biblioteca de modelos públicos e privados, classificação por tipo de parte (PF/PJ), linha do evento e tipo de evento, com editor A4 e teste de PDF.',
        'Aba NF-es de Colaboradores: lista de NF-es enviadas por colaboradores com conferência automática, filtros por busca/status/mês/ano, aprovação e recusa com motivo.',
      ],
      callout: {
        title: 'Acesso a modelos privados',
        body:
          'Modelos privados de terceiros são invisíveis para quem não possui settings:manage; o acesso direto retorna 404 para não revelar a existência. Ao duplicar um modelo de terceiro, a cópia é criada como privada.',
        tone: 'violet',
      },
    },
    {
      id: 'contratos-lista',
      title: 'Aba Contratos: fila e lista de contratos',
      lead:
        'A aba Contratos reúne a fila de leads ganhos aguardando contrato e a lista de contratos versionados por lead. Cada lead possui no máximo um contrato não cancelado.',
      paragraphs: [
        'No topo da página é exibida a fila comercial “Leads ganhos aguardando contrato” (FILA COMERCIAL → CONTRATOS), com os leads marcados como Ganho que ainda não têm contrato. O botão Criar contrato abre o seletor de modelo (Escolher modelo de contrato) e cria o contrato já com a primeira versão em rascunho a partir do modelo escolhido.',
        'A lista de contratos tem filtros de busca, status, tipo de cliente, produtor e paginação. O cartão/linha mostra o número do contrato (ex.: ONE-2026-0001), evento/cliente, badge do ciclo de vida do contrato, versões, valor, produtor e ações Abrir, Baixar PDF e Excluir (somente com records:delete).',
      ],
      images: [
        {
          id: 'adm-financeiro-contratos',
          file: 'adm-financeiro.png',
          alt: 'Aba Contratos do Adm/Financeiro com filtros, lista de contratos e fila de leads aguardando contrato.',
          caption:
            'Adm/Financeiro (aba Contratos): filtros de busca/status/tipo de cliente/produtor, fila de leads ganhos aguardando contrato e tabela com Contrato, Evento / Cliente, Status, Versões, Valor, Produtor e Ações.',
          viewport: 'desktop',
        },
      ],
      fields: [
        {
          name: 'Buscar por código (ex.: L00001 ou 1), número, evento ou cliente...',
          type: 'Campo de texto',
          required: 'Não',
          rules: 'Busca por código seco/completo do lead, número do contrato, nome do evento ou cliente.',
        },
        {
          name: 'Status',
          type: 'Seletor',
          required: 'Não',
          rules:
            'Filtra pelo ciclo de vida: Rascunho, Aguardando aprovação para assinatura, Aprovado, aguardando assinatura, Assinado — a ser executado, Concluído — evento realizado, Cancelado e Todos os status.',
        },
        {
          name: 'Tipo de cliente',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções Todos, PF e PJ.',
        },
        {
          name: 'Produtor',
          type: 'Seletor com busca',
          required: 'Não',
          rules: 'Placeholder “Todos os produtores”, busca “Buscar produtor...”.',
        },
      ],
      actions: [
        {
          label: 'Criar contrato',
          location: 'Fila Leads ganhos aguardando contrato',
          behavior:
            'Abre o diálogo Escolher modelo de contrato, com busca e filtros de visibilidade/linha/tipo de evento, e cria o contrato em rascunho a partir do modelo.',
          conditions:
            'Exige contracts:manage e produtor responsável definido no lead. Sem produtor, o botão fica desabilitado com a orientação “Atribua um produtor no CRM para liberar a criação do contrato.”.',
        },
        {
          label: 'Abrir contrato / Abrir',
          location: 'Lista de contratos',
          behavior: 'Navega para /contratos/:id (detalhe do contrato).',
        },
        {
          label: 'Baixar PDF',
          location: 'Lista de contratos',
          behavior: 'Baixa o PDF da versão atual (ou selecionada) do contrato.',
        },
        {
          label: 'Excluir contrato',
          location: 'Lista de contratos (ícone lixeira)',
          behavior:
            'Exclui o contrato permanentemente após confirmação, preservando snapshot na Auditoria. Visível apenas com records:delete.',
        },
      ],
      statuses: [
        {
          label: 'Rascunho',
          kind: 'Ciclo de vida do contrato',
          meaning: 'Contrato em elaboração no Adm/Financeiro; a versão atual ainda é um rascunho editável.',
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
          meaning: 'Aprovado para assinatura; aguarda o upload do PDF assinado para virar Assinado.',
          tone: 'violet',
        },
        {
          label: 'Assinado — a ser executado',
          kind: 'Ciclo de vida do contrato',
          meaning: 'Assinatura registrada com PDF real; o evento ainda não foi marcado como realizado.',
          tone: 'emerald',
        },
        {
          label: 'Concluído — evento realizado',
          kind: 'Ciclo de vida do contrato',
          meaning: 'Contrato assinado e evento realizado/concluído.',
          tone: 'emerald',
        },
        {
          label: 'Cancelado',
          kind: 'Ciclo de vida do contrato',
          meaning: 'Contrato cancelado; o histórico de versões permanece preservado para consulta.',
          tone: 'rose',
        },
      ],
    },
    {
      id: 'contrato-detalhe',
      title: 'Detalhe do contrato (/contratos/:id)',
      lead:
        'O detalhe do contrato tem o eyebrow CONTRATO VERSIONADO e o número do contrato como título. Ele mostra o ciclo de vida, a versão selecionada, as versões existentes e as abas Texto e Layout, Fotos e Ficha Técnica e Histórico de Versões.',
      paragraphs: [
        'O contrato é versionado: existe no máximo um contrato não cancelado por lead; cada versão é Rascunho até ser finalizada. Salvar alterações salva apenas o rascunho e nunca altera o Contrato Atual; somente Finalizar versão valida fotos + ficha técnica, trava a versão (FINALIZED) e a torna o Contrato Atual.',
        'Depois de finalizada, a versão exibe “Versão finalizada e travada para edição. Para alterar o contrato, crie uma nova versão.”. Alterações posteriores exigem Criar nova versão (que pode copiar o conteúdo da versão atual ou iniciar em branco).',
        'O número do contrato ONE-AAAA-0001 é alocado pelo contador atômico do servidor, nunca por MAX() no cliente. O PDF é renderizado no servidor com Chromium em A4, com sanitização de HTML, substituição de variáveis e injeção de assets locais como data URI, bloqueando requisições externas.',
      ],
      images: [
        {
          id: 'adm-financeiro-contrato',
          file: 'adm-financeiro-contrato.png',
          alt: 'Detalhe do contrato com ciclo de vida, ações, versões e editor de texto A4.',
          caption:
            'Detalhe do Contrato: cabeçalho CONTRATO VERSIONADO, badge do ciclo de vida, ações (Visualizar PDF, Baixar PDF, Salvar alterações, Finalizar versão, Enviar para aprovação etc.), faixa de versões e abas Texto e Layout / Fotos e Ficha Técnica / Histórico de Versões.',
          viewport: 'desktop',
        },
      ],
      fields: [
        {
          name: 'Notas desta versão',
          type: 'Área de texto',
          required: 'Não',
          rules: 'Placeholder “Resumo opcional do que mudou nesta versão.”. Visível no histórico de versões.',
        },
        {
          name: 'Fotos do Projeto',
          type: 'Upload de imagens JPEG/PNG',
          required: 'Ao menos 1 foto para finalizar a versão',
          rules:
            'As fotos são comprimidas no navegador e enviadas ao servidor; cada foto aceita Legenda da foto e pode ser reordenada ou excluída. Mínimo de 1 foto para finalizar.',
        },
        {
          name: 'Ficha Técnica',
          type: 'Editor de texto rico',
          required: 'Sim para finalizar a versão',
          rules:
            'Disponível também pela variável {{contrato.ficha_tecnica}}; aparece abaixo das fotos no Anexo Técnico do PDF.',
        },
        {
          name: 'Anexar automaticamente Fotos do Projeto + Ficha Técnica ao final do PDF',
          type: 'Interruptor',
          required: 'Não',
          rules:
            'Ligado por padrão (append_technical_annex). Desative quando todo o conteúdo já estiver inserido manualmente no corpo.',
        },
        {
          name: 'Página / Editor A4',
          type: 'Editor Word-like com barra de ferramentas',
          required: 'Corpo obrigatório',
          rules:
            'Suporta títulos 1–3, fontes (Arial/Sans, Times/Serif, Georgia, Courier/Mono, Inter), tamanho, negrito, itálico, sublinhado, tachado, cor, alinhamento, listas, links, imagens, QR Code e variáveis. O corpo do contrato é obrigatório.',
        },
        {
          name: 'Cabeçalho / Rodapé',
          type: 'Editores próprios com variáveis',
          required: 'Não',
          rules:
            'Aceitam texto, negrito, itálico, sublinhado, alinhamento, imagens, variáveis e QR Code. Margens A4 ajustáveis de 5 a 50 mm (Topo, Direita, Base, Esquerda).',
        },
        {
          name: 'Imagem de fundo / Ajuste / Opacidade',
          type: 'Upload e configurações de página',
          required: 'Não',
          rules:
            'Imagem de fundo com opções Preencher página (cover), Conter na página (contain) ou Esticar (stretch), opacidade e botão para remover. Também define fonte padrão, tamanho e numeração de páginas.',
        },
        {
          name: 'QR Code',
          type: 'Diálogo de inserção (Conteúdo *, Legenda, Tamanho em px, Alinhamento)',
          required: 'Conteúdo obrigatório',
          rules: 'Aceita URL, chave PIX, texto ou variável dinâmica. O conteúdo é sanitizado e nunca acessa a rede no PDF.',
        },
      ],
      actions: [
        {
          label: 'Visualizar PDF',
          location: 'Barra de ações do contrato',
          behavior: 'Gera e abre o PDF da versão selecionada em nova aba (pré-visualização).',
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
          conditions: 'Apenas versões em rascunho e contrato não assinado/cancelado.',
        },
        {
          label: 'Finalizar versão',
          location: 'Barra de ações (versão em rascunho)',
          behavior:
            'Valida fotos + ficha técnica e abre o diálogo Finalizar versão e definir como Contrato Atual. Ao confirmar, trava a versão, torna-a Contrato Atual e registra a definição.',
          conditions:
            'Exige ao menos 1 foto e Ficha Técnica preenchida; pendências são listadas no alerta “Pendências para finalizar a versão”.',
        },
        {
          label: 'Criar nova versão',
          location: 'Barra de ações',
          behavior:
            'Abre o diálogo Criar nova versão, permitindo copiar texto, layout, fotos, ficha técnica e configurações da versão atual ou criar em branco. A nova versão nasce em rascunho sem alterar o Contrato Atual.',
          conditions: 'Disponível quando o contrato permite criar versão.',
        },
        {
          label: 'Enviar para aprovação',
          location: 'Barra de ações',
          behavior: 'Envia o contrato finalizado para aprovação; aviso “Contrato enviado para aprovação. Aguardando aprovação para assinatura.”.',
        },
        {
          label: 'Aprovar contrato para assinatura',
          location: 'Barra de ações',
          behavior: 'Aprova o contrato para assinatura; aviso “Contrato aprovado para assinatura. Aguardando o registro da assinatura com o PDF assinado.”.',
        },
        {
          label: 'Registrar assinatura',
          location: 'Cartão Registrar assinatura do contrato',
          behavior:
            'Abre o seletor de arquivo PDF assinado. O upload valida PDF e registra a assinatura, marca o contrato como Assinado e move o lead para Ganho. Exibe “Registrando...” durante o envio.',
          conditions: 'Disponível quando o contrato está aprovado para assinatura (canUploadSignedPdf).',
        },
        {
          label: 'Baixar PDF Assinado',
          location: 'Barra de ações / cartão Contrato assinado',
          behavior: 'Baixa o PDF assinado real armazenado em pasta privada.',
        },
        {
          label: 'Cancelar contrato',
          location: 'Barra de ações (canto direito)',
          behavior: 'Abre o diálogo Cancelar contrato, exige motivo e cancela o contrato preservando o histórico de versões.',
        },
        {
          label: 'Anexar fotos',
          location: 'Aba Fotos e Ficha Técnica',
          behavior: 'Envia as fotos selecionadas (JPEG/PNG), comprimidas no navegador.',
        },
        {
          label: 'Salvar fotos e ficha técnica',
          location: 'Aba Fotos e Ficha Técnica',
          behavior: 'Salva fotos, legendas, ordem, ficha técnica e a opção de anexo técnico.',
        },
        {
          label: 'Abrir versão',
          location: 'Aba Histórico de Versões',
          behavior: 'Seleciona a versão no seletor de versões do contrato para visualizar/editar (se rascunho).',
        },
        {
          label: 'Baixar PDF da Versão NN',
          location: 'Aba Histórico de Versões',
          behavior: 'Baixa o PDF de qualquer versão do histórico.',
        },
      ],
      statuses: [
        {
          label: 'Contrato Atual',
          kind: 'Status da versão',
          meaning: 'Versão finalizada marcada como is_current; é a versão oficial do contrato.',
          tone: 'emerald',
        },
        {
          label: 'Rascunho',
          kind: 'Status da versão',
          meaning: 'Versão em edição; não substitui o Contrato Atual até ser finalizada.',
          tone: 'amber',
        },
        {
          label: 'Histórico / Substituída',
          kind: 'Status da versão',
          meaning: 'Versão finalizada que foi substituída por uma versão mais nova; permanece disponível para consulta e download.',
          tone: 'zinc',
        },
        {
          label: 'Contrato assinado',
          kind: 'Aviso do contrato',
          meaning: 'Cartão verde informando a data e o autor do registro da assinatura e o PDF recebido.',
          tone: 'emerald',
        },
        {
          label: 'Contrato cancelado — histórico preservado para consulta',
          kind: 'Aviso do contrato',
          meaning: 'O contrato foi cancelado e permanece somente para consulta e download.',
          tone: 'rose',
        },
      ],
      commonErrors: [
        {
          question: '“Anexe pelo menos uma foto do projeto antes de finalizar.” / “Preencha a Ficha Técnica antes de finalizar.”',
          answer:
            'Finalizar uma versão exige fotos e ficha técnica. Anexe ao menos uma foto JPEG/PNG e preencha a Ficha Técnica na aba Fotos e Ficha Técnica.',
        },
        {
          question: 'A versão está bloqueada para edição',
          answer:
            'Versões finalizadas retornam 409 em qualquer tentativa de edição. Use Criar nova versão para gerar um novo rascunho.',
        },
        {
          question: '“Selecione um arquivo PDF válido do contrato assinado.”',
          answer: 'O registro de assinatura aceita apenas PDF. Exporte o contrato assinado em PDF e envie novamente.',
        },
        {
          question: 'O contrato sumiu da fila de leads',
          answer:
            'A fila mostra apenas leads ganhos ainda sem contrato não cancelado. Se o contrato está como Rascunho, abra-o na lista de contratos.',
        },
      ],
    },
    {
      id: 'modelos-contrato',
      title: 'Aba Modelos de contrato e editor A4',
      lead:
        'A aba Modelos de contrato (rota /adm-financeiro?tab=modelos ou /modelos-contrato) é a biblioteca de modelos públicos e privados. Cada modelo é classificado por visibilidade, tipo de parte (PF/PJ), linhas do evento e tipos de evento.',
      paragraphs: [
        'A lista de modelos tem busca, filtros por visibilidade (Públicos/Privados), tipo de parte, linha do evento, tipo de evento e status (Somente ativos/Somente inativos), além de ações Editar, Duplicar, Testar PDF e Excluir. Modelos padrão exibem a badge Padrão; modelos inativos exibem Inativo.',
        'Duplicar cria uma cópia privada do modelo (“Modelo duplicado como privado. Ajuste e salve sua versão.”). Testar PDF gera um PDF A4 de amostra sem precisar vincular o modelo a um contrato; com erros de validação, o próprio editor avisa para salvar antes de testar.',
        'O editor de modelo (/modelos-contrato/:id) usa o mesmo editor A4 dos contratos: metadados, visibilidade, descrição, status ativo, linhas/tipos de evento, cabeçalho, corpo, rodapé, variáveis, imagens, QR Code e configurações de página (fontes, margens de 5 a 50 mm, fundo). Todo HTML passa pela allowlist de sanitização; scripts e HTML inseguro são descartados.',
        'Excluir um modelo usado por versões de contrato retorna 409 para preservar o histórico: a versão mantém o vínculo enfraquecido (source_template_id ON DELETE SET NULL). Modelos públicos ficam visíveis para todos; modelos privados de terceiros só são visíveis para settings:manage.',
      ],
      images: [
        {
          id: 'modelos-contrato',
          file: 'modelos-contrato.png',
          alt: 'Aba Modelos de contrato com filtros e lista de modelos públicos e privados.',
          caption:
            'Modelos de Contrato: biblioteca com filtros de busca/visibilidade/tipo de parte/linha/tipo de evento e tabela com Modelo, Classificação, Visibilidade, Propriedade, Atualização e Ações (Editar, Duplicar, Testar PDF, Excluir).',
          viewport: 'desktop',
        },
      ],
      fields: [
        {
          name: 'Nome do modelo *',
          type: 'Texto',
          required: 'Sim',
          rules: 'Nome exibido na biblioteca e no seletor de modelos.',
        },
        {
          name: 'Visibilidade',
          type: 'Seletor',
          required: 'Sim',
          rules: 'Público (visível para todos os usuários) ou Privado (visível apenas para o dono e para quem tem settings:manage).',
        },
        {
          name: 'Tipo de parte',
          type: 'Seletor',
          required: 'Não',
          rules: 'Classificação PF ou PJ (quando aplicável) usada nos filtros do seletor de contrato.',
        },
        {
          name: 'Descrição',
          type: 'Texto/área de texto',
          required: 'Não',
          rules: 'Placeholder “Para que tipo de evento este modelo é indicado?”.',
        },
        {
          name: 'Modelo ativo',
          type: 'Interruptor',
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
          type: 'Editor rico A4',
          required: 'Sim',
          rules:
            'O corpo do contrato é obrigatório. Permite variáveis dinâmicas, imagens, QR Code e formatação; margens A4 válidas de 5 a 50 mm.',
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
          behavior: 'Gera um PDF A4 de amostra do modelo. Exige salvar o modelo antes.',
        },
        {
          label: 'Salvar modelo',
          location: 'Editor do modelo',
          behavior: 'Valida metadados/corpo e grava o modelo; erros de API aparecem em banner vermelho.',
        },
        {
          label: 'Duplicar / Duplicar modelo',
          location: 'Lista de modelos',
          behavior: 'Cria uma cópia privada do modelo com aviso para ajustar e salvar.',
        },
        {
          label: 'Excluir modelo',
          location: 'Lista/editor de modelos',
          behavior:
            'Exclui o modelo após confirmação. Bloqueado com 409 se o modelo já foi usado por versões de contrato.',
          conditions: 'Exige records:delete.',
        },
      ],
      commonErrors: [
        {
          question: '“O corpo do contrato é obrigatório.”',
          answer: 'Preencha o corpo do contrato no editor antes de salvar o modelo.',
        },
        {
          question: 'Erro de margem “deve estar entre 5 e 50 mm”',
          answer: 'Ajuste as margens (Topo, Direita, Base, Esquerda) para um valor entre 5 e 50 mm nas configurações de página.',
        },
        {
          question: 'Modelo não aparece na biblioteca',
          answer:
            'Modelos privados de outros usuários são invisíveis sem settings:manage; modelos inativos só aparecem com o filtro “Somente inativos” ou “Ativos e inativos”; verifique também os filtros de linha/tipo/parte.',
        },
      ],
    },
    {
      id: 'nf-es',
      title: 'Aba NF-es de Colaboradores',
      lead:
        'A aba NF-es de Colaboradores (/adm-financeiro?tab=nfs) permite ao Adm/Financeiro consultar as NF-es enviadas pelos colaboradores, ver a conferência automática e aprovar ou recusar cada NF-e com motivo.',
      paragraphs: [
        'Cada NF-e é enviada pelo colaborador em Meus Eventos (Painel Envio de NF-e) com um ou mais eventos e um PDF de até 10 MB. O servidor executa a conferência automática de Nome do Emissor, CNPJ do Emissor, CNPJ do Tomador e Valor Total, e classifica em MATCHED, DIVERGENT ou UNREADABLE.',
        'A aprovação e a recusa exigem finance:manage. Ao recusar, o motivo é obrigatório (até 2000 caracteres) e o PDF é removido do servidor; a NF-e fica com a pill “PDF removido após recusa”. O colaborador é notificado em tempo real (domínio my_events) e pode enviar uma nova NF-e para os eventos desbloqueados.',
      ],
      images: [
        {
          id: 'adm-financeiro-nfe',
          file: 'adm-financeiro-nfe.png',
          alt: 'Aba NF-es de Colaboradores com filtros e cards de NF-e em revisão.',
          caption:
            'NF-es de Colaboradores: busca por colaborador/CNPJ/e-mail/código do evento, filtros de Status, Mês e Ano, cards de NF-e com esperado x lido, faixa de conferência automática, eventos cobertos, lista de checks e ações Abrir PDF, Aprovar e Recusar.',
          viewport: 'desktop',
        },
      ],
      fields: [
        {
          name: 'Buscar NF-es por colaborador, CNPJ, e-mail ou código do evento',
          type: 'Campo de texto',
          required: 'Não',
          rules:
            'Placeholder “Buscar colaborador, CNPJ, e-mail ou código do evento (ex.: E00001 ou 1)...”. Aceita código seco do evento.',
        },
        {
          name: 'Status',
          type: 'Seletor',
          required: 'Não',
          rules: 'Opções “Todos os status”, “Em revisão”, “Aprovada” e “Recusada”.',
        },
        {
          name: 'Mês / Ano',
          type: 'Seletores',
          required: 'Não',
          rules:
            'Mês: Todos os meses + Janeiro a Dezembro. Ano: Todos os anos + ano atual-2 até atual+3 (decrescente).',
        },
        {
          name: 'Motivo da recusa *',
          type: 'Área de texto (diálogo Recusar NF-e)',
          required: 'Sim',
          rules:
            'Até 2000 caracteres, placeholder “Descreva o motivo da recusa para o colaborador...”. Sem motivo, erro inline “Informe o motivo da recusa da NF-e.”.',
        },
      ],
      actions: [
        {
          label: 'Atualizar',
          location: 'Barra de filtros',
          behavior: 'Recarrega a lista de NF-es; desabilitado com spinner enquanto carrega.',
        },
        {
          label: 'Tentar novamente',
          location: 'Banner de erro',
          behavior: 'Tenta carregar a lista novamente.',
        },
        {
          label: 'Abrir PDF',
          location: 'Card da NF-e',
          behavior:
            'Busca o blob autenticado do PDF e abre em nova aba/download. O arquivo tem Cache-Control private/no-store e nunca é público.',
          conditions: 'Visível apenas quando hasFile; substituído pela pill “PDF removido após recusa” quando não há arquivo.',
        },
        {
          label: 'Aprovar',
          location: 'Card da NF-e em revisão',
          behavior:
            'Chama a revisão com decisão APPROVED. A badge passa a Aprovada e o aviso mostra “NF-e de {nome} aprovada.”. Os eventos permanecem vinculados à NF-e.',
          conditions: 'Exige finance:manage e status Em revisão.',
        },
        {
          label: 'Recusar',
          location: 'Card da NF-e em revisão',
          behavior: 'Abre o diálogo Recusar NF-e com o campo Motivo da recusa *.',
          conditions: 'Exige finance:manage e status Em revisão.',
        },
        {
          label: 'Confirmar recusa',
          location: 'Rodapé do diálogo Recusar NF-e',
          behavior:
            'Chama a revisão com decisão REJECTED e reviewNotes, apaga o PDF do disco, registra auditoria finance.event_invoice.review e desbloqueia os eventos do colaborador.',
        },
      ],
      statuses: [
        {
          label: 'Em revisão',
          kind: 'Status da NF-e',
          meaning: 'NF-e aguardando decisão do Adm/Financeiro (badge warning/azul).',
          tone: 'sky',
        },
        {
          label: 'Aprovada',
          kind: 'Status da NF-e',
          meaning: 'NF-e aprovada (badge success/verde); eventos seguem vinculados.',
          tone: 'emerald',
        },
        {
          label: 'Recusada',
          kind: 'Status da NF-e',
          meaning: 'NF-e recusada com motivo obrigatório (badge destructive/rose); o PDF é removido e os eventos ficam desbloqueados para novo envio.',
          tone: 'rose',
        },
        {
          label: 'Conferida automaticamente — aguardando aprovação do Financeiro',
          kind: 'Faixa de conferência automática',
          meaning: 'Todos os quatro checks passaram (MATCHED) e a NF-e aguarda aprovação manual.',
          tone: 'emerald',
        },
        {
          label: 'Divergência na conferência automática',
          kind: 'Faixa de conferência automática',
          meaning: 'Ao menos um dos quatro checks falhou (DIVERGENT); o Financeiro deve conferir o PDF e decidir.',
          tone: 'rose',
        },
        {
          label: 'PDF escaneado / sem texto legível',
          kind: 'Faixa de conferência automática',
          meaning: 'Não foi possível extrair texto do PDF (UNREADABLE); conferência manual obrigatória.',
          tone: 'amber',
        },
        {
          label: 'PDF removido após recusa',
          kind: 'Pill de arquivo',
          meaning: 'O PDF foi excluído do servidor após a recusa; a NF-e permanece no histórico sem arquivo.',
          tone: 'zinc',
        },
      ],
      bullets: [
        'Cada card mostra nome do colaborador, badge de status, CNPJ, “Enviada em {data/hora} · {arquivo}”, valor Esperado, “Lido no PDF: {valor | não identificado}”, a faixa de conferência automática, “Eventos cobertos ({n})” com código/nome/data/valor ganho e a lista de checks (Nome do Emissor, CNPJ do Emissor, CNPJ do Tomador, Valor Total).',
        'Revisões anteriores mostram “Revisada em {data} por {nome}”, o motivo da recusa em destaque (rose) e a observação.',
        'A lista é ordenada por envio (submittedAt DESC) e atualizada em tempo real pelo domínio finance (debounce de 150 ms).',
        'A auditoria grava action finance.event_invoice.review com resource finance, resourceId da NF-e e metadata { decision, reviewNotes, userId }.',
      ],
      commonErrors: [
        {
          question: '“Informe o motivo da recusa da NF-e.”',
          answer: 'Preencha o campo Motivo da recusa * antes de confirmar. A recusa sem motivo retorna 400 REVIEW_NOTES_REQUIRED.',
        },
        {
          question: '“Não foi possível abrir o PDF” / arquivo removido',
          answer:
            'NF-es recusadas têm o PDF apagado do servidor. Para NF-e recém-enviada, tente novamente; se o arquivo não existir mais, a API responde INVOICE_FILE_REMOVED.',
        },
        {
          question: 'A NF-e não pode mais ser aprovada/recusada',
          answer:
            'Somente NF-es Em revisão aceitam decisão. Após aprovada ou recusada, a linha mostra o resultado e a revisão não pode ser repetida.',
        },
        {
          question: 'A conferência do Tomador falhou',
          answer:
            'Confirme o CNPJ da empresa em Configurações → Geral → CNPJ da empresa (Tomador NF-e). Se o CNPJ estiver vazio ou inválido, os envios dos colaboradores falham nessa checagem.',
        },
      ],
      tips: [
        {
          title: 'Divergência não impede aprovação',
          body:
            'A conferência automática é uma ajuda de conferência: cabe ao Financeiro decidir. Para recusar, informe o motivo; o colaborador verá o motivo em Meus Eventos e poderá enviar nova NF-e.',
        },
        {
          title: 'Contato com o colaborador',
          body:
            'O nome exibido é o displayName da pessoa vinculada ao usuário e o CNPJ é o CNPJ do cadastro dela. Se o CNPJ estiver ausente, a NF-e acusa divergência no Emissor.',
        },
      ],
    },
  ],
};
