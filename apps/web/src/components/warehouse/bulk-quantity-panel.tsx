import { useEffect, useState, type FormEvent } from 'react';
import type { LogisticsDemand } from '@portalone/shared';
import { CheckCircle2, Loader2, PackageMinus, PackagePlus, Save } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useFormValidation } from '@/hooks/use-form-validation';
import { getErrorMessage } from '@/lib/format';
import { bulkCheckinDemand, bulkCheckoutDemand } from '@/lib/resources';
import { cn } from '@/lib/utils';
import { WarehouseModelImage } from './warehouse-common';

type Mode = 'CHECKOUT' | 'CHECKIN';

type CheckinValues = {
  checkedIn: string;
  damaged: string;
  notes: string;
};

export function BulkQuantityPanel({
  demands,
  mode,
  canManage,
  locked = false,
  lockedDemandIds = [],
  lockMessage,
  onSaved,
}: {
  demands: LogisticsDemand[];
  mode: Mode;
  canManage: boolean;
  locked?: boolean;
  lockedDemandIds?: string[];
  lockMessage?: string;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const [checkoutValues, setCheckoutValues] = useState<Record<string, string>>(
    {},
  );
  const [checkinValues, setCheckinValues] = useState<
    Record<string, CheckinValues>
  >({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const bulkDemands = demands.filter((demand) => !demand.trackByAsset);

  function isDemandLocked(demand: LogisticsDemand): boolean {
    return locked || lockedDemandIds.includes(demand.id);
  }

  useEffect(() => {
    const nextCheckout: Record<string, string> = {};
    const nextCheckin: Record<string, CheckinValues> = {};
    for (const demand of bulkDemands) {
      nextCheckout[demand.id] = String(
        demand.bulkCheckout?.checkedOutQuantity ?? 0,
      );
      nextCheckin[demand.id] = {
        checkedIn: String(demand.bulkCheckout?.checkedInQuantity ?? 0),
        damaged: String(demand.bulkCheckout?.damagedOrMissingQuantity ?? 0),
        notes: demand.bulkCheckout?.notes ?? '',
      };
    }
    setCheckoutValues(nextCheckout);
    setCheckinValues(nextCheckin);
    // Reset only when the demand set changes or the mode switches.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, demands.map((demand) => demand.id).join('|')]);

  if (bulkDemands.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border/70 p-4 text-sm text-muted-foreground">
        Nenhum item por quantidade nesta lista. Todos os itens são controlados
        por código individual.
      </div>
    );
  }

  async function saveCheckout(
    form: HTMLFormElement,
    demand: LogisticsDemand,
  ) {
    if (isDemandLocked(demand)) return;
    const value = Number(checkoutValues[demand.id] ?? 0);
    const returned =
      (demand.bulkCheckout?.checkedInQuantity ?? 0) +
      (demand.bulkCheckout?.damagedOrMissingQuantity ?? 0);
    const issues = [];
    if (!Number.isInteger(value) || value < 0) {
      issues.push({
        fieldId: `bulk-checkout-${demand.id}`,
        message: 'Informe uma quantidade inteira maior ou igual a zero.',
      });
    } else if (value > demand.quantity) {
      issues.push({
        fieldId: `bulk-checkout-${demand.id}`,
        message: `A saída não pode exceder ${demand.quantity} unidade(s).`,
      });
    } else if (value < returned) {
      issues.push({
        fieldId: `bulk-checkout-${demand.id}`,
        message: `A saída não pode ser menor que ${returned} unidade(s) já devolvida(s) ou avariada(s).`,
      });
    }
    if (validation.showIssues(issues, { form, title: 'Revise a saída' })) {
      return;
    }

    setBusy(`${demand.id}:checkout`);
    setError(null);
    try {
      await bulkCheckoutDemand(demand.id, {
        checkedOutQuantity: value,
        notes: demand.bulkCheckout?.notes ?? null,
      });
      onSaved(
        `${value} unidade(s) de ${demand.itemModelName ?? 'item'} registradas na saída.`,
      );
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar a saída',
      });
      if (!shown) setError(getErrorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function saveCheckin(
    form: HTMLFormElement,
    demand: LogisticsDemand,
  ) {
    if (isDemandLocked(demand)) return;
    const values = checkinValues[demand.id] ?? {
      checkedIn: '0',
      damaged: '0',
      notes: '',
    };
    const checkedIn = Number(values.checkedIn);
    const damaged = Number(values.damaged);
    const checkedOut = demand.bulkCheckout?.checkedOutQuantity ?? 0;
    const issues = [];
    if (!Number.isInteger(checkedIn) || checkedIn < 0) {
      issues.push({
        fieldId: `bulk-checkin-${demand.id}`,
        message: 'Informe os devolvidos como inteiro maior ou igual a zero.',
      });
    }
    if (!Number.isInteger(damaged) || damaged < 0) {
      issues.push({
        fieldId: `bulk-damaged-${demand.id}`,
        message: 'Informe os faltantes/avariados como inteiro maior ou igual a zero.',
      });
    }
    if (checkedIn + damaged > checkedOut) {
      issues.push({
        message: `A soma de devolvidos e avariados não pode exceder ${checkedOut} unidade(s).`,
      });
    }
    if (damaged > 0 && !values.notes.trim()) {
      issues.push({
        fieldId: `bulk-notes-${demand.id}`,
        message: 'Descreva a observação das unidades faltantes ou avariadas.',
      });
    }
    if (validation.showIssues(issues, { form, title: 'Revise o retorno' })) {
      return;
    }

    setBusy(`${demand.id}:checkin`);
    setError(null);
    try {
      await bulkCheckinDemand(demand.id, {
        checkedInQuantity: checkedIn,
        damagedOrMissingQuantity: damaged,
        notes: values.notes.trim() || null,
      });
      onSaved(
        `Retorno de ${demand.itemModelName ?? 'item'} registrado: ${checkedIn} devolvida(s), ${damaged} avariada(s).`,
      );
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o retorno',
      });
      if (!shown) setError(getErrorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  function handleQuickCheckout(demand: LogisticsDemand, form: HTMLFormElement) {
    if (isDemandLocked(demand)) return;
    setCheckoutValues((current) => ({
      ...current,
      [demand.id]: String(demand.quantity),
    }));
    const value = demand.quantity;
    const returned =
      (demand.bulkCheckout?.checkedInQuantity ?? 0) +
      (demand.bulkCheckout?.damagedOrMissingQuantity ?? 0);
    if (value < returned) return;
    setBusy(`${demand.id}:checkout`);
    setError(null);
    void bulkCheckoutDemand(demand.id, {
      checkedOutQuantity: value,
      notes: demand.bulkCheckout?.notes ?? null,
    })
      .then(() => {
        onSaved(
          `${value} unidade(s) de ${demand.itemModelName ?? 'item'} marcadas como saída total.`,
        );
      })
      .catch((caught) => {
        const shown = validation.showApiValidationError(caught, {
          form,
          title: 'Não foi possível salvar a saída',
        });
        if (!shown) setError(getErrorMessage(caught));
      })
      .finally(() => setBusy(null));
  }

  function handleQuickCheckin(demand: LogisticsDemand, form: HTMLFormElement) {
    if (isDemandLocked(demand)) return;
    const checkedOut = demand.bulkCheckout?.checkedOutQuantity ?? 0;
    setCheckinValues((current) => ({
      ...current,
      [demand.id]: {
        checkedIn: String(checkedOut),
        damaged: '0',
        notes: current[demand.id]?.notes ?? '',
      },
    }));
    setBusy(`${demand.id}:checkin`);
    setError(null);
    void bulkCheckinDemand(demand.id, {
      checkedInQuantity: checkedOut,
      damagedOrMissingQuantity: 0,
      notes: null,
    })
      .then(() => {
        onSaved(
          `Retorno total de ${demand.itemModelName ?? 'item'} registrado (${checkedOut} unidade(s)).`,
        );
      })
      .catch((caught) => {
        const shown = validation.showApiValidationError(caught, {
          form,
          title: 'Não foi possível salvar o retorno',
        });
        if (!shown) setError(getErrorMessage(caught));
      })
      .finally(() => setBusy(null));
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-border/70 bg-muted/10 p-3 text-xs text-muted-foreground">
        Itens por quantidade não geram códigos individuais. A conferência é
        feita por nome e quantidade e entra nos contadores da expedição.
      </div>
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}
      {bulkDemands.map((demand) => {
        const checkout = demand.bulkCheckout;
        const checkedOut = checkout?.checkedOutQuantity ?? 0;
        const returned = checkout?.checkedInQuantity ?? 0;
        const damaged = checkout?.damagedOrMissingQuantity ?? 0;
        const isCheckedOut = checkedOut > 0;
        const isReturned = checkedOut > 0 && returned + damaged >= checkedOut;
        const rowBusy = busy?.startsWith(demand.id);
        const demandLocked = isDemandLocked(demand);
        const lockTitle = demandLocked ? lockMessage : undefined;
        const values = checkinValues[demand.id] ?? {
          checkedIn: String(returned),
          damaged: String(damaged),
          notes: checkout?.notes ?? '',
        };

        return (
          <div
            key={demand.id}
            data-bulk-demand-id={demand.id}
            data-bulk-demand-locked={demandLocked ? 'true' : 'false'}
            className={cn(
              'min-w-0 rounded-xl border border-border/70 bg-card p-3',
              mode === 'CHECKIN' && isReturned && 'border-emerald-200',
              mode === 'CHECKOUT' && checkedOut >= demand.quantity && 'border-emerald-200',
            )}
          >
            <div className="flex min-w-0 items-start gap-3">
              <WarehouseModelImage
                path={demand.itemModelThumbPath}
                alt={demand.itemModelName ?? 'Item'}
                className="size-11 rounded-md"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="min-w-0 truncate text-sm font-medium">
                    {demand.itemModelName ?? 'Item'}
                  </p>
                  <Badge variant="warning">Por quantidade</Badge>
                  {demand.sourceBundleName ? (
                    <Badge variant="outline">
                      Kit de equipamentos: {demand.sourceBundleName}
                    </Badge>
                  ) : null}
                  {mode === 'CHECKOUT' && checkedOut > 0 ? (
                    <Badge variant={checkedOut >= demand.quantity ? 'success' : 'secondary'}>
                      {checkedOut}/{demand.quantity} retirados
                    </Badge>
                  ) : null}
                  {mode === 'CHECKIN' && isReturned ? (
                    <Badge variant="success">Conferido</Badge>
                  ) : null}
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {demand.categoryName ?? 'Sem categoria'} · Solicitado:{' '}
                  {demand.quantity} un.
                </p>
                {mode === 'CHECKIN' ? (
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Saíram {checkedOut} · Devolvidos {returned} · Faltantes/avariados{' '}
                    {damaged}
                  </p>
                ) : null}
              </div>
            </div>

            {canManage ? (
              mode === 'CHECKOUT' ? (
                <form
                  noValidate
                  className="mt-3 flex flex-wrap items-end gap-2 border-t border-border/60 pt-3"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    void saveCheckout(event.currentTarget, demand);
                  }}
                >
                  <div className="w-28 space-y-1">
                    <Label htmlFor={`bulk-checkout-${demand.id}`}>
                      Saída
                    </Label>
                    <Input
                      id={`bulk-checkout-${demand.id}`}
                      type="number"
                      min="0"
                      max={demand.quantity}
                      step="1"
                      inputMode="numeric"
                      value={checkoutValues[demand.id] ?? '0'}
                      disabled={demandLocked}
                      title={lockTitle}
                      onChange={(event) =>
                        setCheckoutValues((current) => ({
                          ...current,
                          [demand.id]: event.target.value,
                        }))
                      }
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    disabled={
                      rowBusy || demandLocked || checkedOut >= demand.quantity
                    }
                    title={lockTitle}
                    onClick={() =>
                      handleQuickCheckout(demand, eventTargetForm(demand.id))
                    }
                  >
                    <PackagePlus className="size-4" />
                    Marcar saída total ({demand.quantity}/{demand.quantity})
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    className="min-h-11"
                    disabled={rowBusy || demandLocked}
                    title={lockTitle}
                  >
                    {rowBusy ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    Salvar
                  </Button>
                </form>
              ) : (
                <form
                  noValidate
                  className="mt-3 space-y-3 border-t border-border/60 pt-3"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    void saveCheckin(event.currentTarget, demand);
                  }}
                >
                  {!isCheckedOut ? (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                      Registre a saída por quantidade antes de conferir o retorno.
                    </p>
                  ) : (
                    <>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor={`bulk-checkin-${demand.id}`}>
                            Devolvidos
                          </Label>
                          <Input
                            id={`bulk-checkin-${demand.id}`}
                            type="number"
                            min="0"
                            max={checkedOut}
                            step="1"
                            inputMode="numeric"
                            value={values.checkedIn}
                            disabled={demandLocked}
                            title={lockTitle}
                            onChange={(event) =>
                              setCheckinValues((current) => ({
                                ...current,
                                [demand.id]: {
                                  ...values,
                                  checkedIn: event.target.value,
                                },
                              }))
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`bulk-damaged-${demand.id}`}>
                            Faltantes / avariados
                          </Label>
                          <Input
                            id={`bulk-damaged-${demand.id}`}
                            type="number"
                            min="0"
                            max={checkedOut}
                            step="1"
                            inputMode="numeric"
                            value={values.damaged}
                            disabled={demandLocked}
                            title={lockTitle}
                            onChange={(event) =>
                              setCheckinValues((current) => ({
                                ...current,
                                [demand.id]: {
                                  ...values,
                                  damaged: event.target.value,
                                },
                              }))
                            }
                          />
                        </div>
                      </div>
                      {Number(values.damaged) > 0 ? (
                        <div className="space-y-1">
                          <Label htmlFor={`bulk-notes-${demand.id}`}>
                            Observação obrigatória *
                          </Label>
                          <Textarea
                            id={`bulk-notes-${demand.id}`}
                            rows={2}
                            value={values.notes}
                            disabled={demandLocked}
                            title={lockTitle}
                            onChange={(event) =>
                              setCheckinValues((current) => ({
                                ...current,
                                [demand.id]: {
                                  ...values,
                                  notes: event.target.value,
                                },
                              }))
                            }
                            placeholder="Descreva o que faltou ou foi avariado..."
                            maxLength={2000}
                          />
                        </div>
                      ) : null}
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-11"
                          disabled={rowBusy || demandLocked || isReturned}
                          title={lockTitle}
                          onClick={() =>
                            handleQuickCheckin(
                              demand,
                              eventTargetForm(demand.id),
                            )
                          }
                        >
                          <PackageMinus className="size-4" />
                          Marcar retorno total ({checkedOut}/{checkedOut})
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          className="min-h-11"
                          disabled={rowBusy || demandLocked}
                          title={lockTitle}
                        >
                          {rowBusy ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="size-4" />
                          )}
                          Confirmar retorno
                        </Button>
                      </div>
                    </>
                  )}
                </form>
              )
            ) : (
              <p className="mt-3 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                {mode === 'CHECKOUT'
                  ? `${checkedOut}/${demand.quantity} com saída registrada.`
                  : `${returned} devolvida(s) e ${damaged} avariada(s) de ${checkedOut}.`}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function eventTargetForm(demandId: string): HTMLFormElement {
  return (
    document.querySelector<HTMLFormElement>(
      `[data-bulk-demand-id="${demandId}"] form`,
    ) ?? document.createElement('form')
  );
}
