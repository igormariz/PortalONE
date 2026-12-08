import type { LucideIcon } from 'lucide-react';
import {
  CalendarCheck,
  KeyRound,
  Kanban,
  Landmark,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  ScrollText,
  Settings2,
  Truck,
  Users,
  UsersRound,
  Warehouse,
  X,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useState, type ReactNode } from 'react';
import { useAuth } from '@/auth/auth-context';
import { ChangePasswordDialog } from '@/components/layout/change-password-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { initials } from '@/lib/format';

type NavItem = {
  label: string;
  to: string;
  icon: LucideIcon;
  permission?: string;
  permissions?: string[];
  end?: boolean;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Operação',
    items: [
      { label: 'Dashboard', to: '/', icon: LayoutDashboard, end: true },
      {
        label: 'CRM / Pipeline',
        to: '/crm',
        icon: Kanban,
        permissions: ['crm:read', 'crm:manage', 'crm:view_all'],
      },
      {
        label: 'Eventos',
        to: '/eventos',
        icon: CalendarCheck,
        permissions: ['events:read', 'events:manage'],
      },
      {
        label: 'Armazém',
        to: '/armazem',
        icon: Warehouse,
        permissions: ['equipment:read', 'equipment:manage'],
      },
      {
        label: 'Logística',
        to: '/logistica',
        icon: Truck,
        permissions: ['logistics:read', 'logistics:manage'],
      },
      {
        label: 'Adm/Financeiro',
        to: '/adm-financeiro',
        icon: Landmark,
        permissions: [
          'contracts:read',
          'contracts:manage',
          'contracts:view_all',
        ],
      },
      { label: 'Pessoas', to: '/pessoas', icon: UsersRound, permission: 'people:read' },
      { label: 'Locais', to: '/locais', icon: MapPin, permission: 'venues:read' },
    ],
  },
  {
    label: 'Administração',
    items: [
      {
        label: 'Usuários',
        to: '/usuarios',
        icon: Users,
        permissions: ['users:read', 'roles:read'],
      },
      {
        label: 'Configurações',
        to: '/configuracoes',
        icon: Settings2,
        permission: 'settings:read',
      },
      { label: 'Auditoria', to: '/auditoria', icon: ScrollText, permission: 'audit:read' },
    ],
  },
];

const PAGE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/crm': 'CRM / Pipeline',
  '/eventos': 'Eventos',
  '/armazem': 'Armazém',
  '/logistica': 'Logística',
  '/adm-financeiro': 'Adm/Financeiro',
  '/contratos': 'Contratos',
  '/modelos-contrato': 'Modelos de Contrato',
  '/pessoas': 'Pessoas',
  '/locais': 'Locais de eventos',
  '/usuarios': 'Usuários',
  '/configuracoes': 'Configurações',
  '/auditoria': 'Auditoria',
};

function SidebarContent({
  onNavigate,
  footer,
}: {
  onNavigate?: () => void;
  footer?: ReactNode;
}) {
  const { hasPermission } = useAuth();
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (item.permissions) {
        return item.permissions.some((permission) => hasPermission(permission));
      }

      return !item.permission || hasPermission(item.permission);
    }),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-border/70 px-5">
        <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-sm">
          P1
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-tight">PortalONE</p>
          <p className="text-xs text-muted-foreground">Gestão empresarial</p>
        </div>
      </div>

      <nav className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 py-5">
        {visibleGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              {group.label}
            </p>
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )
                }
              >
                <item.icon className="size-4 shrink-0" />
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      {footer}
    </div>
  );
}

function MobileAccountActions({
  onChangePassword,
  onLogout,
  loggingOut,
}: {
  onChangePassword: () => void;
  onLogout: () => void;
  loggingOut: boolean;
}) {
  const { user, roles } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <div className="shrink-0 space-y-3 border-t border-border/70 bg-muted/20 p-4">
      <div className="flex items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
          {initials(user.name)}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {roles.length > 0 ? roles.map((role) => role.name).join(' · ') : 'Sem perfil'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onChangePassword}>
          <KeyRound className="size-4" />
          Senha
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onLogout}
          disabled={loggingOut}
        >
          <LogOut className="size-4" />
          {loggingOut ? 'Saindo...' : 'Sair'}
        </Button>
      </div>
    </div>
  );
}

