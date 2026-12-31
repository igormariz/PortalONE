import { RECORDS_DELETE_PERMISSION_META } from '@portalone/shared';

export const PERMISSION_CATALOG = [
  {
    code: 'dashboard:view',
    module: 'dashboard',
    name: 'Visualizar dashboard',
    description: 'Acessa o painel inicial e os indicadores gerais.',
  },
  {
    code: 'users:read',
    module: 'users',
    name: 'Ler usuários',
    description: 'Lista e consulta usuários da plataforma.',
  },
  {
    code: 'users:create',
    module: 'users',
    name: 'Criar usuários',
    description: 'Cadastra novos usuários e atribui perfis.',
  },
  {
    code: 'users:update',
    module: 'users',
    name: 'Atualizar usuários',
    description: 'Edita dados, status, perfis e senha de usuários.',
  },
  {
    code: 'users:delete',
    module: 'users',
    name: 'Excluir usuários',
    description: 'Remove usuários da plataforma (reservado para módulos futuros).',
  },
  {
    code: 'roles:read',
    module: 'roles',
    name: 'Ler perfis e permissões',
    description: 'Consulta perfis e o catálogo de permissões.',
  },
  {
    code: 'roles:manage',
    module: 'roles',
    name: 'Gerenciar perfis',
    description: 'Cria, edita e exclui perfis e suas permissões.',
  },
  {
    code: 'audit:read',
    module: 'audit',
    name: 'Ler auditoria',
    description: 'Consulta os registros de auditoria do sistema.',
  },
  {
    code: 'people:read',
    module: 'people',
    name: 'Ler pessoas',
    description: 'Consulta pessoas físicas e jurídicas.',
  },
  {
    code: 'people:manage',
    module: 'people',
    name: 'Gerenciar pessoas',
    description: 'Cria, edita e altera o status de pessoas.',
  },
  {
    code: 'venues:read',
    module: 'venues',
    name: 'Ler locais',
    description: 'Consulta locais de eventos.',
  },
  {
    code: 'venues:manage',
    module: 'venues',
    name: 'Gerenciar locais',
    description: 'Cria, edita e altera o status de locais de eventos.',
  },
  {
    code: 'settings:read',
    module: 'settings',
    name: 'Ler configurações de cadastros',
    description: 'Consulta classificações de pessoas e tipos de locais.',
  },
  {
    code: 'settings:manage',
    module: 'settings',
    name: 'Gerenciar configurações de cadastros',
    description: 'Cria, edita e exclui classificações e tipos de locais.',
  },
  {
    code: 'crm:read',
    module: 'crm',
    name: 'Ler CRM',
    description: 'Consulta leads, Kanban, documentos e histórico comercial.',
  },
  {
    code: 'crm:manage',
    module: 'crm',
    name: 'Gerenciar CRM',
    description: 'Cria e movimenta leads, tarefas e documentos comerciais.',
  },
  {
    code: 'crm:view_all',
    module: 'crm',
    name: 'Ver leads e eventos de outras pessoas',
    description:
      'Permite visualizar no CRM os leads e eventos em que o usuário não é produtor responsável nem colaborador (inclui leads em Triagem sem produtor). Não concede acesso aos contratos desses leads.',
  },
  {
    code: 'contracts:read',
    module: 'contracts',
    name: 'Ler contratos',
    description: 'Consulta contratos e modelos (fase futura).',
  },
  {
    code: 'contracts:manage',
    module: 'contracts',
    name: 'Gerenciar contratos',
    description: 'Cria e atualiza contratos e modelos (fase futura).',
  },
  {
    code: 'contracts:view_all',
    module: 'contracts',
    name: 'Ver todos os contratos',
    description:
      'Permite visualizar e baixar contratos de leads em que o usuário não é produtor responsável nem colaborador.',
  },
  {
    code: 'equipment:read',
    module: 'equipment',
    name: 'Armazém (Equipamentos)',
    description:
      'Permite consultar categorias, modelos, equipamentos, cases físicos e as listas de reserva recebidas da Logística.',
  },
  {
    code: 'maintenance:read',
    module: 'maintenance',
    name: 'Manutenção',
    description:
      'Permite visualizar ordens de serviço de manutenção, custos, histórico e itens disponíveis.',
  },
  {
    code: 'maintenance:manage',
    module: 'maintenance',
    name: 'Manutenção',
    description:
      'Permite abrir, editar, lançar custos, concluir e baixar ordens de serviço de manutenção.',
  },
  {
    code: 'equipment:manage',
    module: 'equipment',
    name: 'Armazém (Equipamentos)',
    description:
      'Permite gerenciar categorias, modelos, equipamentos e cases físicos, receber as listas da Logística, separar/alocar equipamentos e cases, dar saída (check-out), retorno (check-in) e registrar avarias.',
  },
  {
    code: 'events:read',
    module: 'events',
    name: 'Visualizar eventos',
    description:
      'Permite acessar a página de Eventos e visualizar os eventos em que o usuário é dono, colaborador ou todos (se possuir a permissão de ver leads e eventos de outras pessoas).',
  },
  {
    code: 'events:manage',
    module: 'events',
    name: 'Gerenciar eventos e agenda logística',
    description:
      'Permite editar dados operacionais, colaboradores, janela de saída/retorno do armazém e avançar o status de eventos.',
  },
  {
    code: 'logistics:read',
    module: 'logistics',
    name: 'Logística',
    description:
      'Permite consultar a agenda de Logística, Kits, listas de reserva, janelas logísticas e o acompanhamento da expedição.',
  },
  {
    code: 'logistics:manage',
    module: 'logistics',
    name: 'Logística',
    description:
      'Permite gerenciar Kits, definir janela logística, montar e enviar a lista de reserva (modelos e quantidades) para o Armazém e acompanhar o status da expedição.',
  },
  {
    code: 'coordinator:read',
    module: 'coordinator',
    name: 'Coordenador',
    description:
      'Acessa o menu Coordenador e visualiza os eventos em que o usuário está definido como coordenador.',
  },
  {
    code: 'coordinator:manage',
    module: 'coordinator',
    name: 'Gerenciar operação em campo',
    description:
      'Registra status de campo, adiciona dias e pessoas em campo e marca a lista de presença nos eventos atribuídos ao coordenador.',
  },
  {
    code: 'coordinator:view_all',
    module: 'coordinator',
    name: 'Ver todos os eventos do Coordenador',
    description:
      'Permite visualizar e atuar nos eventos de todos os coordenadores (supervisão/Administrador).',
  },
  {
    code: 'finance:read',
    module: 'finance',
    name: 'Adm/Financeiro',
    description:
      'Consulta NF-es enviadas pelos colaboradores e documentos financeiros.',
  },
  {
    code: 'finance:manage',
    module: 'finance',
    name: 'Revisar NF-es de colaboradores',
    description: 'Aprova ou recusa NF-es enviadas pelos colaboradores.',
  },
  {
    code: 'reservations:read',
    module: 'reservations',
    name: 'Ler reservas',
    description: 'Consulta reservas de equipamentos e eventos.',
  },
  {
    code: 'reservations:manage',
    module: 'reservations',
    name: 'Gerenciar reservas',
    description: 'Cria, edita e cancela reservas.',
  },
  RECORDS_DELETE_PERMISSION_META,
] as const;

