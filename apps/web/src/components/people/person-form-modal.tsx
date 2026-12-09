import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  Person,
  PersonCategory,
  PersonCreateRequest,
  PersonDocumentLookup,
  PersonPixKey,
} from '@portalone/shared';
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  Circle,
  Contact,
  FileText,
  Loader2,
  Plus,
  Search,
  Trash2,
  UserRound,
  UserRoundPlus,
  Wand2,
} from 'lucide-react';
import { AddressFields, type AddressValue } from '@/components/locations/address-fields';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/format';
import {
  collectFormIssues,
  isValidCnpj,
  isValidCpf,
  isValidEmail,
  isValidPhone,
} from '@/lib/form-validation';
import { useFormValidation } from '@/hooks/use-form-validation';
import {
  digitsOnly,
  formatCep,
  formatCnpj,
  formatCpf,
  formatPhone,
} from '@/lib/masks';
import { createPerson, lookupPersonDocument, updatePerson } from '@/lib/resources';

type FormPhone = { id: string; number: string; label: string };
type FormPix = { id: string; type: string; key: string; label: string };
type FormContact = {
  id: string;
  name: string;
  role: string;
  email: string;
  phones: { id: string; number: string }[];
};

type SimplesValue = 'unknown' | 'yes' | 'no';

type PersonFormState = {
  isPf: boolean;
  isPj: boolean;
  isActive: boolean;
  name: string;
  cpf: string;
  birthDate: string;
  professionRole: string;
  tradeName: string;
  legalName: string;
  cnpj: string;
  stateRegistration: string;
  municipalRegistration: string;
  simplesNacional: SimplesValue;
  businessActivity: string;
  legalRepName: string;
  legalRepCpf: string;
  legalRepEmail: string;
  legalRepPhone: string;
  legalRepRole: string;
  email: string;
  websiteSocial: string;
  phones: FormPhone[];
  pixKeys: FormPix[];
  extraContacts: FormContact[];
  address: AddressValue;
  notes: string;
  categoryIds: string[];
};

type PersonFormModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: Person | null;
  categories: PersonCategory[];
  suggestedCategoryId?: string;
  initialName?: string;
  initialPhone?: string;
  initialEmail?: string;
  onSaved: (message: string, person: Person) => void;
  onUseExistingPerson?: (personId: string) => Promise<void> | void;
  onOpenExistingPerson?: (person: PersonDocumentLookup) => void;
};

function newId(): string {
  return crypto.randomUUID();
}

const EMPTY_ADDRESS: AddressValue = {
  zipCode: '',
  street: '',
  number: '',
  complement: '',
  neighborhood: '',
  stateId: null,
  cityId: null,
};

function buildInitialState(person: Person | null): PersonFormState {
  if (!person) {
    return {
      isPf: true,
      isPj: false,
      isActive: true,
      name: '',
      cpf: '',
      birthDate: '',
      professionRole: '',
      tradeName: '',
      legalName: '',
      cnpj: '',
      stateRegistration: '',
      municipalRegistration: '',
      simplesNacional: 'unknown',
      businessActivity: '',
      legalRepName: '',
      legalRepCpf: '',
      legalRepEmail: '',
      legalRepPhone: '',
      legalRepRole: '',
      email: '',
      websiteSocial: '',
      phones: [],
      pixKeys: [],
      extraContacts: [],
      address: { ...EMPTY_ADDRESS },
      notes: '',
      categoryIds: [],
    };
  }

  return {
    isPf: person.isPf,
    isPj: person.isPj,
    isActive: person.isActive,
    name: person.name ?? '',
    cpf: formatCpf(person.cpf ?? ''),
    birthDate: person.birthDate ?? '',
    professionRole: person.professionRole ?? '',
    tradeName: person.tradeName ?? '',
    legalName: person.legalName ?? '',
    cnpj: formatCnpj(person.cnpj ?? ''),
    stateRegistration: person.stateRegistration ?? '',
    municipalRegistration: person.municipalRegistration ?? '',
    simplesNacional:
      person.isSimplesNacional === null
        ? 'unknown'
        : person.isSimplesNacional
          ? 'yes'
          : 'no',
    businessActivity: person.businessActivity ?? '',
    legalRepName: person.legalRepName ?? '',
    legalRepCpf: formatCpf(person.legalRepCpf ?? ''),
    legalRepEmail: person.legalRepEmail ?? '',
    legalRepPhone: formatPhone(person.legalRepPhone ?? ''),
    legalRepRole: person.legalRepRole ?? '',
    email: person.email ?? '',
    websiteSocial: person.websiteSocial ?? '',
    phones: person.phones.map((phone) => ({
      id: newId(),
      number: phone.number,
      label: phone.label ?? '',
    })),
    pixKeys: person.pixKeys.map((pix) => ({
      id: newId(),
      type: pix.type ?? '',
      key: pix.key,
      label: pix.label ?? '',
    })),
    extraContacts: person.extraContacts.map((contact) => ({
      id: contact.id || newId(),
      name: contact.name,
      role: contact.role ?? '',
      email: contact.email ?? '',
      phones: contact.phones.map((number) => ({ id: newId(), number })),
    })),
    address: {
      zipCode: formatCep(person.addressZipCode ?? ''),
      street: person.addressStreet ?? '',
      number: person.addressNumber ?? '',
      complement: person.addressComplement ?? '',
      neighborhood: person.addressNeighborhood ?? '',
      stateId: person.addressStateId,
      cityId: person.addressCityId,
    },
    notes: person.notes ?? '',
    categoryIds: person.categories.map((category) => category.id),
  };
}

