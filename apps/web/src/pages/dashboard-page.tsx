import {
  ArrowUpRight,
  CalendarCheck,
  ClipboardCheck,
  Kanban,
  Landmark,
  MapPin,
  ScrollText,
  Settings2,
  ShieldCheck,
  Truck,
  Users,
  UsersRound,
  Warehouse,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { CrmDashboardSection } from '@/components/dashboard/crm-dashboard-section';
import { WarehouseDashboardSection } from '@/components/dashboard/warehouse-dashboard-section';
import { Badge } from '@/components/ui/badge';
import { StudioPageHeader } from '@/components/ui/studio-primitives';
import { formatDateTime, initials } from '@/lib/format';
import {
  CONTRACTS_ACCESS_PERMISSIONS,
  COORDINATOR_ACCESS_PERMISSIONS,
  CRM_ACCESS_PERMISSIONS,
  EVENTS_ACCESS_PERMISSIONS,
  LOGISTICS_ACCESS_PERMISSIONS,
  WAREHOUSE_ACCESS_PERMISSIONS,
  hasAnyModulePermission,
} from '@/lib/module-permissions';

type QuickLink = {
  permissions: readonly string[];
  to: string;
  title: string;
  description: string;
  icon: typeof Kanban;
};

const QUICK_LINKS: QuickLink[] = [
  {
    permissions: CRM_ACCESS_PERMISSIONS,
    to: '/crm',
    title: 'CRM / Pipeline',
    description: 'Retome seus leads, tarefas e negociações em andamento.',
    icon: Kanban,
  },
  {
    permissions: WAREHOUSE_ACCESS_PERMISSIONS,
    to: '/armazem',
    title: 'Armazém',
    description:
      'Fila de expedição, separação física, listas e catálogo técnico.',
    icon: Warehouse,
  },
  {
    permissions: EVENTS_ACCESS_PERMISSIONS,
    to: '/eventos',
    title: 'Eventos',
    description: 'Acompanhe a agenda e o status operacional dos eventos.',
    icon: CalendarCheck,
  },
  {
    permissions: LOGISTICS_ACCESS_PERMISSIONS,
    to: '/logistica',
    title: 'Logística',
    description: 'Janelas, listas de equipamentos e kits de equipamentos.',
    icon: Truck,
  },
  {
    permissions: COORDINATOR_ACCESS_PERMISSIONS,
    to: '/coordenador',
    title: 'Coordenador',
    description:
      'Status de campo, etapas multi-dia e lista de presença dos eventos.',
    icon: ClipboardCheck,
  },
  {
    permissions: CONTRACTS_ACCESS_PERMISSIONS,
    to: '/adm-financeiro',
    title: 'Adm/Financeiro',
    description: 'Contratos, modelos e pendências administrativas.',
    icon: Landmark,
  },
  {
    permissions: ['people:read'],
    to: '/pessoas',
    title: 'Pessoas',
    description: 'Clientes, assessorias, fornecedores e MEIs em um só cadastro.',
    icon: UsersRound,
  },
  {
    permissions: ['venues:read'],
    to: '/locais',
    title: 'Locais',
    description: 'Espaços e endereços oficiais usados nos eventos.',
    icon: MapPin,
  },
  {
    permissions: ['users:read'],
    to: '/usuarios',
    title: 'Usuários',
    description: 'Gerencie acessos, status e perfis da equipe.',
    icon: Users,
  },
  {
    permissions: ['roles:read'],
    to: '/usuarios?tab=perfis',
    title: 'Perfis e permissões',
    description: 'Defina exatamente o que cada perfil pode acessar.',
    icon: ShieldCheck,
  },
  {
    permissions: ['settings:read'],
    to: '/configuracoes',
    title: 'Configurações',
    description: 'Classificações de pessoas e tipos de locais.',
    icon: Settings2,
  },
  {
    permissions: ['audit:read'],
    to: '/auditoria',
    title: 'Auditoria',
    description: 'Acompanhe logins, mudanças e ações administrativas.',
    icon: ScrollText,
  },
];

export function DashboardPage() {
  const { user, roles, permissions, hasPermission } = useAuth();
  const canReadCrm = hasAnyModulePermission(
    CRM_ACCESS_PERMISSIONS,
    hasPermission,
  );
  const canReadWarehouse = hasAnyModulePermission(
    WAREHOUSE_ACCESS_PERMISSIONS,
    hasPermission,
  );
  const hasAnyIndicatorSection = canReadCrm || canReadWarehouse;
  const allowedQuickLinks = QUICK_LINKS.filter((item) =>
    hasAnyModulePermission(item.permissions, hasPermission),
  );

  if (!user) {
    return null;
  }

  return (
    <div
      className="min-w-0 space-y-8"
      data-dashboard-page="true"
      data-dashboard-visible-modules={[
        canReadCrm ? 'crm' : null,
        canReadWarehouse ? 'warehouse' : null,
      ]
        .filter(Boolean)
        .join(',')}
    >
      <div className="space-y-4">
        <StudioPageHeader
          eyebrow="VISÃO GERAL"
          title={`Olá, ${user.name.split(' ')[0]}.`}
          subtitle="Seu painel reúne os indicadores e atalhos dos módulos liberados para o seu perfil em um só lugar."
          actions={
            <nav
              aria-label="Seções do dashboard"
              className="flex flex-wrap items-center gap-2 text-xs font-semibold"
            >
              {canReadCrm ? (
                <a
                  href="#comercial-crm"
                  className="inline-flex min-h-10 items-center rounded-full border border-amber-300/80 bg-amber-50/80 px-3.5 text-amber-950 transition-colors hover:bg-amber-100/80"
                >
                  Comercial & CRM
                </a>
              ) : null}
              {canReadWarehouse ? (
                <a
                  href="#dashboard-armazem"
                  data-dashboard-nav-warehouse="true"
                  className="inline-flex min-h-10 items-center rounded-full border border-amber-300/80 bg-amber-50/80 px-3.5 text-amber-950 transition-colors hover:bg-amber-100/80"
                >
                  Armazém
                </a>
              ) : null}
              {allowedQuickLinks.length > 0 ? (
                <a
                  href="#acesso-rapido"
                  className="inline-flex min-h-10 items-center rounded-full border border-zinc-200/90 bg-white px-3.5 text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-900"
                >
                  Acesso rápido
                </a>
              ) : null}
              <a
                href="#sua-conta"
                className="inline-flex min-h-10 items-center rounded-full border border-zinc-200/90 bg-white px-3.5 text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-900"
              >
                Sua conta
              </a>
            </nav>
          }
        />
      </div>

      {canReadCrm ? <CrmDashboardSection /> : null}

      {canReadWarehouse ? <WarehouseDashboardSection /> : null}

      {!hasAnyIndicatorSection ? (
        <section
          data-dashboard-empty-state="true"
          className="sv-surface sv-spotlight-cone rounded-3xl p-5 sm:p-6"
        >
          <p className="sv-eyebrow">Seu acesso</p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-zinc-900">
            Ainda não há módulos de indicadores habilitados para o seu perfil
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            Quando um módulo de indicadores for liberado para o seu perfil, os
            dados aparecerão aqui automaticamente. Fale com um administrador
            para solicitar acesso.
          </p>
        </section>
      ) : null}

      {allowedQuickLinks.length > 0 ? (
        <section
          id="acesso-rapido"
          data-dashboard-quick-links="true"
          className="scroll-mt-24 space-y-3"
        >
          <div className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-amber-500" />
            <h2 className="font-mono text-xs font-bold tracking-wider text-zinc-600 uppercase">
              Acesso rápido
            </h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {allowedQuickLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                data-dashboard-quick-link={item.to}
                className="sv-surface-interactive group min-w-0 rounded-2xl bg-[#faf9f6] p-4 hover:-translate-y-0.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-200/80 bg-amber-50 text-amber-700 transition-colors group-hover:bg-amber-100">
                    <item.icon className="size-4" />
                  </div>
                  <ArrowUpRight className="size-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-amber-700" />
                </div>
                <p className="mt-4 text-sm font-bold text-zinc-900">
                  {item.title}
                </p>
                <p className="mt-1 text-xs leading-5 text-zinc-600">
                  {item.description}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section id="sua-conta" className="scroll-mt-24 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-amber-500" />
            <h2 className="font-mono text-xs font-bold tracking-wider text-zinc-600 uppercase">
              Sua conta
            </h2>
          </div>
          <Badge variant={user.isActive ? 'success' : 'muted'}>
            {user.isActive ? 'Ativa' : 'Inativa'}
          </Badge>
        </div>

        <div className="sv-surface rounded-3xl p-5 sm:p-6">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
            <div className="min-w-0">
              <div className="flex items-center gap-3.5">
                <div className="sv-stencil flex size-12 shrink-0 items-center justify-center rounded-2xl bg-zinc-900 text-sm font-bold text-amber-400 ring-2 ring-amber-400/20">
                  {initials(user.name)}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-bold text-zinc-900">{user.name}</p>
                  <p className="truncate text-sm text-zinc-500">{user.email}</p>
                </div>
              </div>

              <div className="mt-5">
                <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                  Perfis vinculados
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {roles.length > 0 ? (
                    roles.map((role) => (
                      <Badge key={role.id} variant="secondary">
                        {role.name}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-sm text-zinc-500">Nenhum perfil</span>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t border-zinc-200/80 pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
              <div className="flex items-center justify-between gap-4 text-sm">
                <span className="text-zinc-500">Permissões efetivas</span>
                <span className="sv-stencil font-bold text-zinc-900">
                  {permissions.length}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 text-sm">
                <span className="text-zinc-500">Último login</span>
                <span className="sv-stencil text-right text-xs font-semibold text-zinc-800">
                  {formatDateTime(user.lastLoginAt)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 text-sm">
                <span className="text-zinc-500">Conta criada em</span>
                <span className="sv-stencil text-right text-xs font-semibold text-zinc-800">
                  {formatDateTime(user.createdAt)}
                </span>
              </div>
              <p className="rounded-xl border border-zinc-200/70 bg-[#faf9f6] p-3 text-xs leading-5 text-zinc-500">
                Sessão protegida com access token em memória e refresh token em
                cookie HttpOnly.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
