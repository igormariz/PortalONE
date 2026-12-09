import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { changePassword } from '@/lib/resources';
import { getErrorMessage } from '@/lib/format';
import { collectFormIssues } from '@/lib/form-validation';
import { useFormValidation } from '@/hooks/use-form-validation';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type ChangePasswordDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ChangePasswordDialog({ open, onOpenChange }: ChangePasswordDialogProps) {
  const validation = useFormValidation();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setError(null);
      setSuccess(false);
      setSubmitting(false);
    }
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const custom = [
      ...(newPassword && confirmPassword && newPassword !== confirmPassword
        ? [
            {
              fieldId: 'confirm-password',
              message: 'A confirmação da nova senha não confere.',
            },
          ]
        : []),
    ];
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'current-password': 'Senha atual',
        'new-password': 'Nova senha',
        'confirm-password': 'Confirmação da nova senha',
      },
      custom,
    });

    if (validation.showIssues(issues, { form })) {
      return;
    }

    setError(null);
    setSuccess(false);
    setSubmitting(true);

    try {
      await changePassword(currentPassword, newPassword);
      setSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError, {
        form,
        fieldLabels: {
          currentPassword: 'Senha atual',
          newPassword: 'Nova senha',
        },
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
              <KeyRound className="size-4" />
            </span>
            Trocar senha
          </DialogTitle>
          <DialogDescription>
            As demais sessões abertas serão encerradas após a alteração.
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
          onSubmit={handleSubmit}
          noValidate
        >
          <DialogBody className="space-y-4">
            {success ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                Senha alterada com sucesso. Sua sessão atual continua ativa.
              </div>
            ) : null}

            {error ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {error}
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="current-password">Senha atual</Label>
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                required
                disabled={submitting}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-password">Nova senha</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                minLength={8}
                required
                disabled={submitting}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirmar nova senha</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                minLength={8}
                required
                disabled={submitting}
              />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              {success ? 'Fechar' : 'Cancelar'}
            </Button>
            <Button type="submit" disabled={submitting || success}>
              {submitting ? 'Salvando...' : 'Alterar senha'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
