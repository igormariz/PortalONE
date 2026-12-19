import { useCallback, useEffect, useRef, useState } from 'react';
import type { WarehouseDashboardKpi } from '@portalone/shared';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RefreshCw,
  Sparkles,
  Truck,
  Warehouse,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/ui/button';
import { StudioKpiCard } from '@/components/ui/studio-primitives';
import { getErrorMessage } from '@/lib/format';
import {
  WAREHOUSE_ACCESS_PERMISSIONS,
  hasAnyModulePermission,
} from '@/lib/module-permissions';
import { useRealtimeSubscription } from '@/lib/realtime';
import { getWarehouseDashboard } from '@/lib/resources';

const KPI_LINK_CLASS =
  'block min-w-0 rounded-2xl transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400';

function GroupSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          key={index}
          className="sv-surface h-28 animate-pulse rounded-2xl"
        />
      ))}
    </div>
  );
}

export function WarehouseDashboardSection() {
  const { hasPermission } = useAuth();
  const canReadWarehouse = hasAnyModulePermission(
    WAREHOUSE_ACCESS_PERMISSIONS,
    hasPermission,
  );
  const [data, setData] = useState<WarehouseDashboardKpi | null>(null);
  const [loading, setLoading] = useState(canReadWarehouse);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const requestIdRef = useRef(0);
  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!canReadWarehouse) {
        setLoading(false);
        setData(null);
        setError(null);
        return;
      }

      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      if (!silent) {
        setLoading(true);
        setError(null);
      }

      try {
        const result = await getWarehouseDashboard();
        if (requestId !== requestIdRef.current) return;
        setData(result);
      } catch (caughtError) {
        if (requestId !== requestIdRef.current) return;
        if (!silent) setError(getErrorMessage(caughtError));
      } finally {
        if (requestId === requestIdRef.current && !silent) {
          setLoading(false);
        }
      }
    },
    [canReadWarehouse],
  );

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard, reloadKey]);

  useRealtimeSubscription({
    domains: [
      'equipment_lists',
      'warehouse_inventory',
      'events',
      'logistics_team',
    ],
    onEvent: () => {
      void loadDashboard(true);
    },
  });

  if (!canReadWarehouse) {
    return null;
  }

  return (
    <section
      id="dashboard-armazem"
      data-dashboard-section="warehouse"
      className="scroll-mt-24 space-y-5"
    >
      <div className="sv-surface sv-spotlight-cone flex flex-col gap-4 rounded-3xl p-5 sm:p-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.75)]" />
            <p className="sv-eyebrow">Operação do galpão</p>
          </div>
          <h2 className="mt-1.5 flex items-center gap-2 text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
            <Warehouse className="size-5 shrink-0 text-amber-600" />
            Armazém
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-zinc-600">
            Acompanhe a fila de expedição, a separação física e o inventário de
            equipamentos e cases em um só lugar.
          </p>
        </div>
        <Button
          asChild
          variant="outline"
          className="min-h-11 w-full shrink-0 rounded-xl sm:w-auto"
        >
          <Link to="/armazem" data-dashboard-warehouse-link="true">
            Abrir Armazém
            <ArrowRight className="size-4 text-amber-600" />
          </Link>
        </Button>
      </div>

      {error ? (
        <div
          data-dashboard-warehouse-error="true"
          className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {error}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-red-200 bg-white/70"
            onClick={() => setReloadKey((current) => current + 1)}
          >
            <RefreshCw className="size-4" />
            Tentar novamente
          </Button>
        </div>
      ) : null}

      {!data ? (
        loading ? (
          <div
            data-dashboard-warehouse-loading="true"
            className="space-y-5"
          >
            <div className="space-y-3">
              <p className="font-mono text-[11px] font-bold tracking-wider text-zinc-500 uppercase">
                Expedição
              </p>
              <GroupSkeleton />
            </div>
            <div className="space-y-3">
              <p className="font-mono text-[11px] font-bold tracking-wider text-zinc-500 uppercase">
                Inventário &amp; Cases
              </p>
              <GroupSkeleton />
            </div>
          </div>
        ) : null
      ) : (
        <>
          <div
            data-dashboard-warehouse-group="expedition"
            className="space-y-3"
          >
            <div className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-amber-500" />
              <h3 className="font-mono text-[11px] font-bold tracking-wider text-zinc-600 uppercase">
                Expedição
              </h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Link
                to="/armazem?tab=expedicao"
                data-dashboard-warehouse-kpi="awaiting-separation"
                className={KPI_LINK_CLASS}
              >
                <StudioKpiCard
                  label="Aguardando Separação"
                  value={data.awaitingSeparation}
                  caption="Listas enviadas pela Logística"
                  icon={<ClipboardCheck className="size-4" />}
                  spotlight
                />
              </Link>
              <Link
                to="/armazem?tab=expedicao"
                data-dashboard-warehouse-kpi="ready-for-dispatch"
                className={KPI_LINK_CLASS}
              >
                <StudioKpiCard
                  label="Prontos p/ Saída"
                  value={data.readyForDispatch}
                  caption="100% separados para check-out"
                  icon={<CheckCircle2 className="size-4" />}
                  tone="emerald"
                />
              </Link>
              <Link
                to="/armazem?tab=expedicao"
                data-dashboard-warehouse-kpi="events-in-field"
                className={KPI_LINK_CLASS}
              >
                <StudioKpiCard
                  label="Eventos em Campo"
                  value={data.eventsInField}
                  caption="Equipamentos com saída ativa"
                  icon={<Truck className="size-4" />}
                  tone="amber"
                />
              </Link>
              <Link
                to="/armazem?tab=expedicao"
                data-dashboard-warehouse-kpi="with-damage"
                className={KPI_LINK_CLASS}
              >
                <StudioKpiCard
                  label="Com Avaria"
                  value={data.withDamage}
                  caption="Eventos com pendência técnica"
                  icon={<AlertTriangle className="size-4" />}
                  tone="rose"
                />
              </Link>
            </div>
          </div>

          <div
            data-dashboard-warehouse-group="inventory"
            className="space-y-3"
          >
            <div className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-amber-500" />
              <h3 className="font-mono text-[11px] font-bold tracking-wider text-zinc-600 uppercase">
                Inventário &amp; Cases
              </h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Link
                to="/armazem?tab=equipamentos-acessorios"
                data-dashboard-warehouse-kpi="active-equipment"
                className={KPI_LINK_CLASS}
              >
                <StudioKpiCard
                  label="Equipamentos Ativos"
                  value={data.activeEquipmentCount}
                  caption={`de ${data.totalEquipmentCount} equipamentos cadastrados`}
                  icon={<Box className="size-4" />}
                  spotlight
                />
              </Link>
              <Link
                to="/armazem?tab=cases"
                data-dashboard-warehouse-kpi="complete-cases"
                className={KPI_LINK_CLASS}
              >
                <StudioKpiCard
                  label="Cases Completos"
                  value={data.completeCasesCount}
                  caption={`de ${data.totalPhysicalCasesCount} cases físicos`}
                  icon={<Boxes className="size-4" />}
                  tone="emerald"
                />
              </Link>
              <Link
                to="/armazem?tab=cases"
                data-dashboard-warehouse-kpi="incomplete-cases"
                className={KPI_LINK_CLASS}
              >
                <StudioKpiCard
                  label="Cases Incompletos"
                  value={data.incompleteCasesCount}
                  caption="Com equipamentos ou acessórios faltantes"
                  icon={<Sparkles className="size-4" />}
                  tone="amber"
                />
              </Link>
              <Link
                to="/armazem?tab=cases"
                data-dashboard-warehouse-kpi="maintenance-damaged"
                className={KPI_LINK_CLASS}
              >
                <StudioKpiCard
                  label="Manutenção / Avaria"
                  value={data.maintenanceOrDamagedCount}
                  caption={`${data.damagedEquipmentCount} equipamentos · ${data.damagedCasesCount} cases avariados`}
                  icon={<AlertTriangle className="size-4" />}
                  tone="rose"
                />
              </Link>
            </div>
          </div>
        </>
      )}

      {loading && data ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" />
          Atualizando indicadores do Armazém
        </p>
      ) : null}
    </section>
  );
}