export function AppLayout() {
  const { user, roles, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const searchTab = new URLSearchParams(location.search).get('tab');
  const pageTitle =
    location.pathname === '/adm-financeiro' && searchTab === 'modelos'
      ? 'Modelos de contrato'
      : location.pathname === '/adm-financeiro' && searchTab === 'contratos'
        ? 'Contratos'
        : location.pathname === '/crm' && searchTab === 'modelos'
          ? 'Modelos de contrato'
          : location.pathname === '/crm' && searchTab === 'contratos'
            ? 'Contratos'
            : location.pathname === '/usuarios' && searchTab === 'perfis'
              ? 'Perfis e permissões'
              : location.pathname.startsWith('/eventos')
                ? 'Eventos'
                : location.pathname.startsWith('/armazem')
                  ? 'Armazém'
                  : location.pathname.startsWith('/logistica')
                    ? 'Logística'
                    : location.pathname.startsWith('/modelos-contrato')
                ? 'Modelos de Contrato'
                : location.pathname.startsWith('/contratos')
                  ? 'Contratos'
                  : (PAGE_TITLES[location.pathname] ?? 'PortalONE');

  async function handleLogout() {
    setLoggingOut(true);
    await logout().catch(() => undefined);
    navigate('/login', { replace: true });
  }

  function openPasswordDialog() {
    setMobileOpen(false);
    setPasswordOpen(true);
  }

  if (!user) {
    return null;
  }

  return (
    <div className="flex h-dvh max-w-full overflow-hidden bg-muted/20">
      <aside className="hidden h-dvh w-64 shrink-0 border-r border-border/70 bg-card lg:flex lg:flex-col">
        <SidebarContent />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="z-20 shrink-0 border-b border-border/70 bg-background/90 backdrop-blur-md">
          <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-6 lg:h-16">
            <div className="flex min-w-0 items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Abrir menu"
              >
                <Menu className="size-5" />
              </Button>

              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground lg:hidden">
                P1
              </div>

              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{pageTitle}</p>
                <p className="hidden text-xs text-muted-foreground sm:block">
                  Painel administrativo
                </p>
              </div>
            </div>

            <div className="hidden items-center gap-2 lg:flex lg:gap-3">
              <div className="flex items-center gap-3 border-r border-border/70 pr-3">
                <div className="flex size-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {initials(user.name)}
                </div>
                <div className="max-w-48 leading-tight">
                  <p className="truncate text-sm font-medium">{user.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {roles.length > 0
                      ? roles.map((role) => role.name).join(' · ')
                      : 'Sem perfil'}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPasswordOpen(true)}
              >
                <KeyRound className="size-4" />
                Trocar senha
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
              >
                <LogOut className="size-4" />
                {loggingOut ? 'Saindo...' : 'Sair'}
              </Button>
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex size-11 items-center justify-center rounded-full lg:hidden"
              aria-label="Abrir conta e navegação"
            >
              <span className="flex size-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                {initials(user.name)}
              </span>
            </button>
          </div>
        </header>

        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="mx-auto w-full max-w-7xl p-3 sm:p-6 lg:p-8">
            <Outlet />
          </div>
        </main>
      </div>

      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogContent
          showCloseButton={false}
          className="top-0 left-0 h-svh max-h-svh w-80 max-w-[88vw] translate-x-0 translate-y-0 rounded-none border-y-0 border-l-0 p-0 sm:max-h-svh"
        >
          <DialogTitle className="sr-only">Navegação e conta</DialogTitle>
          <div className="relative flex min-h-0 flex-1 flex-col">
            <div className="absolute top-3 right-2 z-20">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileOpen(false)}
                aria-label="Fechar menu"
              >
                <X className="size-4" />
              </Button>
            </div>

            <SidebarContent
              onNavigate={() => setMobileOpen(false)}
              footer={
                <MobileAccountActions
                  onChangePassword={openPasswordDialog}
                  onLogout={() => void handleLogout()}
                  loggingOut={loggingOut}
                />
              }
            />
          </div>
        </DialogContent>
      </Dialog>

      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
    </div>
  );
}
