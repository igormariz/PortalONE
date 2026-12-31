import { useEffect, useState, type FormEvent } from 'react';
import {
  COMPANY_UNIT_TYPE_LABELS,
  type CompanyUnitType,
  type WarehouseContactUser,
  type WarehouseLocation,
  type WarehouseLocationCreateRequest,
} from '@portalone/shared';
import { Loader2, Save, UserRoundPlus, X } from 'lucide-react';
import {
  AddressFields,
  type AddressValue,
} from '@/components/locations/address-fields';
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
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues, digitsOnly } from '@/lib/form-validation';
import { getErrorMessage } from '@/lib/format';
import {
  createWarehouse,
  listWarehouseContactOptions,
  updateWarehouse,
} from '@/lib/resources';

const EMPTY_ADDRESS: AddressValue = {
  zipCode: '',
  street: '',
  number: '',
  complement: '',
  neighborhood: '',
  stateId: null,
  cityId: null,
};

type WarehouseFormState = {
  name: string;
  unitType: CompanyUnitType;
  cnpj: string;
  hasWarehouse: boolean;
  isCostCenter: boolean;
  costCenterCode: string;
  isActive: boolean;
  address: AddressValue;
  notes: string;
  contacts: WarehouseContactUser[];
};

function buildInitialState(warehouse: WarehouseLocation | null): WarehouseFormState {
  if (!warehouse) {
    return {
      name: '',
      unitType: 'FILIAL',
      cnpj: '',
      hasWarehouse: true,
      isCostCenter: false,
      costCenterCode: '',
      isActive: true,
      address: { ...EMPTY_ADDRESS },
      notes: '',
      contacts: [],
    };
  }

  return {
    name: warehouse.name,
    unitType: warehouse.unitType,
    cnpj: warehouse.cnpj ?? '',
    hasWarehouse: warehouse.hasWarehouse,
    isCostCenter: warehouse.isCostCenter,
    costCenterCode: warehouse.costCenterCode ?? '',
    isActive: warehouse.isActive,
    address: {
      zipCode: warehouse.zipCode ?? '',
      street: warehouse.street,
      number: warehouse.number ?? '',
      complement: warehouse.complement ?? '',
      neighborhood: warehouse.neighborhood,
      stateId: warehouse.stateId,
      cityId: warehouse.cityId,
    },
    notes: warehouse.notes ?? '',
    contacts: warehouse.contacts,
  };
}

