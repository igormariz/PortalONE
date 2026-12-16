import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Venue, VenueCreateRequest, VenueType } from '@portalone/shared';
import { ExternalLink, Loader2, MapPin, MapPinned } from 'lucide-react';
import { AddressFields, type AddressValue } from '@/components/locations/address-fields';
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
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { ApiError } from '@/lib/api';
import { getErrorMessage, sortByPtBrName } from '@/lib/format';
import {
  collectFormIssues,
  digitsOnly,
} from '@/lib/form-validation';
import { useFormValidation } from '@/hooks/use-form-validation';
import { createVenue, updateVenue } from '@/lib/resources';

const EMPTY_ADDRESS: AddressValue = {
  zipCode: '',
  street: '',
  number: '',
  complement: '',
  neighborhood: '',
  stateId: null,
  cityId: null,
};

type VenueFormState = {
  name: string;
  venueTypeId: string;
  isActive: boolean;
  isTravel: boolean;
  address: AddressValue;
  googleMapsUrl: string;
};

type VenueFormModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  venue: Venue | null;
  venueTypes: VenueType[];
  onSaved: (message: string, venue: Venue) => void;
};

function buildInitialState(venue: Venue | null): VenueFormState {
  if (!venue) {
    return {
      name: '',
      venueTypeId: '',
      isActive: true,
      isTravel: false,
      address: { ...EMPTY_ADDRESS },
      googleMapsUrl: '',
    };
  }

  return {
    name: venue.name,
    venueTypeId: venue.venueTypeId,
    isActive: venue.isActive,
    isTravel: venue.isTravel,
    address: {
      zipCode: venue.addressZipCode ?? '',
      street: venue.addressStreet,
      number: venue.addressNumber ?? '',
      complement: venue.addressComplement ?? '',
      neighborhood: venue.addressNeighborhood,
      stateId: venue.addressStateId,
      cityId: venue.addressCityId,
    },
    googleMapsUrl: venue.googleMapsUrl ?? '',
  };
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(value.trim());
}

