import {
  ArrowUpRight,
  CheckCircle2,
  KeyRound,
  MapPin,
  ScrollText,
  Settings2,
  ShieldCheck,
  Users,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { Badge } from '@/components/ui/badge';
import { formatDateTime, initials } from '@/lib/format';

const QUICK_LINKS = [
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
    to: '/perfis',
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

  if (!user) {
    return null;
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
          Visão geral
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          Olá, {user.name.split(' ')[0]}.
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Acompanhe sua conta e os atalhos disponíveis para o seu perfil.
        </p>
      </div>

      <section className="rounded-xl border border-border/70 bg-card p-5 shadow-sm sm:p-6">
        <div className="flex items-start justify-between">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Sua conta
          </p>
          <Badge variant={user.isActive ? 'success' : 'muted'}>
            {user.isActive ? 'Ativa' : 'Inativa'}
          </Badge>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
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

            <div className="mt-5 flex items-start gap-2 rounded-lg border border-border/70 bg-muted/40 p-3 text-xs text-muted-foreground">
              <KeyRound className="mt-0.5 size-3.5 shrink-0" />
              Sua sessão usa access token em memória e refresh token em cookie HttpOnly.
            </div>
          </div>

          <div className="space-y-3 border-t border-border/70 pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Permissões efetivas</span>
              <span className="font-medium">{permissions.length}</span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Último login</span>
              <span className="text-right text-xs font-medium">
                {formatDateTime(user.lastLoginAt)}
              </span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Conta criada em</span>
              <span className="text-right text-xs font-medium">
                {formatDateTime(user.createdAt)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {allowedQuickLinks.length > 0 ? (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Acesso rápido</h2>
            <span className="text-xs text-muted-foreground">
              Filtrado pelas suas permissões
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {allowedQuickLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="group rounded-xl border border-border/70 bg-card p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-border hover:shadow-md"
              >
                <div className="flex items-start justify-between">
                  <div className="flex size-9 items-center justify-center rounded-lg border border-border/70 bg-muted/50 text-muted-foreground group-hover:text-foreground">
                    <item.icon className="size-4" />
                  </div>
                  <ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
                <p className="mt-4 text-sm font-semibold">{item.title}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {item.description}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="flex items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-4">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
        <div>
          <p className="text-sm font-medium text-emerald-900">Fundação segura em operação</p>
          <p className="mt-0.5 text-xs leading-5 text-emerald-800/75">
            Autenticação, sessões, RBAC e auditoria estão ativos. A autorização é sempre
            revalidada no backend, mesmo que o token ainda não tenha expirado.
          </p>
        </div>
      </section>
    </div>
  );
}
