import {
  BookOpen,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  Database,
  GraduationCap,
  Kanban,
  Landmark,
  LayoutDashboard,
  Rocket,
  Truck,
  Warehouse,
  Workflow,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

const MODULE_ICONS: Record<string, LucideIcon> = {
  rocket: Rocket,
  workflow: Workflow,
  dashboard: LayoutDashboard,
  'calendar-days': CalendarDays,
  kanban: Kanban,
  'calendar-range': CalendarRange,
  event: CalendarCheck,
  warehouse: Warehouse,
  wrench: Wrench,
  truck: Truck,
  'clipboard-check': ClipboardCheck,
  landmark: Landmark,
  database: Database,
  book: BookOpen,
};

export function UniversityModuleIcon({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const Icon = MODULE_ICONS[name] ?? BookOpen;
  return <Icon className={cn('size-4 shrink-0', className)} />;
}

export function UniversityBrandMark({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2.5', className)}>
      <span className="relative flex size-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-amber-400 shadow-sm ring-1 ring-amber-400/35">
        <GraduationCap className="size-4.5" aria-hidden="true" />
        <span className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
      </span>
      {!compact ? (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm font-bold tracking-tight text-zinc-900">
            Universidade ONE
          </span>
          <span className="block truncate font-mono text-[10px] font-semibold tracking-[0.14em] text-zinc-500 uppercase">
            Manual e treinamentos
          </span>
        </span>
      ) : null}
    </span>
  );
}

export function UniversityBackLink({
  className,
  onNavigate,
}: {
  className?: string;
  onNavigate?: () => void;
}) {
  return (
    <Link
      to="/"
      onClick={onNavigate}
      data-university-back-link="true"
      className={cn(
        'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-amber-300/80 bg-white px-3.5 py-2 text-xs font-bold text-amber-950 shadow-2xs transition-colors hover:border-amber-400 hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none sm:min-h-9 sm:px-3',
        className,
      )}
    >
      <span aria-hidden="true">←</span>
      <span>Voltar ao PortalONE</span>
    </Link>
  );
}
