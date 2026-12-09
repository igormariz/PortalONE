import type { CrmUserSummary } from '@portalone/shared';
import { X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { initials } from '@/lib/format';

export function UserMultiSelect({
  users,
  selectedIds,
  onChange,
  disabled = false,
  ariaLabel = 'Adicionar colaborador',
}: {
  users: CrmUserSummary[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const selected = selectedIds
    .map((id) => users.find((user) => user.id === id))
    .filter((user): user is CrmUserSummary => Boolean(user));
  const available = users.filter((user) => !selectedIds.includes(user.id));

  function add(userId: string) {
    if (!userId || selectedIds.includes(userId)) return;
    onChange([...selectedIds, userId]);
  }

  return (
    <div className="space-y-2">
      {selected.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((user) => (
            <Badge key={user.id} variant="outline" className="gap-1.5 py-1 pr-1.5">
              <span className="sv-stencil flex size-5 items-center justify-center rounded-full bg-zinc-900 text-[9px] font-bold text-amber-400">
                {initials(user.name)}
              </span>
              <span className="max-w-40 truncate text-zinc-800">{user.name}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-5 rounded-full text-zinc-500 hover:text-rose-700"
                aria-label={`Remover colaborador ${user.name}`}
                disabled={disabled}
                onClick={() => onChange(selectedIds.filter((id) => id !== user.id))}
              >
                <X className="size-3" />
              </Button>
            </Badge>
          ))}
        </div>
      ) : null}

      <SearchableSelect
        value={null}
        onChange={(value) => {
          if (value) add(value);
        }}
        disabled={disabled || available.length === 0}
        placeholder={
          available.length === 0 ? 'Todos já adicionados' : 'Adicionar colaborador...'
        }
        searchPlaceholder="Buscar colaborador por nome ou e-mail..."
        options={available.map((user) => ({
          value: user.id,
          label: `${user.name} · ${user.email}`,
          searchText: `${user.name} ${user.email}`,
        }))}
        aria-label={ariaLabel}
      />
    </div>
  );
}
