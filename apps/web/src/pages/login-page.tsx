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
    <div className="relative min-h-svh overflow-hidden bg-[#f6f5f1]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 18% 12%, rgba(245, 158, 11, 0.14), transparent 40%), radial-gradient(circle at 86% 84%, rgba(245, 158, 11, 0.10), transparent 36%)',
        }}
      />
      <div className="relative mx-auto flex min-h-svh max-w-5xl items-center justify-center px-4 py-8 sm:px-6 sm:py-10">
        <div className="sv-surface grid w-full overflow-hidden rounded-3xl shadow-xl lg:grid-cols-[1.05fr_1fr]">
          <section className="relative hidden flex-col justify-between overflow-hidden bg-zinc-950 p-10 text-zinc-50 lg:flex">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 16% 12%, rgba(245, 158, 11, 0.24), transparent 44%), radial-gradient(circle at 88% 82%, rgba(245, 158, 11, 0.14), transparent 40%)',
              }}
            />
            <div className="relative">
              <div className="flex items-center gap-3">
                <div className="sv-stencil flex size-10 items-center justify-center rounded-xl bg-amber-500/15 text-sm font-bold text-amber-400 ring-1 ring-amber-400/35">
                  P1
                </div>
                <div>
                  <p className="text-sm font-bold tracking-tight text-white">PortalONE</p>
                  <p className="font-mono text-[10px] tracking-widest text-zinc-400 uppercase">
                    Gestão empresarial
                  </p>
                </div>
              </div>

              <div className="mt-14 flex items-center gap-2">
                <span className="size-2 rounded-full bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.9)]" />
                <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-amber-400 uppercase">
                  OPERAÇÃO INTEGRADA
                </p>
              </div>
              <h1 className="mt-3 max-w-sm text-3xl font-bold leading-tight tracking-tight text-white">
                Controle de acesso com a seriedade que a sua operação exige.
              </h1>
              <p className="mt-4 max-w-sm text-sm leading-6 text-zinc-400">
                Uma base segura para gerenciar pessoas, permissões e os próximos módulos
                do PortalONE.
              </p>

              <div className="mt-10 space-y-4">
                {FEATURES.map((feature) => (
                  <div
                    key={feature.title}
                    className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5"
                  >
                    <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-400/25">
                      <feature.icon className="size-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-white">{feature.title}</p>
                      <p className="mt-0.5 max-w-xs text-xs leading-5 text-zinc-400">
                        {feature.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <p className="relative mt-12 font-mono text-[11px] text-zinc-500">
              Acesso restrito · Sessões protegidas por cookies HttpOnly
            </p>
          </section>

          <section className="sv-spotlight-cone bg-white p-6 sm:p-10">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <div className="sv-stencil flex size-9 items-center justify-center rounded-xl bg-zinc-900 text-xs font-bold text-amber-400 ring-1 ring-amber-400/30">
                P1
              </div>
              <div className="leading-tight">
                <p className="text-sm font-bold text-zinc-900">PortalONE</p>
                <p className="font-mono text-[10px] tracking-wider text-zinc-500 uppercase">
                  Gestão empresarial
                </p>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.75)]" />
                <p className="sv-eyebrow">PortalONE</p>
              </div>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">
                Acesse sua conta
              </h2>
              <p className="mt-1.5 text-sm text-zinc-600">
                Entre com suas credenciais corporativas para continuar.
              </p>
            </div>

            {!apiConfig.ok ? (
              <div className="mt-5 rounded-2xl border border-amber-300/80 bg-amber-50 p-3.5 text-sm text-amber-900">
                {apiConfig.message}
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700"
              >
                {error}
              </div>
            ) : null}

            <form className="mt-7 space-y-5" onSubmit={handleSubmit} noValidate>
              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="voce@empresa.com"
                    autoComplete="email"
                    className="h-11 pl-10"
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
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Sua senha"
                    autoComplete="current-password"
                    className="h-11 px-10"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    disabled={submitting || !apiConfig.ok}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-amber-500/40 focus-visible:outline-none"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                className="h-11 w-full rounded-xl"
                disabled={submitting || !apiConfig.ok}
              >
                {submitting ? 'Entrando...' : 'Entrar'}
                {!submitting ? <ArrowRight className="size-4" /> : null}
              </Button>
            </form>

            <p className="mt-8 text-center text-xs leading-5 text-zinc-500">
              Problemas de acesso? Solicite suporte ao administrador do sistema.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
