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
    <div className="space-y-8">
      <header className="space-y-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Visão geral
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            Olá, {user.name.split(' ')[0]}.
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            Seu painel reúne a performance comercial e os atalhos do seu perfil em
            um só lugar.
          </p>
        </div>

        <nav
          aria-label="Seções do dashboard"
          className="flex flex-wrap gap-2 text-xs font-medium"
        >
          {hasAnyCrmPerm ? (
            <a
              href="#comercial-crm"
              className="inline-flex min-h-10 items-center rounded-full border border-border/70 bg-card px-3 text-muted-foreground transition-colors hover:border-border hover:text-foreground"
            >
              Comercial & CRM
            </a>
          ) : (
            <a
              href="#acesso-rapido"
              className="inline-flex min-h-10 items-center rounded-full border border-border/70 bg-card px-3 text-muted-foreground transition-colors hover:border-border hover:text-foreground"
            >
              Acesso rápido
            </a>
          )}
          <a
            href="#sua-conta"
            className="inline-flex min-h-10 items-center rounded-full border border-border/70 bg-card px-3 text-muted-foreground transition-colors hover:border-border hover:text-foreground"
          >
            Sua conta
          </a>
        </nav>
      </header>

      {hasAnyCrmPerm ? (
        <CrmDashboardSection />
      ) : (
        <section id="acesso-rapido" className="scroll-mt-24 space-y-3">
          <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm sm:p-6">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
              Seu acesso
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">
              Escolha um módulo para começar
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Seu perfil não possui acesso ao CRM. Os atalhos abaixo refletem apenas
              os módulos liberados para você.
            </p>

            {allowedQuickLinks.length > 0 ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {allowedQuickLinks.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="group min-w-0 rounded-xl border border-border/70 bg-background p-4 shadow-xs transition-all hover:-translate-y-0.5 hover:border-border hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/50 text-muted-foreground group-hover:text-foreground">
                        <item.icon className="size-4" />
                      </div>
                      <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </div>
                    <p className="mt-4 text-sm font-semibold">{item.title}</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      {item.description}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-5 rounded-lg border border-dashed border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground">
                Nenhum módulo operacional está liberado para o seu perfil. Fale com
                um administrador para solicitar acesso.
              </p>
            )}
          </div>
        </section>
      )}

      <section id="sua-conta" className="scroll-mt-24 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Sua conta</h2>
          <Badge variant={user.isActive ? 'success' : 'muted'}>
            {user.isActive ? 'Ativa' : 'Inativa'}
          </Badge>
        </div>

        <div className="rounded-xl border border-border/70 bg-card p-5 shadow-sm sm:p-6">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                  {initials(user.name)}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{user.name}</p>
                  <p className="truncate text-sm text-muted-foreground">{user.email}</p>
                </div>
              </div>

              <div className="mt-5">
                <p className="text-xs text-muted-foreground">Perfis vinculados</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {roles.length > 0 ? (
                    roles.map((role) => (
                      <Badge key={role.id} variant="secondary">
                        {role.name}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-sm text-muted-foreground">Nenhum perfil</span>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t border-border/70 pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
              <div className="flex items-center justify-between gap-4 text-sm">
                <span className="text-muted-foreground">Permissões efetivas</span>
                <span className="font-medium">{permissions.length}</span>
              </div>
              <div className="flex items-center justify-between gap-4 text-sm">
                <span className="text-muted-foreground">Último login</span>
                <span className="text-right text-xs font-medium">
                  {formatDateTime(user.lastLoginAt)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 text-sm">
                <span className="text-muted-foreground">Conta criada em</span>
                <span className="text-right text-xs font-medium">
                  {formatDateTime(user.createdAt)}
                </span>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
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
