import type { LucideIcon } from 'lucide-react';
import {
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  GraduationCap,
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
  Wrench,
  UsersRound,
  Warehouse,
  X,
} from 'lucide-react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState, type ReactNode } from 'react';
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

const CRM_ACCESS_PERMISSIONS = ['crm:read', 'crm:manage', 'crm:view_all'];
const EVENTS_ACCESS_PERMISSIONS = ['events:read', 'events:manage'];
const AGENDA_ACCESS_PERMISSIONS = [
  'events:read',
  'events:manage',
  'crm:read',
  'crm:manage',
  'crm:view_all',
  'settings:manage',
];

function isNavItemActive(
  item: NavItem,
  pathname: string,
  hasCrmAccess: boolean,
): boolean {
  if (item.to === '/crm' && hasCrmAccess) {
    const isEventsPage =
      pathname === '/eventos' || pathname.startsWith('/eventos/');
    if (isEventsPage) return true;
  }

  if (item.to === '/') return pathname === '/';
  if (item.end) return pathname === item.to;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Operação',
    items: [
      { label: 'Dashboard', to: '/', icon: LayoutDashboard, end: true },
      {
        label: 'Meus Eventos',
        to: '/meus-eventos',
        icon: CalendarDays,
      },
      {
        label: 'CRM / Pipeline',
        to: '/crm',
        icon: Kanban,
        permissions: ['crm:read', 'crm:manage', 'crm:view_all'],
      },
      {
        label: 'Agenda de Eventos',
        to: '/agenda-de-eventos',
        icon: CalendarRange,
        permissions: AGENDA_ACCESS_PERMISSIONS,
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
        label: 'Manutenção',
        to: '/manutencao',
        icon: Wrench,
        permissions: ['maintenance:read', 'maintenance:manage'],
      },
      {
        label: 'Logística',
        to: '/logistica',
        icon: Truck,
        permissions: ['logistics:read', 'logistics:manage'],
      },
      {
        label: 'Coordenador',
        to: '/coordenador',
        icon: ClipboardCheck,
        permissions: [
          'coordinator:read',
          'coordinator:manage',
          'coordinator:view_all',
        ],
      },
      {
        label: 'Adm/Financeiro',
        to: '/adm-financeiro',
        icon: Landmark,
        permissions: [
          'contracts:read',
          'contracts:manage',
          'contracts:view_all',
          'finance:read',
          'finance:manage',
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
  '/meus-eventos': 'Meus Eventos',
  '/agenda-de-eventos': 'Agenda de Eventos',
  '/crm': 'CRM / Pipeline',
  '/eventos': 'Eventos',
  '/armazem': 'Armazém',
  '/manutencao': 'Manutenção',
  '/logistica': 'Logística',
  '/coordenador': 'Coordenador',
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
  collapsed = false,
}: {
  onNavigate?: () => void;
  footer?: ReactNode;
  collapsed?: boolean;
}) {
  const { hasPermission } = useAuth();
  const location = useLocation();
  const hasCrmAccess = CRM_ACCESS_PERMISSIONS.some((permission) =>
    hasPermission(permission),
  );
  const hasEventsAccess = EVENTS_ACCESS_PERMISSIONS.some((permission) =>
    hasPermission(permission),
  );
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (item.to === '/eventos') {
        return hasEventsAccess && !hasCrmAccess;
      }
      if (item.permissions) {
        return item.permissions.some((permission) => hasPermission(permission));
      }

      return !item.permission || hasPermission(item.permission);
    }),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#fcfbf9]">
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-zinc-200/80',
          collapsed ? 'justify-center px-2' : 'gap-3 px-5',
        )}
      >
        <div className="sv-stencil flex size-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-xs font-bold text-amber-400 shadow-sm ring-1 ring-amber-400/30">
          P1
        </div>
        {!collapsed ? (
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-bold tracking-tight text-zinc-900">
              PortalONE
            </p>
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Gestão empresarial
            </p>
          </div>
        ) : null}
      </div>

      <nav
        className={cn(
          'min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain py-5',
          collapsed ? 'space-y-3 px-3' : 'space-y-5 px-3',
        )}
      >
        {visibleGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            {!collapsed ? (
              <p className="px-3 pb-1.5 font-mono text-[10px] font-semibold tracking-[0.16em] text-zinc-400 uppercase">
                {group.label}
              </p>
            ) : null}
            {group.items.map((item) => {
              const active = isNavItemActive(
                item,
                location.pathname,
                hasCrmAccess,
              );
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  data-nav-active={active ? 'true' : 'false'}
                  data-sidebar-collapsed={collapsed ? 'true' : 'false'}
                  className={cn(
                    'group flex min-h-11 items-center rounded-xl text-sm font-medium transition-all',
                    collapsed
                      ? 'justify-center px-0 py-2.5'
                      : 'gap-3 px-3 py-2.5',
                    active
                      ? 'bg-zinc-900 text-white shadow-sm ring-1 ring-zinc-900/10'
                      : 'text-zinc-600 hover:bg-[#efede7]/75 hover:text-zinc-900',
                  )}
                >
                  <item.icon
                    className={cn(
                      'size-4 shrink-0 transition-colors',
                      active
                        ? 'text-amber-400'
                        : 'text-zinc-400 group-hover:text-amber-600',
                    )}
                  />
                  {!collapsed ? (
                    <span className="min-w-0 flex-1 truncate">
                      {item.label}
                    </span>
                  ) : null}
                  {!collapsed && active ? (
                    <span className="size-1.5 shrink-0 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
                  ) : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {footer}
    </div>
  );
}

function SidebarUniversityLink({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <div
      data-sidebar-university-footer="true"
      className={cn(
        'shrink-0 border-t border-zinc-200/80 bg-[#faf9f6]',
        collapsed ? 'p-2' : 'p-3',
      )}
    >
      <Link
        to="/universidade-one"
        onClick={onNavigate}
        title={collapsed ? 'Universidade ONE' : undefined}
        aria-label={collapsed ? 'Universidade ONE' : undefined}
        data-university-link="true"
        data-sidebar-collapsed={collapsed ? 'true' : 'false'}
        className={cn(
          'group flex min-h-11 min-w-0 items-center rounded-2xl border border-amber-300/80 bg-gradient-to-br from-amber-50 via-white to-amber-50/80 text-amber-950 shadow-2xs transition-all hover:border-amber-400 hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none',
          collapsed ? 'justify-center px-0' : 'gap-3 px-3 py-2',
        )}
      >
        <span
          className={cn(
            'flex shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-amber-400 shadow-sm ring-1 ring-amber-400/35',
            collapsed ? 'size-10' : 'size-9',
          )}
        >
          <GraduationCap className="size-4.5" aria-hidden="true" />
        </span>
        {!collapsed ? (
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-bold tracking-tight">
              Universidade ONE
            </span>
            <span className="mt-0.5 block truncate font-mono text-[9px] font-semibold tracking-[0.12em] text-amber-800/80 uppercase">
              Manual e treinamentos
            </span>
          </span>
        ) : null}
        {!collapsed ? (
          <span className="size-1.5 shrink-0 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.75)]" />
        ) : null}
      </Link>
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
    <div className="shrink-0 space-y-3 border-t border-zinc-200/80 bg-[#faf9f6] p-4">
      <div className="flex items-center gap-3">
        <div className="sv-stencil flex size-10 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-xs font-bold text-amber-400 ring-2 ring-amber-400/25">
          {initials(user.name)}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-zinc-900">{user.name}</p>
          <p className="truncate text-xs text-zinc-500">
            {roles.length > 0 ? roles.map((role) => role.name).join(' · ') : 'Sem perfil'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onChangePassword}>
          <KeyRound className="size-4 text-amber-600" />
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
  const [agendaSidebarExpanded, setAgendaSidebarExpanded] = useState(false);
  const sidebarOverlayRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const isLogisticsRoute =
    location.pathname === '/logistica' ||
    location.pathname.startsWith('/logistica/');
  const isAgendaRoute = location.pathname === '/agenda-de-eventos';
  const isCoordinatorListRoute = location.pathname === '/coordenador';
  const isCompactSidebarRoute = isAgendaRoute || isLogisticsRoute;

  useEffect(() => {
    setAgendaSidebarExpanded(false);
  }, [location.pathname]);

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
                  : location.pathname.startsWith('/manutencao')
                    ? 'Manutenção'
                    : location.pathname.startsWith('/logistica')
                    ? 'Logística'
                    : location.pathname.startsWith('/coordenador')
                      ? 'Coordenador'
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
    <div className="flex h-dvh max-w-full overflow-hidden bg-[#f6f5f1]">
      {isCompactSidebarRoute ? (
        <div
          aria-hidden="true"
          data-agenda-sidebar-spacer="true"
          className="sv-no-print hidden h-dvh w-[68px] shrink-0 lg:block"
        />
      ) : null}
      <aside
        ref={sidebarOverlayRef}
        data-app-sidebar="true"
        data-agenda-sidebar-overlay={isCompactSidebarRoute ? 'true' : undefined}
        data-sidebar-expanded={isCompactSidebarRoute ? (agendaSidebarExpanded ? 'true' : 'false') : undefined}
        onMouseEnter={
          isCompactSidebarRoute ? () => setAgendaSidebarExpanded(true) : undefined
        }
        onMouseLeave={
          isCompactSidebarRoute
            ? () => {
                const activeElement = document.activeElement;
                if (
                  activeElement &&
                  sidebarOverlayRef.current?.contains(activeElement)
                ) {
                  return;
                }
                setAgendaSidebarExpanded(false);
              }
            : undefined
        }
        onFocusCapture={
          isCompactSidebarRoute ? () => setAgendaSidebarExpanded(true) : undefined
        }
        onBlurCapture={
          isCompactSidebarRoute
            ? (event) => {
                const nextTarget = event.relatedTarget as Node | null;
                if (
                  !nextTarget ||
                  !event.currentTarget.contains(nextTarget)
                ) {
                  setAgendaSidebarExpanded(false);
                }
              }
            : undefined
        }
        className={cn(
          'sv-no-print hidden h-dvh shrink-0 border-r border-zinc-200/80 bg-[#fcfbf9] lg:block',
          isCompactSidebarRoute
            ? cn(
                'fixed inset-y-0 left-0 z-40 overflow-hidden transition-[width,box-shadow] duration-200 ease-out',
                agendaSidebarExpanded
                  ? 'w-64 shadow-[14px_0_36px_-18px_rgba(24,24,27,0.45)]'
                  : 'w-[68px] shadow-none',
              )
            : 'relative w-64',
        )}
      >
        <SidebarContent
          collapsed={isCompactSidebarRoute && !agendaSidebarExpanded}
          footer={
            <SidebarUniversityLink
              collapsed={isCompactSidebarRoute && !agendaSidebarExpanded}
            />
          }
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sv-no-print z-20 shrink-0 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md">
          <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-6 lg:h-16">
            <div className="flex min-w-0 items-center gap-2.5">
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

              <div className="sv-stencil flex size-8 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-[11px] font-bold text-amber-400 lg:hidden">
                P1
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="hidden size-1.5 shrink-0 rounded-full bg-amber-500 sm:inline-block" />
                  <p className="truncate text-sm font-bold tracking-tight text-zinc-900">
                    {pageTitle}
                  </p>
                </div>
                <p className="hidden font-mono text-[10px] font-medium tracking-wider text-zinc-500 uppercase sm:block">
                  Painel administrativo
                </p>
              </div>
            </div>

            <div className="hidden items-center gap-2 lg:flex lg:gap-3">
              <div className="flex items-center gap-3 border-r border-zinc-200/80 pr-3">
                <div className="sv-stencil flex size-9 items-center justify-center rounded-full bg-zinc-900 text-xs font-bold text-amber-400 ring-2 ring-amber-400/20">
                  {initials(user.name)}
                </div>
                <div className="max-w-48 leading-tight">
                  <p className="truncate text-sm font-semibold text-zinc-900">
                    {user.name}
                  </p>
                  <p className="truncate text-xs text-zinc-500">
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
                <KeyRound className="size-4 text-amber-600" />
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
              <span className="sv-stencil flex size-9 items-center justify-center rounded-full bg-zinc-900 text-xs font-bold text-amber-400 ring-2 ring-amber-400/20">
                {initials(user.name)}
              </span>
            </button>
          </div>
        </header>

        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain">
          {isAgendaRoute ? (
            <div className="flex min-h-full w-full min-w-0 flex-col px-2 py-2">
              <Outlet />
            </div>
          ) : isCompactSidebarRoute ? (
            <div className="w-full min-w-0 px-3 py-3 sm:px-4 sm:py-4">
              <Outlet />
            </div>
          ) : isCoordinatorListRoute ? (
            <div className="w-full min-w-0 p-3 sm:p-5 lg:px-5 lg:py-5">
              <Outlet />
            </div>
          ) : (
            <div className="mx-auto w-full max-w-7xl p-3 sm:p-6 lg:p-8">
              <Outlet />
            </div>
          )}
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
                <div className="shrink-0">
                  <SidebarUniversityLink
                    onNavigate={() => setMobileOpen(false)}
                  />
                  <MobileAccountActions
                    onChangePassword={openPasswordDialog}
                    onLogout={() => void handleLogout()}
                    loggingOut={loggingOut}
                  />
                </div>
              }
            />
          </div>
        </DialogContent>
      </Dialog>

      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
    </div>
  );
}
