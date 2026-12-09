import {
  ArrowUpRight,
  Kanban,
  MapPin,
  ScrollText,
  Settings2,
  ShieldCheck,
  Users,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { CrmDashboardSection } from '@/components/dashboard/crm-dashboard-section';
import { Badge } from '@/components/ui/badge';
import { StudioPageHeader } from '@/components/ui/studio-primitives';
import { formatDateTime, initials } from '@/lib/format';

const QUICK_LINKS = [
  {
    permission: 'crm:read',
    to: '/crm',
    title: 'CRM / Pipeline',
    description: 'Retome seus leads, tarefas e negociações em andamento.',
    icon: Kanban,
  },
  {
    permission: 'people:read',
    to: '/pessoas',
    title: 'Pessoas',
    description: 'Clientes, assessorias, fornecedores e MEIs em um só cadastro.',
    icon: UsersRound,
  },
  {
    permission: 'venues:read',
    to: '/locais',
    title: 'Locais',
    description: 'Espaços e endereços oficiais usados nos eventos.',
    icon: MapPin,
  },
  {
    permission: 'users:read',
    to: '/usuarios',
    title: 'Usuários',
    description: 'Gerencie acessos, status e perfis da equipe.',
    icon: Users,
  },
  {
    permission: 'roles:read',
    to: '/usuarios?tab=perfis',
    title: 'Perfis e permissões',
    description: 'Defina exatamente o que cada perfil pode acessar.',
    icon: ShieldCheck,
  },
  {
    permission: 'settings:read',
    to: '/configuracoes',
    title: 'Configurações',
    description: 'Classificações de pessoas e tipos de locais.',
    icon: Settings2,
  },
  {
    permission: 'audit:read',
    to: '/auditoria',
    title: 'Auditoria',
    description: 'Acompanhe logins, mudanças e ações administrativas.',
    icon: ScrollText,
  },
];

export function DashboardPage() {
  const { user, roles, permissions, hasPermission } = useAuth();
  const allowedQuickLinks = QUICK_LINKS.filter(({ permission }) =>
    hasPermission(permission),
  );
  const hasAnyCrmPerm = ['crm:read', 'crm:manage', 'crm:view_all'].some(
    (permission) => hasPermission(permission),
  );

  if (!user) {
    return null;
  }

  return (
    <div className="min-w-0 space-y-8">
      <div className="space-y-4">
        <StudioPageHeader
          eyebrow="VISÃO GERAL"
          title={`Olá, ${user.name.split(' ')[0]}.`}
          subtitle="Seu painel reúne a performance comercial e os atalhos do seu perfil em um só lugar."
          actions={
            <nav
              aria-label="Seções do dashboard"
              className="flex flex-wrap items-center gap-2 text-xs font-semibold"
            >
              {hasAnyCrmPerm ? (
                <a
                  href="#comercial-crm"
                  className="inline-flex min-h-10 items-center rounded-full border border-amber-300/80 bg-amber-50/80 px-3.5 text-amber-950 transition-colors hover:bg-amber-100/80"
                >
                  Comercial & CRM
                </a>
              ) : (
                <a
                  href="#acesso-rapido"
                  className="inline-flex min-h-10 items-center rounded-full border border-amber-300/80 bg-amber-50/80 px-3.5 text-amber-950 transition-colors hover:bg-amber-100/80"
                >
                  Acesso rápido
                </a>
              )}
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

      {hasAnyCrmPerm ? (
        <CrmDashboardSection />
      ) : (
        <section id="acesso-rapido" className="scroll-mt-24 space-y-3">
          <div className="sv-surface sv-spotlight-cone rounded-3xl p-5 sm:p-6">
            <p className="sv-eyebrow">Seu acesso</p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-zinc-900">
              Escolha um módulo para começar
            </h2>
            <p className="mt-2 text-sm leading-6 text-zinc-600">
              Seu perfil não possui acesso ao CRM. Os atalhos abaixo refletem apenas
              os módulos liberados para você.
            </p>

            {allowedQuickLinks.length > 0 ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {allowedQuickLinks.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="sv-surface-interactive group min-w-0 rounded-2xl bg-[#faf9f6] p-4 hover:-translate-y-0.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-200/80 bg-amber-50 text-amber-700 transition-colors group-hover:bg-amber-100">
                        <item.icon className="size-4" />
                      </div>
                      <ArrowUpRight className="size-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-amber-700" />
                    </div>
                    <p className="mt-4 text-sm font-bold text-zinc-900">{item.title}</p>
                    <p className="mt-1 text-xs leading-5 text-zinc-600">
                      {item.description}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-5 rounded-2xl border border-dashed border-zinc-300 bg-[#faf9f6] p-4 text-sm text-zinc-600">
                Nenhum módulo operacional está liberado para o seu perfil. Fale com
                um administrador para solicitar acesso.
              </p>
            )}
          </div>
        </section>
      )}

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
