import type { CrmUserSummary } from '@portalone/shared';
import { X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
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
            <Badge key={user.id} variant="outline" className="gap-1 py-1">
              <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[9px] font-semibold text-primary-foreground">
                {initials(user.name)}
              </span>
              <span className="max-w-40 truncate">{user.name}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-5 text-muted-foreground"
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

      <Select
        value=""
        onChange={(event) => add(event.target.value)}
        disabled={disabled || available.length === 0}
        aria-label={ariaLabel}
      >
        <option value="">
          {available.length === 0 ? 'Todos já adicionados' : 'Adicionar colaborador...'}
        </option>
        {available.map((user) => (
          <option key={user.id} value={user.id}>
            {user.name} · {user.email}
          </option>
        ))}
      </Select>
    </div>
  );
}