export type PermissionCode = (typeof PERMISSION_CATALOG)[number]['code'];

export const ROLE_ADMIN_SLUG = 'admin';

type SystemRoleDefinition = {
  slug: string;
  name: string;
  description: string;
  permissionCodes: readonly PermissionCode[] | 'all';
};

export const SYSTEM_ROLE_CATALOG: readonly SystemRoleDefinition[] = [
  {
    slug: ROLE_ADMIN_SLUG,
    name: 'Administrador',
    description: 'Acesso total ao sistema, incluindo usuários, perfis e auditoria.',
    permissionCodes: 'all',
  },
  {
    slug: 'operacoes',
    name: 'Operações',
    description: 'Opera cadastros, equipamentos, eventos, reservas e o comercial.',
    permissionCodes: [
      'dashboard:view',
      'users:read',
      'people:read',
      'people:manage',
      'venues:read',
      'venues:manage',
      'crm:read',
      'crm:manage',
      'contracts:read',
      'contracts:manage',
      'maintenance:read',
      'maintenance:manage',
      'equipment:read',
      'equipment:manage',
      'events:read',
      'events:manage',
      'logistics:read',
      'logistics:manage',
      'reservations:read',
      'reservations:manage',
    ],
  },
  {
    slug: 'adm-financeiro',
    name: 'Adm/Financeiro',
    description:
      'Gerencia contratos e modelos após o lead ser concluído e enviado para Ganho.',
    permissionCodes: [
      'dashboard:view',
      'people:read',
      'contracts:read',
      'contracts:manage',
      'contracts:view_all',
      'finance:read',
      'finance:manage',
    ],
  },
  {
    slug: 'comercial',
    name: 'Comercial',
    description: 'Gerencia pessoas, locais, CRM e contratos comerciais.',
    permissionCodes: [
      'dashboard:view',
      'people:read',
      'people:manage',
      'venues:read',
      'venues:manage',
      'crm:read',
      'crm:manage',
      'contracts:read',
      'contracts:manage',
      'equipment:read',
      'events:read',
      'events:manage',
      'reservations:read',
    ],
  },
  {
    slug: 'tecnico',
    name: 'Técnico',
    description: 'Consulta cadastros, CRM, contratos, equipamentos, eventos e reservas.',
    permissionCodes: [
      'dashboard:view',
      'people:read',
      'venues:read',
      'crm:read',
      'contracts:read',
      'maintenance:read',
      'equipment:read',
      'events:read',
      'logistics:read',
      'reservations:read',
    ],
  },
];