export function VenueFormModal({
  open,
  onOpenChange,
  venue,
  venueTypes,
  onSaved,
}: VenueFormModalProps) {
  const validation = useFormValidation();
  const [form, setForm] = useState<VenueFormState>(() => buildInitialState(venue));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setForm(buildInitialState(venue));
    setError(null);
    setSubmitting(false);
  }, [open, venue]);

  const selectableTypes = useMemo(
    () =>
      sortByPtBrName(
        venueTypes.filter(
          (type) => type.isActive || type.id === form.venueTypeId,
        ),
      ),
    [venueTypes, form.venueTypeId],
  );

  function patch(patchValue: Partial<VenueFormState>) {
    setForm((current) => ({ ...current, ...patchValue }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const issues = collectFormIssues(formElement, {
      fieldLabels: {
        'venue-name': 'Nome do local',
        'venue-type': 'Tipo do local',
        'address-street': 'Rua',
        'address-neighborhood': 'Bairro',
        'venue-maps': 'Link do Google Maps',
      },
      custom: [
        ...(!form.address.stateId
          ? [
              {
                fieldId: 'address-state',
                message: 'Selecione o estado do local.',
              },
            ]
          : []),
        ...(!form.address.cityId
          ? [
              {
                fieldId: 'address-city',
                message: 'Selecione a cidade do local.',
              },
            ]
          : []),
        ...(form.address.zipCode.trim() &&
        digitsOnly(form.address.zipCode).length !== 8
          ? [
              {
                fieldId: 'address-zip',
                message: 'Informe um CEP válido com 8 dígitos.',
              },
            ]
          : []),
        ...(form.googleMapsUrl.trim() && !isHttpUrl(form.googleMapsUrl)
          ? [
              {
                fieldId: 'venue-maps',
                message:
                  'Informe um link válido começando com http:// ou https://.',
              },
            ]
          : []),
      ],
    });

    if (validation.showIssues(issues, { form: formElement })) {
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const payload: VenueCreateRequest = {
        name: form.name.trim(),
        venueTypeId: form.venueTypeId,
        isActive: form.isActive,
        isTravel: form.isTravel,
        addressZipCode: form.address.zipCode.trim() || null,
        addressStateId: form.address.stateId!,
        addressCityId: form.address.cityId!,
        addressStreet: form.address.street.trim(),
        addressNumber: form.address.number.trim() || null,
        addressNeighborhood: form.address.neighborhood.trim(),
        addressComplement: form.address.complement.trim() || null,
        googleMapsUrl: form.googleMapsUrl.trim() || null,
      };

      if (venue) {
        const saved = await updateVenue(venue.id, payload);
        onSaved('Local atualizado com sucesso.', saved);
      } else {
        const saved = await createVenue(payload);
        onSaved('Local cadastrado com sucesso.', saved);
      }

      onOpenChange(false);
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError, {
        form: formElement,
        fieldLabels: {
          name: 'Nome do local',
          venueTypeId: 'Tipo do local',
          addressStateId: 'Estado',
          addressCityId: 'Cidade',
          addressStreet: 'Rua',
          addressNeighborhood: 'Bairro',
          addressZipCode: 'CEP',
          googleMapsUrl: 'Link do Google Maps',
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

  const mapsUrlValid = isHttpUrl(form.googleMapsUrl);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[92dvh] max-w-2xl sm:h-auto">
        <DialogHeader>
          <DialogTitle>{venue ? 'Editar local' : 'Novo local'}</DialogTitle>
          <DialogDescription>
            Cadastre o espaço, a localização oficial e o link do Google Maps.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
          noValidate
        >
          <DialogBody className="space-y-6">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}

              <section className="space-y-4">
                <div className="flex items-start gap-3 border-b border-zinc-200/75 pb-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-amber-50 text-amber-700">
                    <MapPin className="size-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900">Dados do local</h3>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      Informações principais para uso em eventos e reservas.
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="venue-name">
                      Nome do local <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="venue-name"
                      value={form.name}
                      onChange={(event) => patch({ name: event.target.value })}
                      minLength={2}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="venue-type">
                      Tipo <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      id="venue-type"
                      value={form.venueTypeId}
                      onChange={(event) => patch({ venueTypeId: event.target.value })}
                      required
                    >
                      <option value="">Selecione o tipo</option>
                      {selectableTypes.map((type) => (
                        <option key={type.id} value={type.id}>
                          {type.name}
                          {!type.isActive ? ' (inativo)' : ''}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="flex items-center justify-between rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
                    <div>
                      <p className="text-sm font-medium">Local ativo</p>
                      <p className="text-xs text-muted-foreground">
                        Locais inativos não entram em novos eventos.
                      </p>
                    </div>
                    <Switch
                      checked={form.isActive}
                      onCheckedChange={(checked) => patch({ isActive: checked })}
                      aria-label="Local ativo"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/40 p-3 sm:col-span-2">
                    <div>
                      <p className="text-sm font-medium">Local de viagem</p>
                      <p className="text-xs text-muted-foreground">
                        Quando marcado, eventos neste local já iniciam marcados como viagem.
                      </p>
                    </div>
                    <Switch
                      checked={form.isTravel}
                      onCheckedChange={(checked) => patch({ isTravel: checked })}
                      aria-label="Local de viagem"
                    />
                  </div>
                </div>
              </section>

              <section>
                <AddressFields
                  value={form.address}
                  onChange={(addressPatch) =>
                    patch({ address: { ...form.address, ...addressPatch } })
                  }
                  required
                  legend="Endereço do local"
                />
              </section>

              <section className="space-y-4">
                <div className="flex items-start gap-3 border-b border-zinc-200/75 pb-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-amber-50 text-amber-700">
                    <MapPinned className="size-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900">Google Maps</h3>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      Link opcional para abrir a localização exata.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="venue-maps">Link do Google Maps</Label>
                  <div className="flex gap-2">
                    <Input
                      id="venue-maps"
                      value={form.googleMapsUrl}
                      onChange={(event) => patch({ googleMapsUrl: event.target.value })}
                      placeholder="https://maps.google.com/..."
                      inputMode="url"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="shrink-0"
                      disabled={!mapsUrlValid}
                      onClick={() =>
                        window.open(form.googleMapsUrl.trim(), '_blank', 'noopener,noreferrer')
                      }
                    >
                      <ExternalLink className="size-4" />
                      <span className="hidden sm:inline">Abrir</span>
                    </Button>
                  </div>
                  {form.googleMapsUrl && !mapsUrlValid ? (
                    <p className="text-xs text-amber-700">
                      Informe uma URL começando com http:// ou https://.
                    </p>
                  ) : null}
                </div>
              </section>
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
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              {submitting ? 'Salvando...' : venue ? 'Salvar alterações' : 'Cadastrar local'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
