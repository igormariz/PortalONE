import { useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { useFormValidation } from '@/hooks/use-form-validation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api';
import { apiConfig } from '@/lib/env';
import { getErrorMessage } from '@/lib/format';
import { collectFormIssues } from '@/lib/form-validation';

type LoginLocationState = {
  from?: {
    pathname?: string;
  };
};

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Acesso controlado',
    description: 'Permissões granulares por perfil, validadas no servidor.',
  },
  {
    icon: Users,
    title: 'Equipe organizada',
    description: 'Usuários, perfis e auditoria em um único lugar.',
  },
  {
    icon: Activity,
    title: 'Operação monitorada',
    description: 'Visibilidade do status da API e do banco em tempo real.',
  },
];

export function LoginPage() {
  const { login } = useAuth();
  const validation = useFormValidation();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const state = location.state as LoginLocationState | null;
  const redirectTo = state?.from?.pathname || '/';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        email: 'E-mail',
        password: 'Senha',
      },
    });

    if (validation.showIssues(issues, { form })) {
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      await login({ email, password });
      navigate(redirectTo, { replace: true });
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError, {
        form,
        fieldLabels: { email: 'E-mail', password: 'Senha' },
      });
      setError(
        validationShown
          ? null
          : caughtError instanceof ApiError
            ? caughtError.message
            : getErrorMessage(caughtError),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-svh overflow-hidden bg-background">
      <div aria-hidden className="app-grid pointer-events-none absolute inset-0 opacity-70" />
      <div className="relative mx-auto flex min-h-svh max-w-5xl items-center justify-center px-5 py-10">
        <div className="grid w-full overflow-hidden rounded-2xl border border-border/70 bg-card shadow-xl lg:grid-cols-[1.05fr_1fr]">
          <section className="relative hidden flex-col justify-between overflow-hidden bg-primary p-10 text-primary-foreground lg:flex">
            <div
              aria-hidden
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 20% 10%, rgba(255,255,255,0.32), transparent 42%), radial-gradient(circle at 90% 80%, rgba(255,255,255,0.18), transparent 38%)',
              }}
            />
            <div className="relative">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-white/12 text-sm font-semibold ring-1 ring-white/20">
                  P1
                </div>
                <div>
                  <p className="text-sm font-semibold tracking-tight">PortalONE</p>
                  <p className="text-xs text-primary-foreground/60">Gestão empresarial</p>
                </div>
              </div>

              <h1 className="mt-16 max-w-sm text-3xl font-semibold leading-tight tracking-tight">
                Controle de acesso com a seriedade que a sua operação exige.
              </h1>
              <p className="mt-4 max-w-sm text-sm leading-6 text-primary-foreground/65">
                Uma base segura para gerenciar pessoas, permissões e os próximos módulos
                do PortalONE.
              </p>

              <div className="mt-10 space-y-5">
                {FEATURES.map((feature) => (
                  <div key={feature.title} className="flex gap-3">
                    <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
                      <feature.icon className="size-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">{feature.title}</p>
                      <p className="mt-0.5 max-w-xs text-xs leading-5 text-primary-foreground/55">
                        {feature.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <p className="relative mt-12 text-[11px] text-primary-foreground/40">
              Acesso restrito · Sessões protegidas por cookies HttpOnly
            </p>
          </section>

          <section className="p-7 sm:p-10">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground">
                P1
              </div>
              <div className="leading-tight">
                <p className="text-sm font-semibold">PortalONE</p>
                <p className="text-xs text-muted-foreground">Gestão empresarial</p>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
                PortalONE
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight">Acesse sua conta</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Entre com suas credenciais corporativas para continuar.
              </p>
            </div>

            {!apiConfig.ok ? (
              <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                {apiConfig.message}
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </div>
            ) : null}

            <form className="mt-7 space-y-5" onSubmit={handleSubmit} noValidate>
              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="voce@empresa.com"
                    autoComplete="email"
                    className="h-11 pl-9"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                    disabled={submitting || !apiConfig.ok}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Senha</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Sua senha"
                    autoComplete="current-password"
                    className="h-11 px-9"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    disabled={submitting || !apiConfig.ok}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-sm p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                className="h-11 w-full"
                disabled={submitting || !apiConfig.ok}
              >
                {submitting ? 'Entrando...' : 'Entrar'}
                {!submitting ? <ArrowRight className="size-4" /> : null}
              </Button>
            </form>

            <p className="mt-8 text-center text-xs leading-5 text-muted-foreground">
              Problemas de acesso? Solicite suporte ao administrador do sistema.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
