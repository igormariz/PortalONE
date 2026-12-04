import type { LucideIcon } from 'lucide-react';
import {
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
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
  end?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, end: true },
  { label: 'Usuários', to: '/usuarios', icon: Users, permission: 'users:read' },
  {
    label: 'Perfis e permissões',
    to: '/perfis',
    icon: ShieldCheck,
    permission: 'roles:read',
  },
  { label: 'Auditoria', to: '/auditoria', icon: ScrollText, permission: 'audit:read' },
];

const PAGE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/usuarios': 'Usuários',
  '/perfis': 'Perfis e permissões',
  '/auditoria': 'Auditoria',
};

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { hasPermission } = useAuth();
  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.permission || hasPermission(item.permission),
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-3 border-b border-border/70 px-5">
        <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-sm">
          P1
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-tight">PortalONE</p>
          <p className="text-xs text-muted-foreground">Gestão empresarial</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Navegação
        </p>
        {visibleItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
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
      </nav>

      <div className="border-t border-border/70 p-4">
        <p className="text-xs font-medium text-muted-foreground">PortalONE v0.1.0</p>
        <p className="mt-1 text-[11px] text-muted-foreground/70">
          Acesso protegido por RBAC
        </p>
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

  const pageTitle = PAGE_TITLES[location.pathname] ?? 'PortalONE';

  async function handleLogout() {
    setLoggingOut(true);
    await logout().catch(() => undefined);
    navigate('/login', { replace: true });
  }

  if (!user) {
    return null;
  }

  return (
    <div className="flex min-h-svh bg-muted/20">
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 border-r border-border/70 bg-card lg:flex lg:flex-col">
        <SidebarContent />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-border/70 bg-background/85 backdrop-blur-md">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Abrir menu"
              >
                <Menu className="size-5" />
              </Button>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{pageTitle}</p>
                <p className="hidden text-xs text-muted-foreground sm:block">
                  Painel administrativo
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div className="hidden items-center gap-3 border-r border-border/70 pr-3 md:flex">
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
                <span className="hidden sm:inline">Trocar senha</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
              >
                <LogOut className="size-4" />
                <span className="hidden sm:inline">
                  {loggingOut ? 'Saindo...' : 'Sair'}
                </span>
              </Button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-7xl">
            <Outlet />
          </div>
        </main>

        <footer className="border-t border-border/60 px-6 py-4 text-xs text-muted-foreground">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span>PortalONE · monorepo TypeScript</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 text-emerald-600" />
              Segurança aplicada no backend
            </span>
          </div>
        </footer>
      </div>

      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogContent
          showCloseButton={false}
          className="top-0 left-0 h-svh max-h-svh w-72 max-w-[85vw] translate-x-0 translate-y-0 gap-0 rounded-none border-y-0 border-l-0 p-0"
        >
          <DialogTitle className="sr-only">Navegação</DialogTitle>
          <div className="absolute top-4 right-3 z-10">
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
          <SidebarContent onNavigate={() => setMobileOpen(false)} />
        </DialogContent>
      </Dialog>

      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
    </div>
  );
}
