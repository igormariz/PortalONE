import { useEffect, useState } from 'react';
import type { PeopleQuery, PersonListItem } from '@portalone/shared';
import { Loader2, Search, UserPlus, UserRound, X } from 'lucide-react';
import { ProfileBadges } from '@/components/people/profile-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { getErrorMessage } from '@/lib/format';
import { formatCnpj, formatCpf } from '@/lib/masks';
import { listPeople } from '@/lib/resources';

type PersonPickerProps = {
  selected: PersonPickerValue | null;
  onSelect: (person: PersonListItem | null) => void;
  onCreatePerson?: () => void;
  disabled?: boolean;
};

export type PersonPickerValue = Pick<
  PersonListItem,
  'id' | 'displayName' | 'name' | 'isPf' | 'isPj' | 'cpf' | 'cnpj' | 'email' | 'phones'
>;

function documentLabel(person: PersonPickerValue): string {
  if (person.cpf) return `CPF ${formatCpf(person.cpf)}`;
  if (person.cnpj) return `CNPJ ${formatCnpj(person.cnpj)}`;
  return 'Documento não informado';
}

export function PersonPicker({
  selected,
  onSelect,
  onCreatePerson,
  disabled = false,
}: PersonPickerProps) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [people, setPeople] = useState<PersonListItem[]>([]);
  const [loading, setLoading] = useState(true);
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
        const query: PeopleQuery = {
          page: 1,
          pageSize: 20,
          profileFilter: 'ALL',
          q: debouncedSearch.trim() || undefined,
          categorySlug: undefined,
          withoutUser: true,
        };
        const result = await listPeople(query);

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
  }, [debouncedSearch, selected]);

  if (selected) {
    return (
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-3 rounded-xl border border-primary/30 bg-primary/[0.03] p-3">
          <div className="flex min-w-0 gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <UserRound className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{selected.displayName}</p>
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
            aria-label="Trocar pessoa vinculada"
            disabled={disabled}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar pessoa por nome, CPF/CNPJ ou e-mail..."
          className="pl-9"
          disabled={disabled}
          aria-label="Buscar pessoa sem usuário vinculado"
        />
      </div>

      {error ? <p className="text-xs text-red-600">{error}</p> : null}

      <div className="max-h-64 space-y-1 overflow-y-auto overscroll-contain rounded-xl border border-border/70 p-1.5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Buscando pessoas...
          </div>
        ) : people.length === 0 ? (
          <p className="p-4 text-center text-sm text-muted-foreground">
            Nenhuma pessoa sem usuário vinculado encontrada.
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
              className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted disabled:opacity-50"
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

      {onCreatePerson ? (
        <Button type="button" variant="outline" onClick={onCreatePerson} disabled={disabled}>
          <UserPlus className="size-4" />
          Cadastrar nova pessoa
        </Button>
      ) : null}
    </div>
  );
}
