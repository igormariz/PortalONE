import type { ProfileMode } from '@portalone/shared';
import { Badge } from '@/components/ui/badge';

const LABELS: Record<ProfileMode, string> = {
  PF: 'PF',
  PJ: 'PJ',
  HYBRID: 'PF + PJ',
};

const VARIANTS: Record<ProfileMode, 'outline' | 'secondary' | 'warning'> = {
  PF: 'outline',
  PJ: 'secondary',
  HYBRID: 'warning',
};

export function ProfileBadge({ mode }: { mode: ProfileMode }) {
  return <Badge variant={VARIANTS[mode]}>{LABELS[mode]}</Badge>;
}
