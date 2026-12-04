import { ImageOff, Loader2 } from 'lucide-react';
import { useAuthenticatedAssetUrl } from '@/hooks/use-authenticated-asset-url';
import { cn } from '@/lib/utils';

export function AuthenticatedAssetImage({
  assetId,
  alt,
  className,
  style,
}: {
  assetId: string | null | undefined;
  alt?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const url = useAuthenticatedAssetUrl(assetId);

  if (!url) {
    return (
      <span
        className={cn(
          'inline-flex min-h-24 min-w-24 items-center justify-center rounded-lg border border-dashed border-border bg-muted/30 text-muted-foreground',
          className,
        )}
      >
        {assetId ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <ImageOff className="size-4" />
        )}
      </span>
    );
  }

  return (
    <img
      src={url}
      alt={alt ?? ''}
      className={className}
      style={style}
      draggable={false}
    />
  );
}
