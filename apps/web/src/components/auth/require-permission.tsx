import type { ReactNode } from 'react';
import { ShieldX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePermission } from '@/auth/use-permission';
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
  children,
}: {
  permission: string;
  children: ReactNode;
}) {
  const allowed = usePermission(permission);
  return allowed ? children : <AccessDenied />;
}
