import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { CrmLead, CrmOptionsResponse } from '@portalone/shared';
import { CalendarClock, Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { getErrorMessage } from '@/lib/format';
import { isoFromDateTimeInput } from '@/lib/masks';
import { createCrmLead } from '@/lib/resources';

type NewLeadDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: CrmOptionsResponse;
  currentUserId: string;
  onCreated: (lead: CrmLead) => void;
};

export function NewLeadDialog({
  open,
  onOpenChange,
  options,
  currentUserId,
  onCreated,
}: NewLeadDialogProps) {
  const [eventName, setEventName] = useState('');
  const [ownerUserId, setOwnerUserId] = useState('');
  const [stageId, setStageId] = useState('');
  const [leadSourceId, setLeadSourceId] = useState('');
  const [eventTypeId, setEventTypeId] = useState('');
  const [expectedEventAt, setExpectedEventAt] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const initialStages = useMemo(
    () =>
      options.stages
        .filter((stage) => stage.isActive && stage.stageKind !== 'LOST')
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [options.stages],
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    setEventName('');
    setOwnerUserId(
      options.owners.some((owner) => owner.id === currentUserId)
        ? currentUserId
        : (options.owners[0]?.id ?? ''),
    );
    setStageId(initialStages[0]?.id ?? '');
    setLeadSourceId('');
    setEventTypeId('');
    setExpectedEventAt('');
    setNotes('');
    setError(null);
    setSubmitting(false);
  }, [open, options.owners, initialStages, currentUserId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!ownerUserId) {
      setError('Selecione o produtor responsável.');
      return;
    }

    setSubmitting(true);

    try {
      const lead = await createCrmLead({
        stageId: stageId || undefined,
        ownerUserId,
        eventName: eventName.trim(),
        leadSourceId: leadSourceId || null,
        eventTypeId: eventTypeId || null,
        agencyPersonId: null,
        clientPersonId: null,
        clientPendingViaAgency: false,
        contractPartyType: null,
        venueId: null,
        expectedEventAt: isoFromDateTimeInput(expectedEventAt),
        eventDurationMinutes: null,
        notes: notes.trim() || null,
        eventLineIds: [],
      });

      onCreated(lead);
      onOpenChange(false);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] max-w-xl gap-0 overflow-hidden p-0">
        <DialogHeader className="mx-0 mt-0 px-5 py-4 sm:px-6">
          <DialogTitle>Novo Lead</DialogTitle>
          <DialogDescription>
            Crie a oportunidade e siga para o detalhe para anexar documentos e
            completar o cadastro.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="crm-new-event">Nome do evento *</Label>
              <Input
                id="crm-new-event"
                value={eventName}
                onChange={(event) => setEventName(event.target.value)}
                placeholder="Ex.: Convenção anual da empresa"
                minLength={2}
                required
                autoFocus
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="crm-new-owner">Produtor responsável *</Label>
                <Select
                  id="crm-new-owner"
                  value={ownerUserId}
                  onChange={(event) => setOwnerUserId(event.target.value)}
                  required
                >
                  <option value="">Selecione</option>
                  {options.owners.map((owner) => (
                    <option key={owner.id} value={owner.id}>
                      {owner.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="crm-new-stage">Etapa inicial</Label>
                <Select
                  id="crm-new-stage"
                  value={stageId}
                  onChange={(event) => setStageId(event.target.value)}
                >
                  {initialStages.map((stage) => (
                    <option key={stage.id} value={stage.id}>
                      {stage.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="crm-new-source">Origem</Label>
                <Select
                  id="crm-new-source"
                  value={leadSourceId}
                  onChange={(event) => setLeadSourceId(event.target.value)}
                >
                  <option value="">Não informada</option>
                  {options.leadSources
                    .filter((source) => source.isActive)
                    .map((source) => (
                      <option key={source.id} value={source.id}>
                        {source.name}
                      </option>
                    ))}
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="crm-new-type">Tipo de evento</Label>
                <Select
                  id="crm-new-type"
                  value={eventTypeId}
                  onChange={(event) => setEventTypeId(event.target.value)}
                >
                  <option value="">Não informado</option>
                  {options.eventTypes
                    .filter((eventType) => eventType.isActive)
                    .map((eventType) => (
                      <option key={eventType.id} value={eventType.id}>
                        {eventType.name}
                      </option>
                    ))}
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="crm-new-date" className="flex items-center gap-2">
                <CalendarClock className="size-4 text-muted-foreground" />
                Data e hora prevista
              </Label>
              <Input
                id="crm-new-date"
                type="datetime-local"
                value={expectedEventAt}
                onChange={(event) => setExpectedEventAt(event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="crm-new-notes">Observações</Label>
              <Textarea
                id="crm-new-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={3}
                maxLength={5000}
                placeholder="Contexto comercial, contatos, preferências..."
              />
            </div>
          </div>

          <DialogFooter className="mx-0 mb-0 border-t px-5 py-4 sm:px-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              {submitting ? 'Criando...' : 'Criar Lead'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
