import { useEffect, useState } from 'react';
import type {
  CrmPersonSummary,
  CrmVenueSummary,
  PersonListItem,
  Venue,
} from '@portalone/shared';
import { Building2, Loader2, MapPin, Search, UserPlus, UserRound, X } from 'lucide-react';
import { ProfileBadges } from '@/components/people/profile-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { getErrorMessage } from '@/lib/format';
import { formatCnpj, formatCpf } from '@/lib/masks';
import { listPeople, listVenues } from '@/lib/resources';

type CrmPersonPickerProps = {
  selected: PersonListItem | CrmPersonSummary | null;
  onSelect: (person: PersonListItem | null) => void;
  categorySlug?: string;
  placeholder?: string;
  emptyMessage?: string;
  createLabel?: string;
  onCreateNew?: () => void;
  disabled?: boolean;
  label?: string;
};

function documentLabel(person: PersonListItem | CrmPersonSummary): string {
  if (person.cpf) return `CPF ${formatCpf(person.cpf)}`;
  if (person.cnpj) return `CNPJ ${formatCnpj(person.cnpj)}`;
  return 'Documento não informado';
}

export function CrmPersonPicker({
  selected,
  onSelect,
  categorySlug,
  placeholder = 'Buscar por nome, CPF/CNPJ ou e-mail...',
  emptyMessage = 'Nenhuma pessoa encontrada.',
  createLabel = 'Cadastrar nova pessoa',
  onCreateNew,
  disabled = false,
  label,
}: CrmPersonPickerProps) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [people, setPeople] = useState<PersonListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selected) {
      return;
    }

    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const result = await listPeople({
          page: 1,
          pageSize: 20,
          profileFilter: 'ALL',
          q: debouncedSearch.trim() || undefined,
          categorySlug,
          isActive: true,
        });

        if (active) {
          setPeople(result.items);
        }
      } catch (caughtError) {
        if (active) {
          setError(getErrorMessage(caughtError));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [debouncedSearch, selected, categorySlug]);

  if (selected) {
    return (
      <div className="space-y-2">
        {label ? <p className="text-sm font-medium">{label}</p> : null}
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-amber-200/80 bg-[#fffdf8] p-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
          <div className="flex min-w-0 gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-amber-50 text-amber-700">
              {selected.isPj && !selected.isPf ? (
                <Building2 className="size-4" />
              ) : (
                <UserRound className="size-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-900">
                {selected.displayName}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {documentLabel(selected)}
              </p>
              <ProfileBadges
                isPf={selected.isPf}
                isPj={selected.isPj}
                className="mt-1.5"
              />
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => onSelect(null)}
            aria-label="Trocar pessoa selecionada"
            disabled={disabled}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {label ? <p className="text-sm font-medium">{label}</p> : null}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={placeholder}
          className="pl-9"
          disabled={disabled}
          aria-label={placeholder}
        />
      </div>

      {error ? <p className="text-xs text-red-600">{error}</p> : null}

      <div className="max-h-52 space-y-1 overflow-y-auto overscroll-contain rounded-xl border border-zinc-200/80 bg-[#faf9f7] p-1.5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Buscando...
          </div>
        ) : people.length === 0 ? (
          <p className="p-4 text-center text-sm text-muted-foreground">
            {emptyMessage}
          </p>
        ) : (
          people.map((person) => (
            <button
              key={person.id}
              type="button"
              onClick={() => {
                onSelect(person);
                setSearch('');
              }}
              disabled={disabled}
              className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-white disabled:opacity-50"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{person.displayName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {documentLabel(person)}
                  {person.email ? ` · ${person.email}` : ''}
                </p>
              </div>
              <ProfileBadges isPf={person.isPf} isPj={person.isPj} />
            </button>
          ))
        )}
      </div>

      {onCreateNew ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onCreateNew}
          disabled={disabled}
        >
          <UserPlus className="size-4" />
          {createLabel}
        </Button>
      ) : null}
    </div>
  );
}

type CrmVenuePickerProps = {
  selected: CrmVenueSummary | Venue | null;
  onSelect: (venue: Venue | null) => void;
  onCreateNew?: () => void;
  disabled?: boolean;
  label?: string;
};

export function CrmVenuePicker({
  selected,
  onSelect,
  onCreateNew,
  disabled = false,
  label,
}: CrmVenuePickerProps) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selected) {
      return;
    }

    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const result = await listVenues({
          page: 1,
          pageSize: 20,
          q: debouncedSearch.trim() || undefined,
          isActive: true,
        });

        if (active) {
          setVenues(result.items);
        }
      } catch (caughtError) {
        if (active) {
          setError(getErrorMessage(caughtError));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [debouncedSearch, selected]);

  if (selected) {
    return (
      <div className="space-y-2">
        {label ? <p className="text-sm font-medium">{label}</p> : null}
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-amber-200/80 bg-[#fffdf8] p-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
          <div className="flex min-w-0 gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-amber-50 text-amber-700">
              <MapPin className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-900">
                {selected.name}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {[
                  'cityName' in selected ? selected.cityName : selected.addressCityName,
                  'stateUf' in selected ? selected.stateUf : selected.addressStateUf,
                ]
                  .filter(Boolean)
                  .join(' / ') || 'Local do evento'}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => onSelect(null)}
            aria-label="Trocar local selecionado"
            disabled={disabled}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {label ? <p className="text-sm font-medium">{label}</p> : null}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar local por nome ou endereço..."
          className="pl-9"
          disabled={disabled}
          aria-label="Buscar local do evento"
        />
      </div>

      {error ? <p className="text-xs text-red-600">{error}</p> : null}

      <div className="max-h-48 space-y-1 overflow-y-auto overscroll-contain rounded-xl border border-zinc-200/80 bg-[#faf9f7] p-1.5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Buscando locais...
          </div>
        ) : venues.length === 0 ? (
          <p className="p-4 text-center text-sm text-muted-foreground">
            Nenhum local encontrado.
          </p>
        ) : (
          venues.map((venue) => (
            <button
              key={venue.id}
              type="button"
              onClick={() => {
                onSelect(venue);
                setSearch('');
              }}
              disabled={disabled}
              className="flex min-h-14 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-white disabled:opacity-50"
            >
              <MapPin className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{venue.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {[venue.addressCityName, venue.addressStateUf]
                    .filter(Boolean)
                    .join(' / ')}
                </p>
              </div>
            </button>
          ))
        )}
      </div>

      {onCreateNew ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onCreateNew}
          disabled={disabled}
        >
          <MapPin className="size-4" />
          Novo Local
        </Button>
      ) : null}
    </div>
  );
}
