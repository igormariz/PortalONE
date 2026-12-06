import type { ReactNode } from 'react';
import { ShieldX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/ui/button';

export function AccessDenied() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="max-w-md text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-border bg-muted/60 text-muted-foreground">
          <ShieldX className="size-5" />
        </div>
        <h1 className="mt-4 text-xl font-semibold">Acesso não autorizado</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Seu perfil não possui a permissão necessária para acessar esta área. Se precisar
          deste acesso, solicite a um administrador.
        </p>
        <Button asChild className="mt-6" variant="outline">
          <Link to="/">Voltar ao dashboard</Link>
        </Button>
      </div>
    </div>
  );
}

export function RequirePermission({
  permission,
  anyOf,
  children,
}: {
  permission?: string;
  anyOf?: string[];
  children: ReactNode;
}) {
  const { hasPermission } = useAuth();
  const allowed =
    (permission ? hasPermission(permission) : false) ||
    (anyOf?.some((code) => hasPermission(code)) ?? false);

  return allowed ? children : <AccessDenied />;
}
