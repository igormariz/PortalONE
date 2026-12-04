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
    code: 'equipment:read',
    module: 'equipment',
    name: 'Ler equipamentos',
    description: 'Consulta equipamentos e suas informações.',
  },
  {
    code: 'equipment:manage',
    module: 'equipment',
    name: 'Gerenciar equipamentos',
    description: 'Cria, edita e desativa equipamentos.',
  },
  {
    code: 'events:read',
    module: 'events',
    name: 'Ler eventos',
    description: 'Consulta eventos e suas informações.',
  },
  {
    code: 'events:manage',
    module: 'events',
    name: 'Gerenciar eventos',
    description: 'Cria, edita e exclui eventos.',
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
    description: 'Opera equipamentos, eventos e reservas, com leitura de usuários.',
    permissionCodes: [
      'dashboard:view',
      'users:read',
      'equipment:read',
      'equipment:manage',
      'events:read',
      'events:manage',
      'reservations:read',
      'reservations:manage',
    ],
  },
  {
    slug: 'comercial',
    name: 'Comercial',
    description: 'Consulta equipamentos, eventos e reservas para apoio comercial.',
    permissionCodes: [
      'dashboard:view',
      'equipment:read',
      'events:read',
      'reservations:read',
    ],
  },
  {
    slug: 'tecnico',
    name: 'Técnico',
    description: 'Consulta equipamentos, eventos e reservas para execução técnica.',
    permissionCodes: [
      'dashboard:view',
      'equipment:read',
      'events:read',
      'reservations:read',
    ],
  },
];