function nullIfEmpty(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function SectionHeading({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof UserRound;
  title: string;
  description?: string;
}) {
  return (
    <div className="flex items-start gap-3 border-b border-zinc-200/75 pb-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-amber-50 text-amber-700">
        <Icon className="size-4" />
      </div>
      <div>
        <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>
        {description ? (
          <p className="mt-0.5 text-xs text-zinc-500">{description}</p>
        ) : null}
      </div>
    </div>
  );
}

function PhoneListEditor({
  phones,
  onChange,
  disabled,
}: {
  phones: FormPhone[];
  onChange: (phones: FormPhone[]) => void;
  disabled?: boolean;
}) {
  function updatePhone(id: string, patch: Partial<FormPhone>) {
    onChange(phones.map((phone) => (phone.id === id ? { ...phone, ...patch } : phone)));
  }

  return (
    <div className="space-y-2">
      {phones.map((phone) => (
        <div key={phone.id} className="flex gap-2">
          <Input
            value={phone.number}
            onChange={(event) =>
              updatePhone(phone.id, { number: formatPhone(event.target.value) })
            }
            placeholder="(00) 00000-0000"
            inputMode="tel"
            className="flex-1"
            disabled={disabled}
          />
          <Input
            value={phone.label}
            onChange={(event) => updatePhone(phone.id, { label: event.target.value })}
            placeholder="Rótulo"
            className="w-28 sm:w-36"
            disabled={disabled}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => onChange(phones.filter((item) => item.id !== phone.id))}
            aria-label="Remover telefone"
            disabled={disabled}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChange([...phones, { id: newId(), number: '', label: '' }])}
        disabled={disabled}
      >
        <Plus className="size-4" />
        Adicionar telefone
      </Button>
    </div>
  );
}

export function PersonFormModal({
  open,
  onOpenChange,
  person,
  categories,
  suggestedCategoryId,
  initialName,
  initialPhone,
  initialEmail,
  onSaved,
  onUseExistingPerson,
  onOpenExistingPerson,
}: PersonFormModalProps) {
  const validation = useFormValidation();
  const [form, setForm] = useState<PersonFormState>(() => buildInitialState(person));
  const [error, setError] = useState<string | null>(null);
  const [modeFeedback, setModeFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [duplicate, setDuplicate] = useState<{
    field: 'cpf' | 'cnpj';
    person: PersonDocumentLookup;
    message: string;
  } | null>(null);
  const [duplicateBusy, setDuplicateBusy] = useState(false);
  const duplicateRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const initial = buildInitialState(person);

    if (!person && suggestedCategoryId) {
      initial.categoryIds = [...new Set([...initial.categoryIds, suggestedCategoryId])];
    }

    if (!person) {
      if (initialName?.trim()) initial.name = initialName.trim();
      if (initialEmail?.trim()) initial.email = initialEmail.trim();
      if (initialPhone?.trim() && initial.phones.length === 0) {
        initial.phones = [{ id: newId(), number: initialPhone.trim(), label: '' }];
      }
    }

    setForm(initial);
    setError(null);
    setModeFeedback(null);
    setSubmitting(false);
    setDuplicate(null);
    setDuplicateBusy(false);
  }, [
    open,
    person,
    suggestedCategoryId,
    initialName,
    initialPhone,
    initialEmail,
  ]);

  useEffect(() => {
    if (!duplicate) return;
    duplicateRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [duplicate]);

  const visibleCategories = useMemo(
    () =>
      [...categories]
        .filter(
          (category) =>
            category.isActive || form.categoryIds.includes(category.id),
        )
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'pt-BR')),
    [categories, form.categoryIds],
  );

  function patch(patchValue: Partial<PersonFormState>) {
    setForm((current) => ({ ...current, ...patchValue }));
  }

  function toggleProfile(profile: 'PF' | 'PJ') {
    const isActive = profile === 'PF' ? form.isPf : form.isPj;
    const otherActive = profile === 'PF' ? form.isPj : form.isPf;

    if (isActive && !otherActive) {
      setModeFeedback('Mantenha pelo menos Pessoa Física ou Pessoa Jurídica selecionada.');
      return;
    }

    setModeFeedback(null);
    patch(profile === 'PF' ? { isPf: !form.isPf } : { isPj: !form.isPj });
  }
  function toggleCategory(categoryId: string) {
    patch({
      categoryIds: form.categoryIds.includes(categoryId)
        ? form.categoryIds.filter((id) => id !== categoryId)
        : [...form.categoryIds, categoryId],
    });
  }

  function copyPfToLegalRep() {
    const firstPhone = form.phones.find((phone) => phone.number.trim());

    patch({
      legalRepName: form.name,
      legalRepCpf: form.cpf,
      legalRepEmail: form.email,
      legalRepPhone: firstPhone?.number ?? '',
      legalRepRole: 'Titular / MEI',
    });
  }

  async function lookupDocument(field: 'cpf' | 'cnpj') {
    const raw = field === 'cpf' ? form.cpf : form.cnpj;
    const digits = digitsOnly(raw);

    if (
      (field === 'cpf' && !isValidCpf(digits)) ||
      (field === 'cnpj' && !isValidCnpj(digits))
    ) {
      return;
    }

    try {
      const found = await lookupPersonDocument({
        [field]: digits,
      });

      if (!found || (person && found.id === person.id)) {
        if (duplicate?.field === field) setDuplicate(null);
        return;
      }

      setDuplicate({
        field,
        person: found,
        message:
          field === 'cpf'
            ? 'Já existe um cadastro com este CPF.'
            : 'Já existe um cadastro com este CNPJ.',
      });
    } catch {
      // A consulta antecipada é apenas um alerta; a garantia definitiva ocorre no salvar.
    }
  }

  async function handleUseExisting() {
    if (!duplicate) return;
    setDuplicateBusy(true);

    try {
      if (onUseExistingPerson) {
        await onUseExistingPerson(duplicate.person.id);
        setDuplicate(null);
        onOpenChange(false);
        return;
      }

      if (onOpenExistingPerson) {
        onOpenExistingPerson(duplicate.person);
        setDuplicate(null);
        return;
      }
    } finally {
      setDuplicateBusy(false);
    }
  }

  function updateContact(contactId: string, patchValue: Partial<FormContact>) {
    patch({
      extraContacts: form.extraContacts.map((contact) =>
        contact.id === contactId ? { ...contact, ...patchValue } : contact,
      ),
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const custom = [];

    if (!form.isPf && !form.isPj) {
      custom.push({
        message: 'Selecione ao menos Pessoa Física ou Pessoa Jurídica.',
      });
    }

    if (form.isPj && !form.tradeName.trim() && !form.legalName.trim()) {
      custom.push({
        fieldId: 'person-trade-name',
        message: 'Informe o nome fantasia ou a razão social da pessoa jurídica.',
      });
    }

    if (form.isPf && form.cpf.trim() && !isValidCpf(form.cpf)) {
      custom.push({
        fieldId: 'person-cpf',
        message: 'CPF inválido. Confira os números digitados.',
      });
    }

    if (form.isPj && form.cnpj.trim() && !isValidCnpj(form.cnpj)) {
      custom.push({
        fieldId: 'person-cnpj',
        message: 'CNPJ inválido. Confira os números digitados.',
      });
    }

    if (
      form.isPj &&
      form.legalRepCpf.trim() &&
      !isValidCpf(form.legalRepCpf)
    ) {
      custom.push({
        fieldId: 'legal-cpf',
        message: 'CPF do representante legal inválido. Confira os números digitados.',
      });
    }

    if (form.isPj && form.legalRepEmail.trim() && !isValidEmail(form.legalRepEmail)) {
      custom.push({
        fieldId: 'legal-email',
        message: 'E-mail do representante legal inválido.',
      });
    }

    if (form.isPj && form.legalRepPhone.trim() && !isValidPhone(form.legalRepPhone)) {
      custom.push({
        fieldId: 'legal-phone',
        message: 'Telefone do representante legal inválido.',
      });
    }

    form.phones.forEach((phone, index) => {
      if (phone.number.trim() && !isValidPhone(phone.number)) {
        custom.push({
          message: `Telefone ${index + 1} inválido. Informe DDD e 10 ou 11 dígitos.`,
        });
      }
    });

    form.extraContacts.forEach((contact, contactIndex) => {
      contact.phones.forEach((phone, phoneIndex) => {
        if (phone.number.trim() && !isValidPhone(phone.number)) {
          custom.push({
            message: `Telefone ${phoneIndex + 1} do contato ${
              contactIndex + 1
            } está inválido.`,
          });
        }
      });
    });

    if (form.email.trim() && !isValidEmail(form.email)) {
      custom.push({
        fieldId: 'person-email',
        message: 'E-mail inválido. Confira o endereço digitado.',
      });
    }

    if (
      form.address.zipCode.trim() &&
      digitsOnly(form.address.zipCode).length !== 8
    ) {
      custom.push({
        fieldId: 'address-zip',
        message: 'Informe um CEP válido com 8 dígitos.',
      });
    }

    if (form.address.stateId && !form.address.cityId) {
      custom.push({
        fieldId: 'address-city',
        message: 'Selecione a cidade do endereço.',
      });
    }

    if (!form.address.stateId && form.address.cityId) {
      custom.push({
        fieldId: 'address-state',
        message: 'Selecione o estado do endereço.',
      });
    }

    if (
      (form.address.street.trim() || form.address.neighborhood.trim()) &&
      (!form.address.stateId || !form.address.cityId)
    ) {
      custom.push({
        fieldId: 'address-state',
        message: 'Selecione estado e cidade para completar o endereço.',
      });
    }

    const issues = collectFormIssues(formElement, {
      fieldLabels: {
        'person-name': 'Nome completo',
        'person-trade-name': 'Nome fantasia',
        'person-legal-name': 'Razão social',
        'person-cpf': 'CPF',
        'person-cnpj': 'CNPJ',
        'legal-cpf': 'CPF do representante legal',
        'legal-email': 'E-mail do representante legal',
        'legal-phone': 'Telefone do representante legal',
        'person-email': 'E-mail',
        'person-birth': 'Data de nascimento',
        'address-zip': 'CEP',
      },
      custom,
    });

    if (validation.showIssues(issues, { form: formElement })) {
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const pixKeys: PersonPixKey[] = form.pixKeys
        .filter((pix) => pix.key.trim())
        .map((pix) => ({
          type: pix.type ? (pix.type as PersonPixKey['type']) : undefined,
          key: pix.key.trim(),
          label: pix.label.trim() || undefined,
        }));

      const payload: PersonCreateRequest = {
        isPf: form.isPf,
        isPj: form.isPj,
        isActive: form.isActive,
        name: nullIfEmpty(form.name),
        cpf: form.cpf.trim() ? digitsOnly(form.cpf) : null,
        birthDate: nullIfEmpty(form.birthDate),
        professionRole: nullIfEmpty(form.professionRole),
        tradeName: nullIfEmpty(form.tradeName),
        legalName: nullIfEmpty(form.legalName),
        cnpj: form.cnpj.trim() ? digitsOnly(form.cnpj) : null,
        stateRegistration: nullIfEmpty(form.stateRegistration),
        municipalRegistration: nullIfEmpty(form.municipalRegistration),
        isSimplesNacional:
          form.simplesNacional === 'unknown' ? null : form.simplesNacional === 'yes',
        businessActivity: nullIfEmpty(form.businessActivity),
        legalRepName: nullIfEmpty(form.legalRepName),
        legalRepCpf: form.legalRepCpf.trim() ? digitsOnly(form.legalRepCpf) : null,
        legalRepEmail: nullIfEmpty(form.legalRepEmail),
        legalRepPhone: nullIfEmpty(form.legalRepPhone),
        legalRepRole: nullIfEmpty(form.legalRepRole),
        email: nullIfEmpty(form.email),
        websiteSocial: nullIfEmpty(form.websiteSocial),
        phones: form.phones
          .filter((phone) => phone.number.trim())
          .map((phone) => ({
            number: phone.number.trim(),
            label: phone.label.trim() || undefined,
          })),
        pixKeys,
        addressZipCode: form.address.zipCode.trim()
          ? digitsOnly(form.address.zipCode)
          : null,
        addressStreet: nullIfEmpty(form.address.street),
        addressNumber: nullIfEmpty(form.address.number),
        addressComplement: nullIfEmpty(form.address.complement),
        addressNeighborhood: nullIfEmpty(form.address.neighborhood),
        addressStateId: form.address.stateId,
        addressCityId: form.address.cityId,
        extraContacts: form.extraContacts
          .filter((contact) => contact.name.trim())
          .map((contact) => ({
            id: contact.id,
            name: contact.name.trim(),
            role: contact.role.trim() || undefined,
            email: contact.email.trim() || undefined,
            phones: contact.phones
              .map((phone) => phone.number.trim())
              .filter(Boolean),
          })),
        notes: nullIfEmpty(form.notes),
        categoryIds: form.categoryIds,
      };

      if (person) {
        const saved = await updatePerson(person.id, payload);
        onSaved('Pessoa atualizada com sucesso.', saved);
      } else {
        const saved = await createPerson(payload);
        onSaved('Pessoa cadastrada com sucesso.', saved);
      }

      onOpenChange(false);
    } catch (caughtError) {
      if (
        caughtError instanceof ApiError &&
        caughtError.code === 'PERSON_DOCUMENT_DUPLICATE' &&
        caughtError.existingPerson
      ) {
        setDuplicate({
          field: caughtError.field === 'cnpj' ? 'cnpj' : 'cpf',
          person: caughtError.existingPerson,
          message: caughtError.message,
        });
        setError(null);
      } else {
        const validationShown = validation.showApiValidationError(caughtError, {
          form: formElement,
          fieldLabels: {
            name: 'Nome completo',
            tradeName: 'Nome fantasia',
            legalName: 'Razão social',
            cpf: 'CPF',
            cnpj: 'CNPJ',
            legalRepCpf: 'CPF do representante legal',
            legalRepEmail: 'E-mail do representante legal',
            legalRepPhone: 'Telefone do representante legal',
            email: 'E-mail',
            addressStateId: 'Estado',
            addressCityId: 'Cidade',
            addressZipCode: 'CEP',
            addressStreet: 'Rua',
            addressNeighborhood: 'Bairro',
          },
        });
        setError(
          validationShown
            ? null
            : caughtError instanceof ApiError
              ? caughtError.message
              : getErrorMessage(caughtError),
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[92dvh] max-w-4xl sm:h-auto">
        <DialogHeader>
          <DialogTitle>{person ? 'Editar pessoa' : 'Nova pessoa'}</DialogTitle>
          <DialogDescription>
            Cadastro unificado de pessoa física e/ou jurídica.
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

            {duplicate ? (
              <div
                ref={duplicateRef}
                role="alert"
                className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
              >
                <div>
                  <p className="font-semibold">{duplicate.message}</p>
                  <p className="mt-1 text-xs text-amber-800">
                    Encontramos este cadastro no sistema. Revise antes de continuar.
                  </p>
                </div>
                <div className="grid gap-1 rounded-lg border border-amber-200 bg-white/70 p-3 text-xs sm:grid-cols-2">
                  <p className="sm:col-span-2 text-sm font-semibold text-foreground">
                    {duplicate.person.displayName}
                  </p>
                  <p>
                    <strong>CPF:</strong>{' '}
                    {duplicate.person.cpf ? formatCpf(duplicate.person.cpf) : '—'}
                  </p>
                  <p>
                    <strong>CNPJ:</strong>{' '}
                    {duplicate.person.cnpj ? formatCnpj(duplicate.person.cnpj) : '—'}
                  </p>
                  <p>
                    <strong>Telefone:</strong>{' '}
                    {duplicate.person.phones[0]?.number ?? '—'}
                  </p>
                  <p>
                    <strong>E-mail:</strong> {duplicate.person.email ?? '—'}
                  </p>
                  <p className="sm:col-span-2">
                    <strong>Cidade/UF:</strong>{' '}
                    {[duplicate.person.cityName, duplicate.person.stateUf]
                      .filter(Boolean)
                      .join('/') || '—'}
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  {onUseExistingPerson ? (
                    <Button
                      type="button"
                      onClick={() => void handleUseExisting()}
                      disabled={duplicateBusy}
                    >
                      {duplicateBusy ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="size-4" />
                      )}
                      Sim, usar este cliente neste lead
                    </Button>
                  ) : onOpenExistingPerson ? (
                    <Button
                      type="button"
                      onClick={() => void handleUseExisting()}
                      disabled={duplicateBusy}
                    >
                      <Search className="size-4" />
                      Abrir cadastro existente
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDuplicate(null)}
                  >
                    Corrigir documento
                  </Button>
                </div>
              </div>
            ) : null}

              <section className="space-y-4">
                <SectionHeading
                  icon={BadgeCheck}
                  title="Perfil do cadastro"
                  description="Selecione Pessoa Física, Pessoa Jurídica ou ambas as opções."
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    {
                      key: 'PF' as const,
                      label: 'Pessoa Física',
                      code: 'PF',
                      helper: 'Dados pessoais, CPF e contato.',
                      icon: UserRound,
                      active: form.isPf,
                    },
                    {
                      key: 'PJ' as const,
                      label: 'Pessoa Jurídica',
                      code: 'PJ',
                      helper: 'Empresa, CNPJ e representante legal.',
                      icon: Building2,
                      active: form.isPj,
                    },
                  ].map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={option.active}
                      onClick={() => toggleProfile(option.key)}
                      className={`flex min-h-24 items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                        option.active
                          ? 'border-primary bg-primary/5 shadow-xs'
                          : 'border-border bg-background hover:bg-muted'
                      }`}
                    >
                      <div
                        className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
                          option.active
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        <option.icon className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">{option.label}</p>
                        <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                          {option.helper}
                        </p>
                        <span className="mt-1 block font-mono text-[10px] text-muted-foreground">
                          {option.code}
                        </span>
                      </div>
                      {option.active ? (
                        <CheckCircle2 className="size-4 shrink-0 text-primary" />
                      ) : (
                        <Circle className="size-4 shrink-0 text-muted-foreground" />
                      )}
                    </button>
                  ))}
                </div>

                {modeFeedback ? (
                  <p
                    role="status"
                    className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800"
                  >
                    {modeFeedback}
                  </p>
                ) : null}

                <div className="flex items-center justify-between rounded-lg border border-border/70 p-3">
                  <div>
                    <p className="text-sm font-medium">Cadastro ativo</p>
                    <p className="text-xs text-muted-foreground">
                      Inativos permanecem visíveis, mas não entram em novos fluxos.
                    </p>
                  </div>
                  <Switch
                    checked={form.isActive}
                    onCheckedChange={(checked) => patch({ isActive: checked })}
                    aria-label="Cadastro ativo"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Classificações</Label>
                  <div className="flex flex-wrap gap-2">
                    {visibleCategories.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        Nenhuma classificação cadastrada.
                      </p>
                    ) : (
                      visibleCategories.map((category) => {
                        const selected = form.categoryIds.includes(category.id);

                        return (
                          <label
                            key={category.id}
                            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm transition-colors ${
                              selected
                                ? 'border-primary bg-primary/5'
                                : 'border-border hover:bg-muted'
                            }`}
                          >
                            <Checkbox
                              checked={selected}
                              onCheckedChange={() => toggleCategory(category.id)}
                            />
                            {category.name}
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              </section>

              {form.isPf ? (
                <section className="space-y-4">
                  <SectionHeading
                    icon={UserRound}
                    title="Dados de Pessoa Física"
                    description="Informações pessoais do titular."
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2 sm:col-span-2">
                      <Label htmlFor="person-name">
                        Nome completo <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="person-name"
                        value={form.name}
                        onChange={(event) => patch({ name: event.target.value })}
                        required={form.isPf}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="person-cpf">CPF</Label>
                      <Input
                        id="person-cpf"
                        value={form.cpf}
                        onChange={(event) => patch({ cpf: formatCpf(event.target.value) })}
                        onBlur={() => void lookupDocument('cpf')}
                        placeholder="000.000.000-00"
                        inputMode="numeric"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="person-birth">Data de nascimento</Label>
                      <DatePicker
                        id="person-birth"
                        value={form.birthDate}
                        onChange={(value) => patch({ birthDate: value })}
                        placeholder="Selecione a data"
                      />
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <Label htmlFor="person-profession">Profissão / cargo</Label>
                      <Input
                        id="person-profession"
                        value={form.professionRole}
                        onChange={(event) => patch({ professionRole: event.target.value })}
                      />
                    </div>
                  </div>
                </section>
              ) : null}

              {form.isPj ? (
                <section className="space-y-4">
                  <SectionHeading
                    icon={Building2}
                    title="Dados de Pessoa Jurídica"
                    description="Dados da empresa e, quando aplicável, do MEI."
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="person-trade-name">Nome fantasia</Label>
                      <Input
                        id="person-trade-name"
                        value={form.tradeName}
                        onChange={(event) => patch({ tradeName: event.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="person-legal-name">Razão social</Label>
                      <Input
                        id="person-legal-name"
                        value={form.legalName}
                        onChange={(event) => patch({ legalName: event.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="person-cnpj">CNPJ</Label>
                      <Input
                        id="person-cnpj"
                        value={form.cnpj}
                        onChange={(event) => patch({ cnpj: formatCnpj(event.target.value) })}
                        onBlur={() => void lookupDocument('cnpj')}
                        placeholder="00.000.000/0000-00"
                        inputMode="numeric"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="person-simples">Simples Nacional</Label>
                      <Select
                        id="person-simples"
                        value={form.simplesNacional}
                        onChange={(event) =>
                          patch({ simplesNacional: event.target.value as SimplesValue })
                        }
                      >
                        <option value="unknown">Não informado</option>
                        <option value="yes">Sim</option>
                        <option value="no">Não</option>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="person-ie">Inscrição estadual</Label>
                      <Input
                        id="person-ie"
                        value={form.stateRegistration}
                        onChange={(event) =>
                          patch({ stateRegistration: event.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="person-im">Inscrição municipal</Label>
                      <Input
                        id="person-im"
                        value={form.municipalRegistration}
                        onChange={(event) =>
                          patch({ municipalRegistration: event.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <Label htmlFor="person-activity">Ramo de atividade</Label>
                      <Input
                        id="person-activity"
                        value={form.businessActivity}
                        onChange={(event) =>
                          patch({ businessActivity: event.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-4 rounded-lg border border-border/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="flex items-center gap-2 text-sm font-semibold">
                          <Contact className="size-4 text-muted-foreground" />
                          Representante legal da PJ
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Preencha quando a PJ for representada por uma pessoa.
                        </p>
                      </div>

                      {form.isPf && form.isPj ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={copyPfToLegalRep}
                        >
                          <Wand2 className="size-4" />
                          Usar dados da PF
                        </Button>
                      ) : null}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="legal-name">Nome</Label>
                        <Input
                          id="legal-name"
                          value={form.legalRepName}
                          onChange={(event) => patch({ legalRepName: event.target.value })}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="legal-cpf">CPF</Label>
                        <Input
                          id="legal-cpf"
                          value={form.legalRepCpf}
                          onChange={(event) =>
                            patch({ legalRepCpf: formatCpf(event.target.value) })
                          }
                          placeholder="000.000.000-00"
                          inputMode="numeric"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="legal-email">E-mail</Label>
                        <Input
                          id="legal-email"
                          type="email"
                          value={form.legalRepEmail}
                          onChange={(event) =>
                            patch({ legalRepEmail: event.target.value })
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="legal-phone">Telefone</Label>
                        <Input
                          id="legal-phone"
                          value={form.legalRepPhone}
                          onChange={(event) =>
                            patch({ legalRepPhone: formatPhone(event.target.value) })
                          }
                          inputMode="tel"
                        />
                      </div>
                      <div className="space-y-2 sm:col-span-2">
                        <Label htmlFor="legal-role">Vínculo</Label>
                        <Input
                          id="legal-role"
                          value={form.legalRepRole}
                          onChange={(event) => patch({ legalRepRole: event.target.value })}
                          placeholder="Ex.: Titular / MEI, Sócio, Diretor"
                        />
                      </div>
                    </div>
                  </div>
                </section>
              ) : null}

              <section className="space-y-4">
                <SectionHeading
                  icon={Contact}
                  title="Contato e financeiro"
                  description="Canais de contato e dados para pagamentos."
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="person-email">E-mail</Label>
                    <Input
                      id="person-email"
                      type="email"
                      value={form.email}
                      onChange={(event) => patch({ email: event.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="person-social">Site / rede social</Label>
                    <Input
                      id="person-social"
                      value={form.websiteSocial}
                      onChange={(event) => patch({ websiteSocial: event.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Telefones</Label>
                  <PhoneListEditor
                    phones={form.phones}
                    onChange={(phones) => patch({ phones })}
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>Chaves PIX</Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        patch({
                          pixKeys: [
                            ...form.pixKeys,
                            { id: newId(), type: '', key: '', label: '' },
                          ],
                        })
                      }
                    >
                      <Plus className="size-4" />
                      Adicionar PIX
                    </Button>
                  </div>

                  {form.pixKeys.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
                      Nenhuma chave PIX informada.
                    </p>
                  ) : (
                    form.pixKeys.map((pix) => (
                      <div key={pix.id} className="grid gap-2 sm:grid-cols-[130px_1fr_120px_44px]">
                        <Select
                          value={pix.type}
                          onChange={(event) =>
                            patch({
                              pixKeys: form.pixKeys.map((item) =>
                                item.id === pix.id
                                  ? { ...item, type: event.target.value }
                                  : item,
                              ),
                            })
                          }
                          aria-label="Tipo da chave PIX"
                        >
                          <option value="">Tipo</option>
                          <option value="cpf">CPF</option>
                          <option value="cnpj">CNPJ</option>
                          <option value="email">E-mail</option>
                          <option value="phone">Telefone</option>
                          <option value="random">Aleatória</option>
                        </Select>
                        <Input
                          value={pix.key}
                          onChange={(event) =>
                            patch({
                              pixKeys: form.pixKeys.map((item) =>
                                item.id === pix.id
                                  ? { ...item, key: event.target.value }
                                  : item,
                              ),
                            })
                          }
                          placeholder="Chave PIX"
                        />
                        <Input
                          value={pix.label}
                          onChange={(event) =>
                            patch({
                              pixKeys: form.pixKeys.map((item) =>
                                item.id === pix.id
                                  ? { ...item, label: event.target.value }
                                  : item,
                              ),
                            })
                          }
                          placeholder="Rótulo"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() =>
                            patch({
                              pixKeys: form.pixKeys.filter((item) => item.id !== pix.id),
                            })
                          }
                          aria-label="Remover chave PIX"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="space-y-4">
                <AddressFields
                  value={form.address}
                  onChange={(addressPatch) =>
                    patch({ address: { ...form.address, ...addressPatch } })
                  }
                  legend="Endereço da pessoa"
                />
              </section>

              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <SectionHeading
                    icon={UserRoundPlus}
                    title="Contatos adicionais"
                    description="Outras pessoas de referência deste cadastro."
                  />
                </div>

                {form.extraContacts.map((contact) => (
                  <div
                    key={contact.id}
                    className="space-y-3 rounded-lg border border-border/70 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium">Contato</p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() =>
                          patch({
                            extraContacts: form.extraContacts.filter(
                              (item) => item.id !== contact.id,
                            ),
                          })
                        }
                        aria-label="Remover contato"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        value={contact.name}
                        onChange={(event) =>
                          updateContact(contact.id, { name: event.target.value })
                        }
                        placeholder="Nome"
                      />
                      <Input
                        value={contact.role}
                        onChange={(event) =>
                          updateContact(contact.id, { role: event.target.value })
                        }
                        placeholder="Vínculo"
                      />
                      <Input
                        type="email"
                        value={contact.email}
                        onChange={(event) =>
                          updateContact(contact.id, { email: event.target.value })
                        }
                        placeholder="E-mail"
                        className="sm:col-span-2"
                      />
                    </div>
                    <div className="space-y-2">
                      {contact.phones.map((phone) => (
                        <div key={phone.id} className="flex gap-2">
                          <Input
                            value={phone.number}
                            onChange={(event) =>
                              updateContact(contact.id, {
                                phones: contact.phones.map((item) =>
                                  item.id === phone.id
                                    ? {
                                        ...item,
                                        number: formatPhone(event.target.value),
                                      }
                                    : item,
                                ),
                              })
                            }
                            placeholder="Telefone"
                            inputMode="tel"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() =>
                              updateContact(contact.id, {
                                phones: contact.phones.filter(
                                  (item) => item.id !== phone.id,
                                ),
                              })
                            }
                            aria-label="Remover telefone do contato"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      ))}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          updateContact(contact.id, {
                            phones: [
                              ...contact.phones,
                              { id: newId(), number: '' },
                            ],
                          })
                        }
                      >
                        <Plus className="size-4" />
                        Telefone
                      </Button>
                    </div>
                  </div>
                ))}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    patch({
                      extraContacts: [
                        ...form.extraContacts,
                        {
                          id: newId(),
                          name: '',
                          role: '',
                          email: '',
                          phones: [],
                        },
                      ],
                    })
                  }
                >
                  <Plus className="size-4" />
                  Adicionar contato
                </Button>
              </section>

              <section className="space-y-4">
                <SectionHeading
                  icon={FileText}
                  title="Observações"
                  description="Informações internas sobre este cadastro."
                />
                <Textarea
                  value={form.notes}
                  onChange={(event) => patch({ notes: event.target.value })}
                  rows={4}
                  maxLength={5000}
                  placeholder="Observações internas..."
                />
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
              {submitting ? 'Salvando...' : person ? 'Salvar alterações' : 'Cadastrar pessoa'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