export function WarehouseFormModal({
  open,
  onOpenChange,
  warehouse,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouse: WarehouseLocation | null;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const [form, setForm] = useState<WarehouseFormState>(() =>
    buildInitialState(warehouse),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm(buildInitialState(warehouse));
    setSubmitting(false);
    setError(null);
  }, [open, warehouse]);

  function patch(patchValue: Partial<WarehouseFormState>) {
    setForm((current) => ({ ...current, ...patchValue }));
  }

  function addContact(contact: WarehouseContactUser) {
    setForm((current) =>
      current.contacts.some((item) => item.id === contact.id)
        ? current
        : { ...current, contacts: [...current.contacts, contact] },
    );
  }

  function removeContact(contactId: string) {
    setForm((current) => ({
      ...current,
      contacts: current.contacts.filter((item) => item.id !== contactId),
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const issues = collectFormIssues(formElement, {
      fieldLabels: {
        'warehouse-name': 'Nome da unidade',
        'warehouse-address-street': 'Rua',
        'warehouse-address-neighborhood': 'Bairro',
      },
      custom: [
        ...(form.name.trim().length < 2
          ? [
              {
                fieldId: 'warehouse-name',
                message: 'Informe o nome da unidade.',
              },
            ]
          : []),
        ...(form.isCostCenter && !form.costCenterCode.trim()
          ? [
              {
                fieldId: 'warehouse-cost-center-code',
                message: 'Informe o código da central de custos.',
              },
            ]
          : []),
        ...(!form.address.stateId
          ? [
              {
                fieldId: 'warehouse-address-state',
                message: 'Selecione o estado do armazém.',
              },
            ]
          : []),
        ...(!form.address.cityId
          ? [
              {
                fieldId: 'warehouse-address-city',
                message: 'Selecione a cidade do armazém.',
              },
            ]
          : []),
        ...(form.address.zipCode.trim() &&
        digitsOnly(form.address.zipCode).length !== 8
          ? [
              {
                fieldId: 'warehouse-address-zip',
                message: 'Informe um CEP válido com 8 dígitos.',
              },
            ]
          : []),
      ],
    });

    if (validation.showIssues(issues, { form: formElement })) return;

    const payload: WarehouseLocationCreateRequest = {
      name: form.name.trim(),
      unitType: form.unitType,
      cnpj: form.cnpj.replace(/\D/g, '') || null,
      hasWarehouse: form.hasWarehouse,
      isCostCenter: form.isCostCenter,
      costCenterCode: form.costCenterCode.trim() || null,
      isActive: form.isActive,
      addressZipCode: form.address.zipCode.trim() || null,
      addressStateId: form.address.stateId!,
      addressCityId: form.address.cityId!,
      addressStreet: form.address.street.trim(),
      addressNumber: form.address.number.trim() || null,
      addressNeighborhood: form.address.neighborhood.trim(),
      addressComplement: form.address.complement.trim() || null,
      notes: form.notes.trim() || null,
      contactUserIds: form.contacts.map((contact) => contact.id),
    };

    setSubmitting(true);
    setError(null);
    try {
      if (warehouse) {
        await updateWarehouse(warehouse.id, payload);
        onSaved('Unidade atualizada com sucesso.');
      } else {
        await createWarehouse(payload);
        onSaved('Unidade cadastrada com sucesso.');
      }
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form: formElement,
        title: 'Não foi possível salvar o armazém',
        fieldLabels: {
          name: 'Nome do armazém',
          addressStateId: 'Estado',
          addressCityId: 'Cidade',
          addressStreet: 'Rua',
          addressNeighborhood: 'Bairro',
          addressZipCode: 'CEP',
          contactUserIds: 'Contatos',
          cnpj: 'CNPJ',
          costCenterCode: 'Código da central de custos',
        },
      });
      if (!shown) setError(getErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[92dvh] max-w-2xl sm:h-auto">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle>{warehouse ? 'Editar unidade' : 'Nova unidade'}</DialogTitle>
            <DialogDescription>
              Cadastre a unidade, matriz ou filial, o endereço e os usuários
              responsáveis por receber e liberar equipamentos.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-5">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}

            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <Label htmlFor="warehouse-name">
                  Nome da unidade <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="warehouse-name"
                  value={form.name}
                  onChange={(event) => patch({ name: event.target.value })}
                  placeholder="Ex.: Galpão Central"
                  minLength={2}
                  maxLength={160}
                  required
                />
              </div>
              <div className="min-w-0 space-y-2">
                <Label htmlFor="warehouse-unit-type">Tipo</Label>
                <Select
                  id="warehouse-unit-type"
                  value={form.unitType}
                  onChange={(event) =>
                    patch({ unitType: event.target.value as CompanyUnitType })
                  }
                >
                  {(Object.keys(COMPANY_UNIT_TYPE_LABELS) as CompanyUnitType[]).map(
                    (type) => (
                      <option key={type} value={type}>
                        {COMPANY_UNIT_TYPE_LABELS[type]}
                      </option>
                    ),
                  )}
                </Select>
              </div>
            </div>

            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <Label htmlFor="warehouse-cnpj">CNPJ (opcional)</Label>
                <Input
                  id="warehouse-cnpj"
                  value={form.cnpj}
                  onChange={(event) => patch({ cnpj: event.target.value })}
                  placeholder="Somente números"
                  inputMode="numeric"
                  maxLength={18}
                />
              </div>
              <div className="min-w-0 space-y-2">
                <Label htmlFor="warehouse-status">Situação</Label>
                <Select
                  id="warehouse-status"
                  value={form.isActive ? 'active' : 'inactive'}
                  onChange={(event) =>
                    patch({ isActive: event.target.value === 'active' })
                  }
                >
                  <option value="active">Ativo</option>
                  <option value="inactive">Inativo</option>
                </Select>
              </div>
            </div>

            <div className="grid min-w-0 gap-3 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-4 sm:grid-cols-2">
              <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={form.hasWarehouse}
                  onChange={(event) =>
                    patch({ hasWarehouse: event.target.checked })
                  }
                  className="mt-0.5 size-4 accent-amber-600"
                />
                <span>
                  <span className="block font-medium text-zinc-900">
                    Opera como Armazém
                  </span>
                  <span className="block text-xs text-zinc-500">
                    Permite selecionar esta unidade no módulo Armazém.
                  </span>
                </span>
              </label>
              <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={form.isCostCenter}
                  onChange={(event) =>
                    patch({ isCostCenter: event.target.checked })
                  }
                  className="mt-0.5 size-4 accent-amber-600"
                />
                <span>
                  <span className="block font-medium text-zinc-900">
                    Central de Custos
                  </span>
                  <span className="block text-xs text-zinc-500">
                    Identifica a unidade como centro de custo.
                  </span>
                </span>
              </label>
              {form.isCostCenter ? (
                <div className="min-w-0 space-y-2 sm:col-span-2">
                  <Label htmlFor="warehouse-cost-center-code">
                    Código da central de custos
                  </Label>
                  <Input
                    id="warehouse-cost-center-code"
                    value={form.costCenterCode}
                    onChange={(event) =>
                      patch({ costCenterCode: event.target.value })
                    }
                    placeholder="Ex.: CC-001"
                    maxLength={40}
                  />
                </div>
              ) : null}
            </div>

            <AddressFields
              value={form.address}
              onChange={(addressPatch) =>
                patch({ address: { ...form.address, ...addressPatch } })
              }
              required
              legend="Endereço da unidade"
              idPrefix="warehouse-address"
            />

            <section className="space-y-3 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-4">
              <div className="space-y-1">
                <p className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                  <UserRoundPlus className="size-4 text-amber-600" />
                  Contatos da unidade
                </p>
                <p className="text-xs text-zinc-500">
                  Selecione usuários ativos do sistema. Eles serão exibidos como
                  responsáveis pelo armazém.
                </p>
              </div>

              <SearchableSelect
                id="warehouse-contact-select"
                value={null}
                onChange={(_value, option) => {
                  const contact = option?.meta as WarehouseContactUser | undefined;
                  if (contact) addContact(contact);
                }}
                placeholder="Buscar usuário por nome ou e-mail..."
                searchPlaceholder="Digite nome ou e-mail do usuário..."
                loadOptions={async (query) => {
                  const users = await listWarehouseContactOptions({
                    q: query || undefined,
                    limit: 30,
                  });
                  const selectedIds = new Set(
                    form.contacts.map((contact) => contact.id),
                  );
                  const available = users.filter(
                    (user) => !selectedIds.has(user.id),
                  );
                  return {
                    options: available.map((user) => ({
                      value: user.id,
                      label: user.name,
                      searchText: `${user.email} ${user.phone ?? ''}`,
                      meta: user,
                    })),
                    hasMore: users.length >= 30,
                  };
                }}
                emptyMessage="Nenhum usuário ativo encontrado."
                aria-label="Adicionar contato do armazém"
              />

              {form.contacts.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border/70 p-3 text-xs text-muted-foreground">
                  Nenhum contato vinculado. Você pode salvar o armazém e
                  adicionar contatos depois.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {form.contacts.map((contact) => (
                    <span
                      key={contact.id}
                      className="inline-flex max-w-full items-center gap-2 rounded-full border border-zinc-200/80 bg-white py-1 pr-1.5 pl-3 text-xs shadow-xs"
                    >
                      <span className="min-w-0">
                        <span className="block max-w-56 truncate font-medium">
                          {contact.name}
                        </span>
                        <span className="block max-w-56 truncate text-[11px] text-muted-foreground">
                          {contact.email}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removeContact(contact.id)}
                        className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                        aria-label={`Remover contato ${contact.name}`}
                      >
                        <X className="size-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </section>

            <div className="space-y-2">
              <Label htmlFor="warehouse-notes">Observações</Label>
              <Textarea
                id="warehouse-notes"
                rows={3}
                value={form.notes}
                onChange={(event) => patch({ notes: event.target.value })}
                placeholder="Horários de carga e descarga, instruções de acesso..."
                maxLength={5000}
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
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {submitting ? 'Salvando...' : 'Salvar unidade'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
