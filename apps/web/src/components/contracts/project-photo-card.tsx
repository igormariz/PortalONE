import { useEffect, useState } from 'react';
import type { ContractPhoto } from '@portalone/shared';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ImageOff,
  Loader2,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthenticatedAssetUrl } from '@/hooks/use-authenticated-asset-url';

export function ProjectPhotoCard({
  photo,
  index,
  total,
  canEdit,
  busy,
  onSaveCaption,
  onMove,
  onDelete,
}: {
  photo: ContractPhoto;
  index: number;
  total: number;
  canEdit: boolean;
  busy: boolean;
  onSaveCaption: (caption: string | null) => Promise<void>;
  onMove: (direction: -1 | 1) => Promise<void>;
  onDelete: () => void;
}) {
  const url = useAuthenticatedAssetUrl(photo.assetId);
  const [caption, setCaption] = useState(photo.caption ?? '');
  const [savingCaption, setSavingCaption] = useState(false);

  useEffect(() => {
    setCaption(photo.caption ?? '');
  }, [photo.caption]);

  const normalized = caption.trim() || null;
  const changed = normalized !== (photo.caption ?? null);

  async function saveCaption() {
    setSavingCaption(true);
    try {
      await onSaveCaption(normalized);
    } finally {
      setSavingCaption(false);
    }
  }

  return (
    <article className="min-w-0 overflow-hidden rounded-xl border border-border/70 bg-card">
      <div className="relative flex aspect-[4/3] items-center justify-center bg-muted">
        {url ? (
          <img
            src={url}
            alt={photo.caption ?? `Foto do projeto ${index + 1}`}
            className="size-full object-contain"
          />
        ) : (
          <ImageOff className="size-8 text-muted-foreground" />
        )}
        <Badge variant="muted" className="absolute top-2 left-2">
          Foto {index + 1}
        </Badge>
      </div>

      <div className="space-y-2 p-3">
        <Input
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          placeholder="Legenda da foto"
          maxLength={500}
          disabled={!canEdit || savingCaption}
          aria-label={`Legenda da foto ${index + 1}`}
        />

        {canEdit ? (
          <div className="flex flex-wrap items-center gap-1">
            <Button
              type="button"
              variant={changed ? 'default' : 'outline'}
              size="sm"
              onClick={() => void saveCaption()}
              disabled={!changed || savingCaption || busy}
            >
              {savingCaption ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Check className="size-4" />
              )}
              Salvar legenda
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label={`Mover foto ${index + 1} para cima`}
              disabled={index === 0 || busy}
              onClick={() => void onMove(-1)}
            >
              <ArrowUp className="size-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label={`Mover foto ${index + 1} para baixo`}
              disabled={index === total - 1 || busy}
              onClick={() => void onMove(1)}
            >
              <ArrowDown className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="ml-auto text-muted-foreground hover:text-red-600"
              aria-label={`Excluir foto ${index + 1}`}
              disabled={busy}
              onClick={onDelete}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ) : null}
      </div>
    </article>
  );
}
