import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, ShieldAlert, Trash2 } from 'lucide-react';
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
import { useValidationAlert } from '@/components/ui/floating-alert';
import { getErrorMessage } from '@/lib/format';

export type ConfirmDeleteDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entityLabel: string;
  itemName: string;
  itemCode?: string | null;
  itemDetails?: string | null;
  warningText?: string;
  onConfirm: () => Promise<void>;
};

/**
 * Reusable Studio Glow confirmation dialog for permanent record deletions
 * governed by `records:delete`. Displays API 409/403 conflicts in the global
 * 5-second floating ValidationAlertProvider.
 */
export function ConfirmDeleteDialog({
  open,
  onOpenChange,
  entityLabel,
  itemName,
  itemCode,
  itemDetails,
  warningText,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  const { showValidationAlert } = useValidationAlert();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setSubmitting(false);
    }
  }, [open]);

  async function handleConfirm() {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (caughtError) {
      const message = getErrorMessage(caughtError);
      showValidationAlert({
        title: `Não foi possível excluir ${entityLabel}`,
        messages: [message],
        tone: 'error',
      });
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        className="max-w-lg"
        data-confirm-delete-dialog="true"
      >
        <DialogHeader>
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-red-200/80 bg-red-50 text-red-600 shadow-xs">
              <AlertTriangle className="size-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle>Excluir {entityLabel}</DialogTitle>
              <DialogDescription>
                Confirme a exclusão permanente deste registro do PortalONE.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-4">
            <p className="sv-stencil text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Registro selecionado
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {itemCode ? (
                <span className="inline-flex items-center rounded-lg border border-zinc-200 bg-white px-2 py-0.5 font-mono text-xs font-semibold text-zinc-800">
                  {itemCode}
                </span>
              ) : null}
              <p className="break-words text-sm font-bold text-zinc-950">
                {itemName}
              </p>
            </div>
            {itemDetails ? (
              <p className="mt-1 text-xs text-zinc-600">{itemDetails}</p>
            ) : null}
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl border border-red-200/80 bg-red-50/75 p-3.5 text-xs leading-5 text-red-800">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-red-600" />
            <p>
              {warningText ??
                'Esta ação é permanente e não pode ser desfeita. A exclusão e o snapshot do registro serão gravados na Auditoria do sistema.'}
            </p>
          </div>
        </DialogBody>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleConfirm()}
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Trash2 className="size-4" />
            )}
            {submitting ? 'Excluindo...' : 'Excluir permanentemente'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
