import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function ProfileBadges({
  isPf,
  isPj,
  className,
}: {
  isPf: boolean;
  isPj: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-1', className)}>
      {isPf ? <Badge variant="outline">PF</Badge> : null}
      {isPj ? <Badge variant="secondary">PJ</Badge> : null}
    </div>
  );
}
