import type { ReactNode, RefObject } from 'react';
import {
  Check,
  Loader2,
  LockKeyhole,
  Pencil,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

export type ReferenceCatalogItem = {
  id: string;
  name: string;
  isActive: boolean;
  isSystem?: boolean;
};

type ReferenceCatalogListProps<T extends ReferenceCatalogItem> = {
  kind: string;
  icon: LucideIcon;
  items: T[];
  emptyMessage: string;
  canManage: boolean;
  canDeleteRecords: boolean;
  editingId: string | null;
  editingName: string;
  savingId: string | null;
  togglingId: string | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onEditingNameChange: (value: string) => void;
  onStartEdit: (item: T) => void;
  onCancelEdit: () => void;
  onSaveEdit: (item: T) => void;
  onToggle: (item: T, checked: boolean) => void;
  onDelete: (item: T) => void;
  showSystemBadge?: boolean;
  systemBadgeTitle?: string;
  canToggle?: (item: T) => boolean;
  canEdit?: (item: T) => boolean;
  canDelete?: (item: T) => boolean;
  getToggleDisabledTitle?: (item: T) => string | undefined;
  renderBadge?: (item: T) => ReactNode;
  renderEditExtra?: (item: T) => ReactNode;
};

export function ReferenceCatalogList<T extends ReferenceCatalogItem>({
  kind,
  icon: Icon,
  items,
  emptyMessage,
  canManage,
  canDeleteRecords,
  editingId,
  editingName,
  savingId,
  togglingId,
  inputRef,
  onEditingNameChange,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onToggle,
  onDelete,
  showSystemBadge = false,
  systemBadgeTitle = 'Classificação padrão do sistema',
  canToggle,
  canEdit,
  canDelete,
  getToggleDisabledTitle,
  renderBadge,
  renderEditExtra,
}: ReferenceCatalogListProps<T>) {
  const isEventTypes = kind === 'event-types';

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-black/[0.08] bg-white p-8 text-center text-sm text-muted-foreground shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div
      data-reference-list={kind}
      data-event-types-list={isEventTypes ? 'true' : undefined}
      className="rounded-2xl border border-black/[0.07] bg-white divide-y divide-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
    >
      {items.map((item) => {
        const isEditing = editingId === item.id;
        const isSaving = savingId === item.id;
        const isToggling = togglingId === item.id;
        const isSystem = Boolean(item.isSystem);
        const toggleSupported = canToggle ? canToggle(item) : true;
        const editSupported = canEdit ? canEdit(item) : true;
        const deleteSupported = canDelete ? canDelete(item) : true;
        const toggleDisabled = !canManage || isToggling || !toggleSupported;
        const toggleDisabledTitle = !toggleSupported
          ? getToggleDisabledTitle?.(item)
          : undefined;

        return (
          <div
            key={item.id}
            data-reference-row="true"
            data-reference-kind={kind}
            data-reference-id={item.id}
            data-reference-name={item.name}
            data-reference-system={isSystem ? 'true' : undefined}
            data-event-type-row={isEventTypes ? 'true' : undefined}
            data-event-type-id={isEventTypes ? item.id : undefined}
            data-event-type-name={isEventTypes ? item.name : undefined}
            className={cn(
              'flex min-h-16 items-center justify-between gap-3 px-4 py-3 transition-colors',
              item.isActive ? 'bg-white' : 'bg-zinc-50/70',
            )}
          >
            {isEditing ? (
              <>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <div className="flex min-w-[8rem] flex-1 items-center gap-3">
                    <span
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-xl border shadow-[0_1px_2px_rgba(0,0,0,0.02)]',
                        item.isActive
                          ? 'border-amber-200/70 bg-amber-50 text-amber-700'
                          : 'border-zinc-200 bg-zinc-100 text-neutral-400',
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <Input
                      ref={inputRef}
                      id={
                        isEventTypes
                          ? `event-type-inline-${item.id}`
                          : `reference-inline-${item.id}`
                      }
                      data-reference-inline="true"
                      value={editingName}
                      onChange={(event) =>
                        onEditingNameChange(event.target.value)
                      }
                      onFocus={(event) => event.currentTarget.select()}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          event.stopPropagation();
                          onSaveEdit(item);
                        } else if (event.key === 'Escape') {
                          event.preventDefault();
                          event.stopPropagation();
                          onCancelEdit();
                        }
                      }}
                      autoFocus
                      maxLength={120}
                      disabled={isSaving}
                      aria-label={`Nome de ${item.name}`}
                      className="min-w-0 flex-1"
                    />
                  </div>
                  {renderEditExtra?.(item)}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    size="icon-sm"
                    onClick={() => onSaveEdit(item)}
                    disabled={isSaving}
                    aria-label={`Salvar novo nome de ${item.name}`}
                  >
                    {isSaving ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Check className="size-4" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={onCancelEdit}
                    disabled={isSaving}
                    aria-label={`Cancelar edição de ${item.name}`}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-xl border shadow-[0_1px_2px_rgba(0,0,0,0.02)]',
                      item.isActive
                        ? 'border-amber-200/70 bg-amber-50 text-amber-700'
                        : 'border-zinc-200 bg-zinc-100 text-neutral-400',
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span
                    data-reference-label="true"
                    data-event-type-label={isEventTypes ? 'true' : undefined}
                    className={cn(
                      'min-w-0 text-sm leading-5 font-semibold break-words',
                      item.isActive ? 'text-zinc-900' : 'text-neutral-400',
                    )}
                  >
                    {item.name}
                  </span>
                  {showSystemBadge && isSystem ? (
                    <Badge
                      variant="outline"
                      data-reference-default-badge="true"
                      title={systemBadgeTitle}
                      className="gap-1 border-zinc-200/80 bg-white px-2 py-0 text-[10px] font-semibold text-zinc-600"
                    >
                      <LockKeyhole className="size-3" />
                      Padrão
                    </Badge>
                  ) : null}
                  {renderBadge?.(item)}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Switch
                    checked={item.isActive}
                    onCheckedChange={(checked) => onToggle(item, checked)}
                    disabled={toggleDisabled}
                    title={toggleDisabledTitle}
                    aria-label={`Alternar status de ${item.name}`}
                    className="data-[state=checked]:bg-zinc-900 data-[state=unchecked]:bg-zinc-200"
                  />
                  {canManage && editSupported ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onStartEdit(item)}
                      aria-label={`Editar ${item.name}`}
                      className="text-zinc-500 hover:text-zinc-900"
                    >
                      <Pencil className="size-4" />
                    </Button>
                  ) : null}
                  {canDeleteRecords && deleteSupported ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      data-delete-record-button="true"
                      onClick={() => onDelete(item)}
                      className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
                      aria-label={`Excluir ${item.name}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  ) : null}
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
